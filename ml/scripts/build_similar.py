"""Build ml/outputs/models/similar.npz — pool of TRAINING cells for "similar cells" (R7).

A stratified pool of training cells: the frozen model's leaf indices (for Random Forest
proximity), labels, patient ids, two display features and 96-px JPEG thumbnails made from the
dataset. Git-ignored and never committed (RULES.md §4); shipped with the model artefacts.

Run: uv run python ml/scripts/build_similar.py
"""

from __future__ import annotations

import hashlib
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import cv2
import joblib  # allowed only for loading the scikit-learn model (RULES.md §3)
import pandas as pd

from plasmolens.similar import SHOW_FEATURES, SimilarIndex

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "ml/data/raw/cell_images"
OUT = ROOT / "ml/outputs"
META = ["filename", "path", "patient_id", "split", "cv_fold", "label"]
POOL_PER_CLASS = 4000
THUMB = 96


def _thumb(path: str) -> bytes:
    img = cv2.imread(str(RAW / path), cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError(f"cannot read {path}")
    s = THUMB / max(img.shape[:2])
    if s < 1:
        img = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 85])
    assert ok
    return buf.tobytes()


def main() -> None:
    models = OUT / "models"
    card = json.loads((models / "model_card.json").read_text())
    blob = (models / "model.joblib").read_bytes()
    sha = hashlib.sha256(blob).hexdigest()
    assert sha == card["sha256"], "model.joblib does not match model_card.json"
    bundle = joblib.load(models / "model.joblib")
    feat = pd.read_csv(OUT / "features/features.csv")
    train = feat[feat["split"] == "train"]
    assert (train["split"] == "train").all()  # R7: the pool never contains test cells
    cols = [c for c in feat.columns if c not in META]
    assert cols == bundle["features"], "features.csv columns differ from the frozen model"
    pool = pd.concat([g.sample(min(POOL_PER_CLASS, len(g)), random_state=7)
                      for _, g in train.groupby("label")], ignore_index=True)
    with ProcessPoolExecutor() as ex:
        thumbs = list(ex.map(_thumb, pool["path"], chunksize=128))
    idx = SimilarIndex.build(bundle["model"], pool[cols].to_numpy(float),
                             pool["label"].to_numpy(), pool["filename"].tolist(),
                             pool["patient_id"].astype(str).tolist(),
                             pool[list(SHOW_FEATURES)].to_numpy(float), thumbs, sha)
    idx.save(models / "similar.npz")
    size = (models / "similar.npz").stat().st_size / 2**20
    print(f"pool {len(idx)} training cells from {pool['patient_id'].nunique()} patients, "
          f"leaves {idx.leaves.dtype} {idx.leaves.shape}, thumbs {idx.thumbs.nbytes / 2**20:.1f} "
          f"MiB → similar.npz {size:.1f} MiB")


if __name__ == "__main__":
    main()
