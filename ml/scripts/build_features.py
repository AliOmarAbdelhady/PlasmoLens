"""Extract features for all 27,558 images → ml/outputs/features/features.csv (RULES.md §7.2).

One row per image: filename (ID), path, patient_id, split, cv_fold, label, then one column per
feature. Pipeline parameters are fixed (tuned on train rows only), so computing features for the
test images here does not leak anything: no statistic is fitted on them (R7). The test rows are
only *used* once, at final evaluation.

Run: uv run python ml/scripts/build_features.py
"""

from __future__ import annotations

import hashlib
import json
import os
import time
from concurrent.futures import ProcessPoolExecutor
from dataclasses import asdict
from pathlib import Path

import pandas as pd

from plasmolens import features, pipeline
from plasmolens.data import load_split

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "ml/data/raw/cell_images"
OUT = ROOT / "ml/outputs/features"
META = ["filename", "path", "patient_id", "split", "cv_fold", "label"]


def _init() -> None:
    os.environ["OMP_NUM_THREADS"] = "1"
    import cv2

    cv2.setNumThreads(0)


def _one(path: str) -> dict[str, float]:
    return features.extract(pipeline.run(pipeline.read_image(str(RAW / path))))


def config_hash() -> str:
    """Identifies the exact pipeline + feature settings that produced the CSV."""
    blob = json.dumps({"features_version": features.FEATURES_VERSION,
                       "pipeline": asdict(pipeline.PipelineConfig()),
                       "lab_ranges": features.LAB_RANGES, "hist_bins": features.HIST_BINS,
                       "glcm_levels": features.GLCM_LEVELS, "lbp": [features.LBP_P, features.LBP_R]},
                      sort_keys=True)
    return hashlib.sha256(blob.encode()).hexdigest()[:16]


def main() -> None:
    split = load_split(ROOT / "ml/outputs/split.csv")
    t0 = time.perf_counter()
    with ProcessPoolExecutor(os.cpu_count(), initializer=_init) as ex:
        rows = list(ex.map(_one, split["path"], chunksize=64))
    feats = pd.DataFrame(rows)
    df = pd.concat([split[META].reset_index(drop=True), feats], axis=1)
    OUT.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUT / "features.csv", index=False)
    (OUT / "features_meta.json").write_text(json.dumps({
        "config_hash": config_hash(), "pipeline_config": asdict(pipeline.PipelineConfig()),
        "n_rows": len(df), "n_features": feats.shape[1],
        "feature_columns": list(feats.columns),
    }, indent=2))
    print(f"{len(df)} images × {feats.shape[1]} features in {time.perf_counter() - t0:.1f}s "
          f"→ {(OUT / 'features.csv').relative_to(ROOT)} (config {config_hash()})")
    print("NaN cells:", int(feats.isna().sum().sum()))


if __name__ == "__main__":
    main()
