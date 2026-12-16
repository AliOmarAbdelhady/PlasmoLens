"""Why did the model get a cell wrong? (RULES.md §7.4 failure analysis)

Everything a reason is built from comes from TRAINING rows only (RULES.md R7):

* ``ClassReference`` — per-class medians / quartiles of every feature, and data-driven
  cut-offs (training percentiles) used to name the failure type.
* Feature importance — *permutation* importance measured on held-out training folds
  (patient-grouped), not impurity importance: scikit-learn documents that impurity (MDI)
  importance is computed on training statistics and is biased towards high-cardinality
  features, while permutation importance on held-out data is not.
  https://scikit-learn.org/stable/modules/permutation_importance.html
  https://scikit-learn.org/stable/auto_examples/inspection/plot_permutation_importance.html
  Correlated features share importance when permuted alone (same docs), so importance is
  also reported per feature *family*, permuting the whole family together.

A cell's "misleading features" are the important features whose value sits on the
predicted class's side of the midpoint between the two class medians (a contrastive
explanation: what made it look like the wrong class).

The label itself can be wrong: this dataset was labelled by one annotator and independent
groups found mislabelled cells (Fuhad et al., Diagnostics 2020, doi:10.3390/diagnostics10050329;
relabelled set by M. Delves — Chakradeo, Delves & Titarenko 2020, IEEE DataPort,
doi:10.21227/mrgx-rh96). Very confident
errors are therefore flagged "label worth an expert re-check" — a flag, never a verdict.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass, field

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, clone
from sklearn.metrics import accuracy_score

FAMILIES: dict[str, Callable[[str], bool]] = {
    "spots (count, size, contrast, shape)": lambda c: c.startswith(("n_spots", "spot_", "largest_spot")),
    "colour mean/std per channel": lambda c: c.startswith(("mean_", "std_", "hue_")),
    "darkness & percentiles": lambda c: c.startswith(("pct", "darkest", "green_att")),
    "colour histograms (LAB)": lambda c: c.startswith("hist_"),
    "texture (GLCM, LBP, edges)": lambda c: c.startswith(("glcm_", "lbp_", "edge_")),
    "cell shape & size": lambda c: c.startswith("cell_"),
}

CONFIDENT = 0.85  # predicted-class probability above which a wrong answer is "confident"
BORDERLINE = 0.15  # |p - 0.5| below which a prediction is "borderline"
MIN_SEPARATION = 0.5  # |median gap| / mean within-class IQR below which a feature is not cited


def family_of(col: str) -> str:
    for name, test in FAMILIES.items():
        if test(col):
            return name
    return "other"


@dataclass(frozen=True)
class ClassReference:
    """Training-set statistics used to read a cell's feature values."""

    median: pd.DataFrame  # index: label (0, 1); columns: features
    q25: pd.DataFrame
    q75: pd.DataFrame
    cell_solidity_p01: float  # 1st percentile of cell solidity (unusual cell mask below)
    border_spot: float  # 90th pct of spot_border_fraction in infected cells with spots

    @classmethod
    def from_training(cls, train: pd.DataFrame, cols: Sequence[str]) -> ClassReference:
        assert (train["split"] == "train").all(), "reference must be built on training rows (R7)"
        g = train.groupby("label")[list(cols)]
        return cls(median=g.median(), q25=g.quantile(0.25), q75=g.quantile(0.75),
                   cell_solidity_p01=float(train["cell_solidity"].quantile(0.01)),
                   border_spot=float(train.loc[(train["label"] == 1) & (train["n_spots"] > 0),
                                               "spot_border_fraction"].quantile(0.90)))

    def to_dict(self) -> dict:
        frame = lambda f: {str(k): {c: float(v) for c, v in row.items()} for k, row in f.iterrows()}
        return {"median": frame(self.median), "q25": frame(self.q25), "q75": frame(self.q75),
                "cell_solidity_p01": self.cell_solidity_p01, "border_spot": self.border_spot}

    @classmethod
    def from_dict(cls, d: dict) -> ClassReference:
        frame = lambda f: pd.DataFrame.from_dict({int(k): v for k, v in f.items()}, orient="index")
        return cls(median=frame(d["median"]), q25=frame(d["q25"]), q75=frame(d["q75"]),
                   cell_solidity_p01=float(d["cell_solidity_p01"]),
                   border_spot=float(d["border_spot"]))


