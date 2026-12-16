"""Failure analysis (RULES.md §7.4): every misclassified TEST cell, its masks, the feature
values that misled the model, and a written reason.

Runs only AFTER the one-time test evaluation (needs TEST_EVALUATED.lock). It reads the frozen
model and the saved test predictions; it never refits, retunes or re-thresholds the final
model, so nothing here can feed back into it (R7). All reference statistics and importances
come from TRAINING rows (see plasmolens.explain).

Run: uv run python ml/scripts/failure_analysis.py [--recompute-importance]
Outputs:
  ml/outputs/results/permutation_importance{,_families}.csv   (training folds only)
  ml/outputs/results/failure_analysis.csv                     (one row per misclassified cell)
  ml/outputs/figures/failures/*.png                           (one figure per cell, git-ignored)
  ml/outputs/figures/failures_overview_{FN,FP}.png, permutation_importance.png
  ml/report/failure_analysis.md
"""

from __future__ import annotations

import hashlib
import json
import sys
import textwrap
from pathlib import Path
from typing import Any

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from plasmolens import explain as E
from plasmolens import pipeline, viz

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "ml/data/raw/cell_images"
RES = ROOT / "ml/outputs/results"
FIGS = ROOT / "ml/outputs/figures"
CELLS = FIGS / "failures"
MODELS = ROOT / "ml/outputs/models"
REPORT = ROOT / "ml/report/failure_analysis.md"
META_COLS = ["filename", "path", "patient_id", "split", "cv_fold", "label"]


def load_frozen() -> tuple[Any, list[str], float, dict]:
    if not (RES / "TEST_EVALUATED.lock").exists():
        raise SystemExit("REFUSED: run evaluate_test.py first — failures come from the one test run.")
    card = json.loads((MODELS / "model_card.json").read_text())
    if hashlib.sha256((MODELS / "model.joblib").read_bytes()).hexdigest() != card["sha256"]:
        raise SystemExit("REFUSED: model.joblib is not the frozen model in model_card.json.")
    b = joblib.load(MODELS / "model.joblib")
    return b["model"], b["features"], b["threshold"], card


def importance(model: Any, train: pd.DataFrame,
               cols: list[str]) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    pf, pg = RES / "permutation_importance.csv", RES / "permutation_importance_families.csv"
    pd_ = RES / "drop_family_importance.csv"
    X, y, folds = train[cols], train["label"].to_numpy(), train["cv_fold"].to_numpy()
    if not (pf.exists() and pg.exists()) or "--recompute-importance" in sys.argv:
        print("permutation importance on the 5 locked patient-grouped TRAINING folds …")
        per_f, per_g = E.grouped_permutation_importance(model, X, y, folds)
        per_f.to_csv(pf, index=False)
        per_g.to_csv(pg, index=False)
    if not pd_.exists() or "--recompute-importance" in sys.argv:
        print("drop-family importance (refit without each family) on the same folds …")
        E.drop_family_importance(model, X, y, folds).to_csv(pd_, index=False)
    return pd.read_csv(pf), pd.read_csv(pg), pd.read_csv(pd_)


def cell_figure(res: pipeline.PipelineResult, row: pd.Series, proba: float, ex: E.Explanation,
                path: Path) -> None:
    true, pred = E.NAMES[int(row["label"])], E.NAMES[int(proba >= 0.5)]
    fig = plt.figure(figsize=(17.6, 5.6))
    gs = fig.add_gridspec(2, 8, height_ratios=[1, 1.05])
    viz.draw_steps([fig.add_subplot(gs[0, i]) for i in range(8)], res)
    ax = fig.add_subplot(gs[1, :3])
    if ex.misleading:
        names = [m["feature"] for m in ex.misleading][::-1]
        pos = [m["position"] for m in ex.misleading][::-1]
        ax.barh(names, pos, color="#c0504d")
        ax.axvline(0, color="#4f81bd", lw=2, label=f"typical {true.lower()} (true)")
        ax.axvline(1, color="#c0504d", lw=2, ls="--", label=f"typical {pred.lower()} (predicted)")
        ax.axvline(0.5, color="grey", lw=0.8, ls=":")
        ax.set_xlabel("where the value sits between the two class medians (training data)", fontsize=8)
        ax.legend(fontsize=7, loc="lower right")
        ax.tick_params(labelsize=8)
    else:
        ax.axis("off")
        ax.text(0.5, 0.5, "no single important feature on the wrong side", ha="center", fontsize=9)
    ax.set_title("features that misled the model", fontsize=9)
    tx = fig.add_subplot(gs[1, 3:])
    tx.axis("off")
    tx.text(0, 1, "\n".join(textwrap.wrap(ex.reason, 105)), va="top", fontsize=8.5, family="sans-serif")
    fig.suptitle(f"{row['filename']}  ·  patient {row['patient_id']}  ·  true {true}  →  predicted "
                 f"{pred}  (P(parasitized) = {proba:.2f})  ·  {ex.category}", fontsize=10)
    fig.tight_layout()
    fig.savefig(path, dpi=100)
    plt.close(fig)


