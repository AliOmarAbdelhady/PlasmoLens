"""Tune the parasite-mask parameters on TRAINING rows only (RULES.md R7).

For each setting of (k_dark, k_blue, k_red, min_spot_area) we run the pipeline on a stratified
sample of training cells, compute the spot features only, and score them with patient-grouped
5-fold CV (the locked ``cv_fold`` column) using a scaled Logistic Regression. Spot features alone
isolate segmentation quality. The test set is never read.

Run: uv run python ml/scripts/tune_segmentation.py [--n 4000]
Output: ml/outputs/tuning/segmentation_grid.csv, ml/outputs/tuning/best_config.json
"""

from __future__ import annotations

import argparse
import itertools
import json
import os
import time
from concurrent.futures import ProcessPoolExecutor
from dataclasses import asdict, replace
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import balanced_accuracy_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from plasmolens import pipeline
from plasmolens.data import load_split, train_rows
from plasmolens.features import _spots

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "ml/data/raw/cell_images"
OUT = ROOT / "ml/outputs/tuning"
GRIDS: dict[str, dict[str, list[float]]] = {
    # Stage 1: coarse search over the whole plausible range.
    "coarse": {
        "k_dark": [1.5, 2.0, 2.5, 3.0],
        "k_blue": [0.0, 0.5, 1.0, 1.5],
        "k_red": [0.0, 1.0, 2.0, 3.0],
        "min_spot_area": [4, 8, 12, 20],
    },
    # Stage 2: the coarse optimum was on the grid edge (k_dark=3, k_red=3) -> extend past it.
    "fine": {
        "k_dark": [2.75, 3.0, 3.5, 4.0, 4.5],
        "k_blue": [0.5, 1.0],
        "k_red": [2.5, 3.0, 4.0, 5.0, 6.0],
        "min_spot_area": [6, 8, 10, 14],
    },
}
_IMAGES: list[np.ndarray] = []


def _init(paths: list[str]) -> None:
    os.environ["OMP_NUM_THREADS"] = "1"
    import cv2

    cv2.setNumThreads(0)
    _IMAGES.extend(pipeline.read_image(str(RAW / p)) for p in paths)


def _spot_features(params: dict) -> np.ndarray:
    cfg = replace(pipeline.PipelineConfig(), **params)
    rows = []
    for img in _IMAGES:
        r = pipeline.run(img, cfg)
        cell = max(int(r.cell_mask.sum()), 1)
        s = _spots(r)
        rows.append([r.n_spots, r.spot_areas.sum() / cell,
                     (r.spot_areas.max() if r.n_spots else 0) / cell,
                     s["spot_dL"], s["spot_da"], s["spot_db"]])
    return np.asarray(rows, dtype=np.float64)


def _score(X: np.ndarray, y: np.ndarray, folds: np.ndarray) -> tuple[float, float]:
    scores = []
    for k in np.unique(folds):
        tr, va = folds != k, folds == k
        m = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
        m.fit(X[tr], y[tr])
        scores.append(balanced_accuracy_score(y[va], m.predict(X[va])))
    return float(np.mean(scores)), float(np.std(scores))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=4000)
    ap.add_argument("--stage", choices=list(GRIDS), default="fine")
    args = ap.parse_args()

    train = train_rows(load_split(ROOT / "ml/outputs/split.csv"))
    sample = pd.concat(
        [train[train["label"] == k].sample(args.n // 2, random_state=7) for k in (0, 1)],
        ignore_index=True,
    )
    assert (sample["split"] == "train").all()
    y, folds = sample["label"].to_numpy(), sample["cv_fold"].to_numpy()

    GRID = GRIDS[args.stage]
    combos = [dict(zip(GRID, v)) for v in itertools.product(*GRID.values())]
    t0 = time.perf_counter()
    with ProcessPoolExecutor(os.cpu_count(), initializer=_init,
                             initargs=(sample["path"].tolist(),)) as ex:
        feats = list(ex.map(_spot_features, combos))
    rows = []
    for params, X in zip(combos, feats):
        mean, std = _score(X, y, folds)
        fp = float((X[y == 0, 0] > 0).mean())  # healthy cells with ≥1 spot
        tp = float((X[y == 1, 0] > 0).mean())
        rows.append({**params, "cv_bal_acc": mean, "cv_std": std,
                     "healthy_with_spot": fp, "infected_with_spot": tp})
    res = pd.DataFrame(rows).sort_values("cv_bal_acc", ascending=False)
    OUT.mkdir(parents=True, exist_ok=True)
    res.to_csv(OUT / f"segmentation_grid_{args.stage}.csv", index=False)

    default = res.merge(pd.DataFrame([{k: getattr(pipeline.PipelineConfig(), k) for k in GRID}]))
    if args.stage == "coarse":
        print("top 8:\n", res.head(8).round(4).to_string(index=False))
        return
    best = res.iloc[0]
    best_params: dict = {k: (int(best[k]) if k == "min_spot_area" else float(best[k])) for k in GRID}
    cfg = replace(pipeline.PipelineConfig(), **best_params)
    (OUT / "best_config.json").write_text(json.dumps({
        "config": asdict(cfg), "cv_bal_acc": best["cv_bal_acc"], "cv_std": best["cv_std"],
        "n_train_images": len(sample), "grids": GRIDS, "selected_on": "train rows only (R7)",
    }, indent=2))
    print(f"{len(combos)} settings × {len(sample)} train images in {time.perf_counter() - t0:.0f}s")
    print("default:\n", default.round(4).to_string(index=False))
    print("top 8:\n", res.head(8).round(4).to_string(index=False))


if __name__ == "__main__":
    main()
