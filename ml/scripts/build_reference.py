"""Build ml/outputs/models/reference.json for serving (TRAINING rows only — RULES.md R7).

Summary statistics only (no images, no rows): class medians/quartiles, permutation
importance, key-feature quantiles, the out-of-distribution model and image-quality limits
measured on a stratified sample of training images.

Run: uv run python ml/scripts/build_reference.py
"""

from __future__ import annotations

import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

from plasmolens import analysis, pipeline
from plasmolens.reference import Reference

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "ml/data/raw/cell_images"
OUT = ROOT / "ml/outputs"
META = ["filename", "path", "patient_id", "split", "cv_fold", "label"]
N_IMAGES = 4000


def _metrics(path: str) -> dict[str, float]:
    img = pipeline.read_image(str(RAW / path))
    return analysis.image_metrics(img, pipeline.run(img))


def main() -> None:
    card = json.loads((OUT / "models/model_card.json").read_text())
    feat = pd.read_csv(OUT / "features/features.csv")
    train = feat[feat["split"] == "train"].reset_index(drop=True)
    cols = [c for c in feat.columns if c not in META]
    assert cols == card["features"], "features.csv columns differ from the frozen model"
    sample = (train.groupby("label", group_keys=False)
              .apply(lambda g: g.sample(N_IMAGES // 2, random_state=42), include_groups=False))
    paths = train.loc[sample.index, "path"].tolist()
    with ProcessPoolExecutor() as ex:
        m = pd.DataFrame(list(ex.map(_metrics, paths, chunksize=64)))
    image_stats = {
        "border_black_fraction_p01": float(m["border_black_fraction"].quantile(0.01)),
        "n_large_objects_p995": float(m["n_large_objects"].quantile(0.995)),
        "cell_fraction_p005": float(m["cell_fraction"].quantile(0.005)),
        "cell_fraction_p995": float(m["cell_fraction"].quantile(0.995)),
        "sharpness_p005": float(m["sharpness"].quantile(0.005)),
        "side_min": float(np.minimum(m["height"], m["width"]).quantile(0.001)),
        "side_max": float(np.maximum(m["height"], m["width"]).quantile(0.999)),
        "n_images": len(m),
    }
    imp = pd.read_csv(OUT / "results/permutation_importance.csv")
    ref = Reference.build(train, cols, card["sha256"], imp, image_stats)
    ref.save(OUT / "models/reference.json")
    print(json.dumps(image_stats, indent=1))
    print(f"OOD threshold {ref.ood['threshold']:.2f} (99.5th pct of {ref.ood['n_train']} training "
          f"distances) → ml/outputs/models/reference.json "
          f"({(OUT / 'models/reference.json').stat().st_size / 1e3:.0f} kB)")


if __name__ == "__main__":
    main()