def overview(df: pd.DataFrame, title: str, path: Path) -> None:
    n, cols_ = len(df), 12
    rows = int(np.ceil(n / cols_))
    fig, axes = plt.subplots(rows, cols_, figsize=(cols_ * 1.25, rows * 1.45))
    for ax in np.ravel(axes):
        ax.axis("off")
    short = {c: i + 1 for i, c in enumerate(sorted(df["category"].unique()))}
    for ax, (_, r) in zip(np.ravel(axes), df.iterrows(), strict=False):
        ax.imshow(pipeline.read_image(str(RAW / r["path"]))[..., ::-1])
        ax.set_title(f"#{short[r['category']]} p={r['proba_parasitized']:.2f}", fontsize=6.5)
    legend = "   ".join(f"#{i}: {c}" for c, i in short.items())
    fig.suptitle(f"{title}\n{legend}", fontsize=8)
    fig.tight_layout()
    fig.savefig(path, dpi=110)
    plt.close(fig)


def importance_figure(per_f: pd.DataFrame, per_g: pd.DataFrame, path: Path) -> None:
    fig, (a, b) = plt.subplots(1, 2, figsize=(13, 5.5), gridspec_kw={"width_ratios": [1.3, 1]})
    top = per_f.head(15)[::-1]
    a.barh(top["feature"], top["importance"], xerr=top["std"], color="#4f81bd")
    a.set_title("top 15 features (one feature shuffled)", fontsize=10)
    a.set_xlabel("accuracy drop on held-out training folds")
    g = per_g[::-1]
    b.barh(g["family"], g["importance"], xerr=g["std"], color="#9bbb59")
    b.set_title("feature families (whole family shuffled)", fontsize=10)
    b.set_xlabel("accuracy drop on held-out training folds")
    for ax in (a, b):
        ax.tick_params(labelsize=8)
    fig.tight_layout()
    fig.savefig(path, dpi=120)
    plt.close(fig)


def write_report(out: pd.DataFrame, per_f: pd.DataFrame, per_g: pd.DataFrame, drop: pd.DataFrame,
                 card: dict) -> None:
    fn, fp = out[out["label"] == 1], out[out["label"] == 0]
    cat = (out.assign(kind=np.where(out["label"] == 1, "missed infection (FN)", "false alarm (FP)"))
           .groupby(["kind", "category"]).size().rename("cells").reset_index())
    lines = [
        "# Failure analysis — misclassified test cells",
        "",
        (f"Frozen model: **{card['model']}** (sha256 `{card['sha256'][:12]}…`), threshold "
        f"{card['threshold']}. {len(out)} of 5,555 test cells are wrong: **{len(fn)} missed "
        f"infections** (parasitized → uninfected) and **{len(fp)} false alarms** "
        "(uninfected → parasitized)."),
        "",
        ("Generated by `ml/scripts/failure_analysis.py` after the single test run. Reference medians "
        "and importances come from **training rows only** (R7); nothing here changes the model."),
        "",
        "## Failure types",
        "",
        "| Kind | Failure type | Cells |",
        "|---|---|---|",
        *[f"| {r.kind} | {r.category} | {r.cells} |" for r in cat.itertuples()],
        "",
        (f"Confident errors flagged for an expert label re-check (≥ {E.CONFIDENT:.0%} sure): "
        f"**{int(out['label_recheck'].sum())}** — the dataset is known to contain mislabelled cells "
        "(Fuhad et al. 2020; Chakradeo, Delves & Titarenko 2020, IEEE DataPort)."),
        "",
        "Patients with the most errors: "
        + ", ".join(f"{p} ({n})" for p, n in out["patient_id"].value_counts().head(5).items()) + ".",
        "",
        "## What the model relies on (permutation importance, held-out training folds)",
        "",
        "![importance](../outputs/figures/permutation_importance.png)",
        "",
        "Two views, both on the 5 locked patient-grouped **training** folds:",
        "",
        "* **Shuffled** — shuffle the family in the fitted model: what the model *relies on*.",
        "* **Removed** — refit without the family: how much information *only* that family carries.",
        "",
        "| Feature family | Accuracy drop when shuffled | Accuracy drop when removed (refit) |",
        "|---|---|---|",
        *[f"| {r.family} | {r.importance:.4f} ± {r.std:.4f} | "
          f"{drop.set_index('family').at[r.family, 'drop']:+.4f} |" for r in per_g.itertuples()],
        "",
        (f"Refit with all features: {drop['cv_accuracy'].iloc[0]:.4f}. The forest routes most "
         "decisions through the LAB colour histograms (shuffling them alone collapses it to chance), "
         "yet removing them and refitting costs little: the spot, colour and darkness features carry "
         "almost the same information. So the *feature set* is redundant (a model retrained without "
         "the histograms is nearly as accurate), but the *frozen* forest itself leans heavily on the "
         "fixed-range LAB histograms: a stain/colour shift that moves pixels across histogram bins "
         "would hurt it more than the refit numbers suggest (see the improvement ideas in the report)."),
        "",
        "Single features (top 10): "
        + ", ".join(f"`{r.feature}` {r.importance:.4f}" for r in per_f.head(10).itertuples()) + ".",
        ("Correlated features share credit when shuffled one at a time, so single-feature numbers "
         "are small; the family tables are the fairer view (scikit-learn permutation-importance docs)."),
        "",
        "## Overview",
        "",
        "![missed infections](../outputs/figures/failures_overview_FN.png)",
        "",
        "![false alarms](../outputs/figures/failures_overview_FP.png)",
        "",
        "## Every misclassified cell",
        "",
        ("Each figure (`ml/outputs/figures/failures/<kind>_<n>_<file>.png`, regenerate with the "
        "script) shows the 8 pipeline steps, the misleading features and the reason below."),
        "",
    ]
    for kind, df in (("Missed infections (true Parasitized → predicted Uninfected)", fn),
                     ("False alarms (true Uninfected → predicted Parasitized)", fp)):
        lines += [f"### {kind}", "", "| # | Cell (patient) | P(parasitized) | Type | Reason |",
                  "|---|---|---|---|---|"]
        lines += [f"| {r.figure.split('_')[1]} | `{r.filename}` ({r.patient_id}) | "
                  f"{r.proba_parasitized:.2f} | {r.category} | {r.reason.replace('|', '/')} |"
                  for r in df.itertuples()]
        lines.append("")
    REPORT.write_text("\n".join(lines))