def grouped_permutation_importance(
    model: BaseEstimator, X: pd.DataFrame, y: np.ndarray, folds: np.ndarray,
    n_repeats: int = 5, seed: int = 42,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Permutation importance on held-out *training* folds (patient-grouped ``folds``).

    For each fold: refit a clone on the other folds, then measure the accuracy drop on the
    held-out fold when one feature (or one whole family) is shuffled. Returns
    (per_feature, per_family) tables with mean and std of the drop over folds × repeats.
    """
    rng = np.random.default_rng(seed)
    cols = list(X.columns)
    fams = {f: [c for c in cols if family_of(c) == f] for f in dict.fromkeys(map(family_of, cols))}
    drops_f: dict[str, list[float]] = {c: [] for c in cols}
    drops_g: dict[str, list[float]] = {f: [] for f in fams}
    for k in np.unique(folds):
        tr, va = folds != k, folds == k
        m = clone(model).fit(X[tr], y[tr])
        Xv, yv = X[va].copy(), y[va]
        base = accuracy_score(yv, m.predict(Xv))
        for group, targets in [(c, [c]) for c in cols] + list(fams.items()):
            out = drops_f if len(targets) == 1 and group in drops_f else drops_g
            for _ in range(n_repeats):
                Xp = Xv.copy()
                idx = rng.permutation(len(Xp))
                Xp[targets] = Xv[targets].to_numpy()[idx]  # shuffle the group's rows jointly
                out[group].append(base - accuracy_score(yv, m.predict(Xp)))
    def table(d: dict[str, list[float]], key: str) -> pd.DataFrame:
        return (pd.DataFrame({key: list(d), "importance": [np.mean(v) for v in d.values()],
                              "std": [np.std(v) for v in d.values()]})
                .sort_values("importance", ascending=False).reset_index(drop=True))
    return table(drops_f, "feature"), table(drops_g, "family")


def drop_family_importance(model: BaseEstimator, X: pd.DataFrame, y: np.ndarray,
                           folds: np.ndarray) -> pd.DataFrame:
    """Drop-column importance per family: refit WITHOUT the family on each held-out training fold.

    Permutation shows what the fitted model *relies on*; dropping and refitting shows how much
    information is *unique* to the family (the rest can stand in for it). Both are reported
    because many of our features are correlated.
    """
    cols = list(X.columns)
    fams = list(dict.fromkeys(map(family_of, cols)))
    rows = []
    for fam in [None, *fams]:
        keep = [c for c in cols if family_of(c) != fam]
        accs = [accuracy_score(y[folds == k], clone(model).fit(X.loc[folds != k, keep], y[folds != k])
                               .predict(X.loc[folds == k, keep])) for k in np.unique(folds)]
        rows.append({"family": fam or "(none dropped)", "cv_accuracy": float(np.mean(accs))})
    out = pd.DataFrame(rows)
    out["drop"] = out["cv_accuracy"].iloc[0] - out["cv_accuracy"]
    return out


@dataclass
class Explanation:
    category: str
    reason: str
    misleading: list[dict] = field(default_factory=list)  # feature, value, med_true, med_pred
    label_recheck: bool = False


def misleading_features(row: pd.Series, true: int, pred: int, ref: ClassReference,
                        importance: pd.Series, top: int = 4) -> list[dict]:
    """Important features whose value looks like the predicted class, most important first.

    Only features whose class medians are well separated (gap ≥ MIN_SEPARATION × within-class
    IQR) are cited, so ordinary variation of a weak feature is not reported as the cause.
    Features whose two class medians are equal (e.g. spot_border_fraction, 0 for both) cannot
    be placed on this scale and are described in the written reason instead.
    """
    out = []
    for feat, imp in importance[importance > 0].items():
        mt, mp = ref.median.at[true, feat], ref.median.at[pred, feat]
        spread = 0.5 * ((ref.q75.at[0, feat] - ref.q25.at[0, feat])
                        + (ref.q75.at[1, feat] - ref.q25.at[1, feat]))
        if mt == mp or abs(mp - mt) < MIN_SEPARATION * spread:
            continue  # classes overlap on this feature: normal variation, not a "push"
        pos = (row[feat] - mt) / (mp - mt)  # 0 = typical true class, 1 = typical predicted class
        if pos > 0.5:
            out.append({"feature": feat, "value": float(row[feat]), "median_true": float(mt),
                        "median_pred": float(mp), "position": float(min(pos, 3.0)),
                        "importance": float(imp), "score": float(imp * min(pos, 2.0))})
    out.sort(key=lambda d: d["score"], reverse=True)
    return out[:top]


NAMES = {0: "Uninfected", 1: "Parasitized"}


def explain(row: pd.Series, proba: float, ref: ClassReference, importance: pd.Series) -> Explanation:
    """Name the failure type and write a one-paragraph reason for one misclassified cell."""
    true, pred = int(row["label"]), int(proba >= 0.5)
    assert true != pred, "explain() is for misclassified cells"
    conf = proba if pred == 1 else 1 - proba
    mis = misleading_features(row, true, pred, ref, importance)
    n = int(row["n_spots"])
    parts: list[str] = []

    if row["cell_solidity"] < ref.cell_solidity_p01:
        cat = "segmentation: unusual cell mask"
        parts.append(f"The cell mask is irregular (solidity {row['cell_solidity']:.2f}, below 99% of "
                     "training cells) — likely overlapping cells, a broken cell or debris joined to it, "
                     "so every colour and spot feature is measured on the wrong region.")
    elif true == 1 and n == 0:
        cat = "missed parasite: no purple spot found"
        dark = row["darkest_value"]
        hint = ("there is no clearly dark region at all — a very faint/early ring stage, a parasite "
                "outside the eroded mask, or a possible label error"
                if dark > ref.median.at[1, "darkest_value"] + 0.5 * (ref.median.at[0, "darkest_value"]
                                                                       - ref.median.at[1, "darkest_value"])
                else "a dark region exists but failed the purple (LAB) test or was removed by the "
                     "opening as too small")
        parts.append(f"Segmentation found no purple spot ({hint}). With n_spots = 0 the cell looks "
                     "like a healthy one to the model.")
    elif true == 1 and (row["spot_area_ratio"] >= ref.median.at[1, "spot_area_ratio"]
                        and abs(row["spot_dL"]) >= abs(ref.median.at[1, "spot_dL"])):
        cat = "missed parasite: clear spot outweighed by other features"
        parts.append(f"{n} clear spot(s) were found (area ratio {row['spot_area_ratio']:.3f}, contrast "
                     f"dL {row['spot_dL']:.1f} — at least as strong as a typical infected cell), but the "
                     "cell's overall colour histogram and texture looked uninfected and outvoted them.")
    elif true == 1:
        cat = "missed parasite: spot too small or faint"
        parts.append(f"{n} spot(s) found, but small/low-contrast (spot area ratio "
                     f"{row['spot_area_ratio']:.3f} vs typical infected {ref.median.at[1, 'spot_area_ratio']:.3f}; "
                     f"contrast dL {row['spot_dL']:.1f} vs {ref.median.at[1, 'spot_dL']:.1f}).")
    elif n > 0 and row["spot_border_fraction"] > ref.border_spot:
        cat = "false spot: on the cell edge"
        parts.append(f"{n} spot(s) detected, {row['spot_border_fraction']:.0%} of their area within "
                     f"5 px of the cell border (more than 90% of real parasites, ≤ {ref.border_spot:.0%}) "
                     "— a dark rim, fold, platelet or neighbouring-cell/white-cell overlap at the edge "
                     "read as a parasite.")
    elif n > 0:
        cat = "false spot: purple object on or attached to the cell"
        parts.append(f"{n} purple spot(s) within the cell mask (area ratio {row['spot_area_ratio']:.3f}) "
                     "— stain precipitate, a platelet or debris lying on the cell or stuck to its edge "
                     "(Otsu can merge an attached platelet into the cell mask), or a possible label "
                     "error; colour alone cannot tell these from parasite chromatin.")
    else:
        cat = "colour/texture looked infected (no spot)"
        parts.append("No spot was found, yet the cell's overall colour/texture statistics look like "
                     "an infected cell (e.g. darker or more purple-tinted stain).")

    if mis:
        named = ", ".join(f"{m['feature']} = {m['value']:.3g} (typical {NAMES[true].lower()} "
                          f"{m['median_true']:.3g}, typical {NAMES[pred].lower()} {m['median_pred']:.3g})"
                          for m in mis[:3])
        parts.append(f"Features that pushed it to {NAMES[pred]}: {named}.")
    if abs(proba - 0.5) < BORDERLINE:
        parts.append(f"Borderline call (P(parasitized) = {proba:.2f}).")
    recheck = conf >= CONFIDENT
    if recheck:
        parts.append(f"The model is confident ({conf:.0%}) — this cell's label is worth an expert "
                     "re-check (the dataset is known to contain mislabelled cells).")
    return Explanation(category=cat, reason=" ".join(parts), misleading=mis, label_recheck=recheck)
