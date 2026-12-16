"""One complete analysis of one cell image — the single entry point for the API and apps.

``analyse()`` runs the same pipeline and the same frozen model as the notebook and returns
everything a result screen needs: decision, probability, the 8 step images (RULES.md §5),
an overlay, the 88 features, a why-explanation, quality / out-of-distribution warnings and
where the key features sit among training cells. Nothing here is fitted: every statistic
comes from ``Reference`` (built from TRAINING rows only, RULES.md R7).

Explanations and warnings are returned as stable ``code`` + ``params`` (for the apps' English
and Arabic translations) plus an English ``text``.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

import cv2
import numpy as np
import pandas as pd

from plasmolens import explain, features, pipeline
from plasmolens.reference import Reference
from plasmolens.similar import SimilarIndex

NAMES = {0: "Uninfected", 1: "Parasitized"}


def pipeline_hash(cfg: pipeline.PipelineConfig | None = None) -> str:
    """Hash of the pipeline settings + feature version (parity between API and notebook)."""
    cfg = cfg or pipeline.PipelineConfig()
    blob = json.dumps({"config": asdict(cfg), "features_version": features.FEATURES_VERSION},
                      sort_keys=True)
    return hashlib.sha256(blob.encode()).hexdigest()[:16]


# ── image-level quality metrics ─────────────────────────────────────────────────────────
def image_metrics(img: np.ndarray, res: pipeline.PipelineResult) -> dict[str, float]:
    """Numbers that say whether the image looks like the dataset's segmented single cells."""
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    frame = np.concatenate([gray[0], gray[-1], gray[:, 0], gray[:, -1]])
    _, fg = cv2.threshold(cv2.cvtColor(res.enhanced, cv2.COLOR_BGR2GRAY), 0, 255,
                          cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    n, _, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    big = int((stats[1:, cv2.CC_STAT_AREA] >= 0.02 * gray.size).sum()) if n > 1 else 0
    lap = cv2.Laplacian(res.lab[..., 0].astype(np.float64), cv2.CV_64F)
    inside = res.eroded_mask
    return {
        "border_black_fraction": float((frame < 15).mean()),
        "cell_fraction": float(res.cell_mask.mean()),
        "n_large_objects": float(big),
        "sharpness": float(lap[inside].var()) if inside.any() else 0.0,
        "height": float(img.shape[0]),
        "width": float(img.shape[1]),
    }


@dataclass
class Message:
    code: str
    text: str
    params: dict[str, Any] = field(default_factory=dict)


def quality_check(metrics: dict[str, float], feats: pd.Series, ref: Reference) -> list[Message]:
    """Warnings when the input is unlike the training cells (the result may be unreliable)."""
    q, out = ref.image_stats, []
    if metrics["border_black_fraction"] < q["border_black_fraction_p01"]:
        out.append(Message("no_black_background",
                           "The image does not have the black background of a segmented cell. "
                           "PlasmoLens expects one cell cut out on black.",
                           {"value": round(metrics["border_black_fraction"], 3)}))
    if metrics["n_large_objects"] > q["n_large_objects_p995"]:
        out.append(Message("several_objects", "More than one large object was found; the image "
                           "may contain several cells. Only the largest is analysed.",
                           {"count": int(metrics["n_large_objects"])}))
    if not q["cell_fraction_p005"] <= metrics["cell_fraction"] <= q["cell_fraction_p995"]:
        out.append(Message("unusual_cell_size", "The cell fills an unusual part of the image "
                           "compared with the training cells.",
                           {"value": round(metrics["cell_fraction"], 3)}))
    if metrics["sharpness"] < q["sharpness_p005"]:
        out.append(Message("blurry", "The cell looks blurrier than almost all training cells.",
                           {"value": round(metrics["sharpness"], 2)}))
    if not (q["side_min"] <= min(metrics["height"], metrics["width"])
            and max(metrics["height"], metrics["width"]) <= q["side_max"]):
        out.append(Message("unusual_image_size", "The image size is outside the range of the "
                           "training cells.", {"height": int(metrics["height"]),
                                               "width": int(metrics["width"])}))
    dist, n_out = ref.ood_distance(feats)
    if dist > ref.ood["threshold"]:
        out.append(Message("out_of_distribution", "The cell's measurements are unlike 99.5% of "
                           "the training cells, so the decision is less reliable.",
                           {"distance": round(dist, 2), "threshold": round(ref.ood["threshold"], 2),
                            "features_out_of_range": n_out}))
    return out


# ── explanation for any prediction ──────────────────────────────────────────────────────
def explain_prediction(feats: pd.Series, proba: float, threshold: float,
                       ref: Reference) -> dict[str, Any]:
    """Why the model decided what it did: a reason + features for and against the decision."""
    pred = int(proba >= threshold)
    other = 1 - pred
    imp = ref.importance
    row = feats.copy()
    support = explain.misleading_features(row, other, pred, ref.classes, imp, top=4)
    against = explain.misleading_features(row, pred, other, ref.classes, imp, top=3)
    n, ratio = int(row["n_spots"]), float(row["spot_area_ratio"])
    if pred == 1 and n > 0:
        reason = Message("spots_found", f"{n} dark-purple spot(s) were found inside the cell, "
                         f"covering {ratio:.1%} of it. Parasite chromatin stains dark purple with "
                         "Giemsa, so this looks like an infected cell.",
                         {"n_spots": n, "spot_area_ratio": round(ratio, 4)})
    elif pred == 1:
        reason = Message("infected_colour_no_spot", "No distinct purple spot was found, but the "
                         "cell's colour and texture statistics resemble infected cells.", {})
    elif n == 0:
        reason = Message("no_spots", "No dark-purple spot was found inside the cell, and its "
                         "colour and texture look like typical uninfected cells.", {})
    else:
        reason = Message("spots_too_small", f"{n} small spot(s) were found, but they are too "
                         "small or faint to look like a parasite; the rest of the cell looks "
                         "uninfected.", {"n_spots": n, "spot_area_ratio": round(ratio, 4)})
    conf = proba if pred == 1 else 1 - proba
    confidence = ("borderline" if abs(proba - threshold) < explain.BORDERLINE
                  else "high" if conf >= explain.CONFIDENT else "moderate")
    doc = lambda f: dict(zip(("meaning", "why"), features.describe(f["feature"]), strict=True))
    return {
        "decision": NAMES[pred],
        "confidence": confidence,
        "reason": asdict(reason),
        "supporting": [f | doc(f) for f in support],
        "opposing": [f | doc(f) for f in against],
        "note": "Typical values are medians of training cells of each class.",
    }


# ── the full analysis ───────────────────────────────────────────────────────────────────
@dataclass
class Analysis:
    decision: str
    probability: float  # P(parasitized)
    threshold: float
    borderline: bool
    result: pipeline.PipelineResult
    overlay: np.ndarray  # RGB
    features: dict[str, float]
    explanation: dict[str, Any]
    quality: list[Message]
    positions: list[dict[str, Any]]
    metrics: dict[str, float]
    similar: dict[str, Any] | None = None  # most similar training cells (if the index exists)


def overlay(res: pipeline.PipelineResult) -> np.ndarray:
    """Original cell (RGB) with the cell outline (eroded mask) and each spot outlined."""
    out = res.original[..., ::-1].copy()
    cnts, _ = cv2.findContours(res.eroded_mask.astype(np.uint8), cv2.RETR_EXTERNAL,
                               cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(out, cnts, -1, (255, 255, 255), 1)
    spots, _ = cv2.findContours((res.labels > 0).astype(np.uint8), cv2.RETR_EXTERNAL,
                                cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(out, spots, -1, (255, 230, 0), 1)
    return out


class Analyzer:
    """Frozen model + training reference, loaded once (per process)."""

    def __init__(self, model: Any, columns: list[str], threshold: float, ref: Reference,
                 model_sha256: str, similar: SimilarIndex | None = None):
        assert list(columns) == ref.features, "reference and model feature order differ"
        self.model, self.columns, self.threshold = model, list(columns), float(threshold)
        self.ref, self.model_sha256, self.similar = ref, model_sha256, similar
        self.pipeline_hash = pipeline_hash()

    @classmethod
    def load(cls, models_dir: Path) -> Analyzer:
        """Load model.joblib (SHA-256 checked against model_card.json) and reference.json."""
        import joblib  # allowed only for saving/loading scikit-learn models (RULES.md §3)

        card = json.loads((models_dir / "model_card.json").read_text())
        blob = (models_dir / "model.joblib").read_bytes()
        sha = hashlib.sha256(blob).hexdigest()
        if sha != card["sha256"]:
            raise RuntimeError("model.joblib does not match model_card.json")
        import warnings

        from sklearn.exceptions import InconsistentVersionWarning

        with warnings.catch_warnings():  # a model pickled by another sklearn is refused
            warnings.simplefilter("error", InconsistentVersionWarning)
            bundle = joblib.load(models_dir / "model.joblib")
        ref = Reference.load(models_dir / "reference.json")
        if ref.model_sha256 != sha:
            raise RuntimeError("reference.json was built for a different model")
        similar = None
        if (models_dir / "similar.npz").exists():  # optional: built from the dataset
            similar = SimilarIndex.load(models_dir / "similar.npz")
            if similar.model_sha256 != sha:
                raise RuntimeError("similar.npz was built for a different model")
        return cls(bundle["model"], bundle["features"], bundle["threshold"], ref, sha, similar)

    def vector(self, feats: dict[str, float]) -> np.ndarray:
        # the model was fitted on a NumPy array in this column order (train_models.py)
        return np.array([[feats[c] for c in self.columns]], dtype=np.float64)

    def predict_proba(self, feats: dict[str, float]) -> float:
        return float(self.model.predict_proba(self.vector(feats))[0, 1])

    def analyse(self, img: np.ndarray) -> Analysis:
        res = pipeline.run(img)
        feats = features.extract(res)
        proba = self.predict_proba(feats)
        row = pd.Series(feats)
        metrics = image_metrics(img, res)
        return Analysis(
            decision=NAMES[int(proba >= self.threshold)], probability=proba,
            threshold=self.threshold, borderline=abs(proba - self.threshold) < explain.BORDERLINE,
            result=res, overlay=overlay(res), features=feats,
            explanation=explain_prediction(row, proba, self.threshold, self.ref),
            quality=quality_check(metrics, row, self.ref),
            positions=self.ref.positions(row), metrics=metrics,
            similar=(self.similar.query(self.model, self.vector(feats))
                     if self.similar is not None else None))