def main() -> None:
    model, cols, thr, card = load_frozen()
    df = pd.read_csv(ROOT / "ml/outputs/features/features.csv")
    train = df[df["split"] == "train"].reset_index(drop=True)
    ref = E.ClassReference.from_training(train, cols)
    per_f, per_g, drop = importance(model, train, cols)
    imp = per_f.set_index("feature")["importance"]

    pred = pd.read_csv(RES / "test_predictions.csv")
    wrong = (pred[pred["correct"] == 0]
             .merge(df[df["split"] == "test"], on=["filename", "path", "patient_id", "label"])
             .sort_values(["label", "proba_parasitized"], ascending=[False, True])
             .reset_index(drop=True))
    assert len(wrong) == (pred["correct"] == 0).sum(), "every wrong cell must have its features"

    # Sanity: the frozen model still gives the saved probabilities (no silent change).
    p_now = model.predict_proba(wrong[cols])[:, 1]
    assert np.allclose(p_now, wrong["proba_parasitized"]), "model output differs from test run"

    CELLS.mkdir(parents=True, exist_ok=True)
    rows = []
    counter = {"FN": 0, "FP": 0}
    for _, r in wrong.iterrows():
        proba = float(r["proba_parasitized"])
        ex = E.explain(r, proba, ref, imp)
        kind = "FN" if r["label"] == 1 else "FP"
        counter[kind] += 1
        fig = f"{kind}_{counter[kind]:03d}_{Path(r['filename']).stem}.png"
        res = pipeline.run(pipeline.read_image(str(RAW / r["path"])))
        cell_figure(res, r, proba, ex, CELLS / fig)
        rows.append({"filename": r["filename"], "path": r["path"], "patient_id": r["patient_id"],
                     "label": int(r["label"]), "pred": int(proba >= thr), "proba_parasitized": proba,
                     "category": ex.category, "label_recheck": ex.label_recheck,
                     "misleading_features": "; ".join(
                         f"{m['feature']}={m['value']:.4g} (true {m['median_true']:.4g}, "
                         f"pred {m['median_pred']:.4g})" for m in ex.misleading),
                     "reason": ex.reason, "figure": fig})
    out = pd.DataFrame(rows)
    out.to_csv(RES / "failure_analysis.csv", index=False)

    overview(out[out["label"] == 1], f"Missed infections: {int((out['label'] == 1).sum())} parasitized "
             "cells predicted uninfected (sorted by P(parasitized))", FIGS / "failures_overview_FN.png")
    overview(out[out["label"] == 0], f"False alarms: {int((out['label'] == 0).sum())} uninfected "
             "cells predicted parasitized", FIGS / "failures_overview_FP.png")
    importance_figure(per_f, per_g, FIGS / "permutation_importance.png")
    write_report(out, per_f, per_g, drop, card)

    print(out.groupby(["label", "category"]).size().to_string())
    print(f"label re-check flags: {int(out['label_recheck'].sum())}")
    print(per_g.to_string(index=False))
    print(f"→ {REPORT.relative_to(ROOT)}, {len(out)} figures in {CELLS.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
