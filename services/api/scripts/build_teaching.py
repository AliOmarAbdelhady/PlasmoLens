"""Run uv run python services/api/scripts/build_teaching.py after build_demo and build_similar.

https://scikit-learn.org/stable/modules/cross_validation.html — split related samples by group.
https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.StratifiedGroupKFold.html
— preserve class balance while keeping each patient together.
https://scikit-learn.org/stable/modules/calibration.html — fit sigmoid on held-out scores.
"""

import hashlib
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.base import clone

from plasmolens import model
from plasmolens.analysis import NAMES, Analyzer

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "ml/outputs"
MODELS = OUT / "models"


def main() -> None:
    an = Analyzer.load(MODELS)
    card = json.loads((MODELS / "model_card.json").read_text())
    manifest = json.loads((ROOT / "apps/web/public/demo/manifest.json").read_text())
    split = pd.read_csv(OUT / "split.csv").query("split == 'train'")
    train = pd.read_csv(OUT / "features/features.csv").query("split == 'train'")
    train = train.merge(
        split[["filename", "patient_id", "label", "path"]], validate="one_to_one", sort=False
    ).set_index("filename")
    if len(train) != card["n_train"] or manifest["split"] != "train" or an.similar is None:
        raise ValueError("Expected the complete training set, demo manifest and similarity pool")
    x = train[an.columns].to_numpy()
    y = train.label.to_numpy()
    groups = train.patient_id.to_numpy()
    folds = model.grouped_folds(y, groups, seed=1)
    scores = np.full(len(y), np.nan)
    for fit, valid in model.splits_from_folds(folds):
        if np.intersect1d(groups[fit], groups[valid]).size:
            raise ValueError("Patient overlap")
        forest = clone(an.model).set_params(n_jobs=-1).fit(x[fit], y[fit])
        scores[valid] = forest.predict_proba(x[valid])[:, 1]
    items = []
    for demo in manifest["items"]:
        i = train.index.get_loc(demo["file"])
        if NAMES[int(y[i])] != demo["label"] or str(groups[i]) != str(demo["patient_id"]):
            raise ValueError("Demo does not match training split")
        items.append(
            {
                "file": demo["file"],
                "label": demo["label"],
                "fold": int(folds[i]) + 1,
                "n_spots": int(train.iloc[i]["n_spots"]),
                "spot_area_ratio": float(train.iloc[i]["spot_area_ratio"]),
                "decision": NAMES[int(scores[i] >= an.threshold)],
                "probability_parasitized": float(scores[i]),
            }
        )
    print("OOF demo cases", len(items), "errors", sum(i["label"] != i["decision"] for i in items))
    pool = train.loc[
        an.similar.filenames,
        ["n_spots", "spot_area_ratio", "darkest_value", "glcm_contrast", "edge_density"],
    ]
    svm = model.calibrated_svm(groups, card["params"]["svm"]).fit(x, y)
    path = MODELS / "opinion.joblib"
    joblib.dump(svm, path)
    meta = {
        "items": items,
        "pool": pool.to_dict(orient="index"),
        "model_sha256": an.model_sha256,
        "pipeline_hash": an.pipeline_hash,
        "svm_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
    }
    (MODELS / "teaching.json").write_text(json.dumps(meta, allow_nan=False))


if __name__ == "__main__":
    main()
