"""Training-set reference statistics shipped next to the frozen model (``reference.json``).

The API has no dataset (RULES.md §4: data is never committed or deployed), so everything an
analysis compares a new cell against is summarised here — from TRAINING rows only (R7):

* class medians / quartiles and cut-offs (explanations, ``explain.ClassReference``);
* permutation importance from held-out training folds;
* per-class quantiles of key features ("where this cell sits");
* an out-of-distribution test: Mahalanobis distance of the standardised features under a
  Ledoit–Wolf shrunk covariance (well-conditioned for 88 correlated features), with the
  threshold at the 99.5th percentile of training distances
  (https://scikit-learn.org/stable/modules/covariance.html#shrunk-covariance,
  https://scikit-learn.org/stable/modules/outlier_detection.html);
* image-level quality limits (black background, objects, cell size, sharpness, image size).
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.covariance import LedoitWolf

from plasmolens import explain, features

KEY_FEATURES = ["n_spots", "spot_area_ratio", "largest_spot_area", "darkest_value",
                "std_lab_a", "hist_lab_a_5"]
QUANTILES = np.linspace(0, 1, 101)


@dataclass
class Reference:
    features: list[str]
    model_sha256: str
    classes: explain.ClassReference
    importance: pd.Series
    distributions: dict[str, dict[str, list[float]]]
    ood: dict[str, Any]
    image_stats: dict[str, float]

    # ── build / save / load ────────────────────────────────────────────────────────────
    @classmethod
    def build(cls, train: pd.DataFrame, cols: list[str], model_sha256: str,
              importance: pd.DataFrame, image_stats: dict[str, float]) -> Reference:
        assert (train["split"] == "train").all(), "reference must use training rows only (R7)"
        X = train[cols].to_numpy(float)
        mean, scale = X.mean(0), X.std(0)
        scale[scale == 0] = 1.0
        Z = (X - mean) / scale
        lw = LedoitWolf().fit(Z)
        d = np.sqrt(np.einsum("ij,jk,ik->i", Z - lw.location_, lw.precision_, Z - lw.location_))
        dist = {f: {str(lab): np.quantile(train.loc[train["label"] == lab, f], QUANTILES).tolist()
                    for lab in (0, 1)} for f in KEY_FEATURES}
        return cls(
            features=list(cols), model_sha256=model_sha256,
            classes=explain.ClassReference.from_training(train, cols),
            importance=importance.set_index("feature")["importance"].reindex(cols).fillna(0.0),
            distributions=dist,
            ood={"mean": mean.tolist(), "scale": scale.tolist(),
                 "location": lw.location_.tolist(), "precision": lw.precision_.tolist(),
                 "threshold": float(np.quantile(d, 0.995)),
                 "lo": np.quantile(X, 0.005, axis=0).tolist(),
                 "hi": np.quantile(X, 0.995, axis=0).tolist(),
                 "n_train": len(X)},
            image_stats=image_stats)

    def to_dict(self) -> dict[str, Any]:
        return {"features": self.features, "model_sha256": self.model_sha256,
                "classes": self.classes.to_dict(),
                "importance": {k: float(v) for k, v in self.importance.items()},
                "distributions": self.distributions, "ood": self.ood,
                "image_stats": self.image_stats}

    def save(self, path: Path) -> None:
        path.write_text(json.dumps(self.to_dict()))

    @classmethod
    def load(cls, path: Path) -> Reference:
        d = json.loads(path.read_text())
        return cls(features=d["features"], model_sha256=d["model_sha256"],
                   classes=explain.ClassReference.from_dict(d["classes"]),
                   importance=pd.Series(d["importance"]).reindex(d["features"]).fillna(0.0),
                   distributions=d["distributions"], ood=d["ood"], image_stats=d["image_stats"])

    # ── queries ────────────────────────────────────────────────────────────────────────
    def ood_distance(self, feats: pd.Series) -> tuple[float, int]:
        """(Mahalanobis distance, number of features outside the training 0.5–99.5 % range)."""
        x = feats[self.features].to_numpy(float)
        z = (x - np.asarray(self.ood["mean"])) / np.asarray(self.ood["scale"])
        c = z - np.asarray(self.ood["location"])
        dist = float(np.sqrt(c @ np.asarray(self.ood["precision"]) @ c))
        n_out = int(((x < np.asarray(self.ood["lo"])) | (x > np.asarray(self.ood["hi"]))).sum())
        return dist, n_out

    def positions(self, feats: pd.Series) -> list[dict[str, Any]]:
        """Percentile of each key feature among training uninfected and parasitized cells."""
        out = []
        for f in KEY_FEATURES:
            v = float(feats[f])
            q0 = np.asarray(self.distributions[f]["0"])
            q1 = np.asarray(self.distributions[f]["1"])
            meaning, why = features.describe(f)
            out.append({
                "feature": f, "value": v, "meaning": meaning, "why": why,
                "percentile_uninfected": _percentile(q0, v),
                "percentile_parasitized": _percentile(q1, v),
                "median_uninfected": float(q0[50]), "median_parasitized": float(q1[50]),
                "quantiles_uninfected": [float(q0[i]) for i in (5, 25, 50, 75, 95)],
                "quantiles_parasitized": [float(q1[i]) for i in (5, 25, 50, 75, 95)],
            })
        return out


def _percentile(q: np.ndarray, v: float) -> float:
    """Approximate percentile of v from 101 stored quantiles (ties → middle of the tie)."""
    lo, hi = np.searchsorted(q, v, "left"), np.searchsorted(q, v, "right")
    return float(np.clip((lo + hi) / 2, 0, 100))
