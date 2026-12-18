"""Copy 13 misclassified TEST cells + their saved failure analysis into apps/web/public/failures/.

The website and the mobile app show these cells in a "Where the model failed" gallery
(user decision 2026-12-18, docs/DECISIONS.md). Two cells per failure type, one when the type has
a single cell (7 types → 13 cells).

R7: nothing here evaluates, fits or tunes anything. The model is never loaded. Each cell's
prediction, probability, failure type, reason and misleading features are read from the saved
one-time results (ml/outputs/results/failure_analysis.csv, written after TEST_EVALUATED.lock).
The 8 step images come from the fixed pipeline (no learned parameters), exactly as
build_features.py and failure_analysis.py already ran it on these cells.
RULES §4: the dataset is never committed. The output folder is git-ignored and rebuilt like
the demo gallery (ml/scripts/build_demo.py).

Run: uv run python ml/scripts/build_failures.py
"""

from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

import cv2
import numpy as np
import pandas as pd

from plasmolens import pipeline
from plasmolens.data import load_split
from plasmolens.viz import step_panels

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "ml/data/raw/cell_images"
RES = ROOT / "ml/outputs/results"
OUT = ROOT / "apps/web/public/failures"
PER_TYPE = 2
SEED = 42
STEP_KEYS = ["original", "enhanced", "cell_mask", "eroded_mask", "purple_mask", "opened_mask",
             "edges", "components"]  # same order as @plasmolens/domain STEP_KEYS
NAMES = {0: "Uninfected", 1: "Parasitized"}
# Stable codes for the 7 failure types (plasmolens.explain.explain) → i18n keys in the apps.
TYPES = {
    "missed parasite: no purple spot found": "no_spot",
    "missed parasite: spot too small or faint": "faint_spot",
    "missed parasite: clear spot outweighed by other features": "outweighed",
    "false spot: purple object on or attached to the cell": "false_object",
    "false spot: on the cell edge": "false_edge",
    "colour/texture looked infected (no spot)": "colour_texture",
    "segmentation: unusual cell mask": "segmentation",
}
_MIS = re.compile(r"(?P<f>\w+)=(?P<v>[-\d.e+]+) \(true (?P<t>[-\d.e+]+), pred (?P<p>[-\d.e+]+)\)")


def misleading(s: str) -> list[dict]:
    """Parse 'feat=v (true a, pred b); …' from failure_analysis.csv."""
    out = [{"feature": m["f"], "value": float(m["v"]), "median_true": float(m["t"]),
            "median_pred": float(m["p"])} for m in _MIS.finditer(s if isinstance(s, str) else "")]
    if isinstance(s, str) and s.strip() and not out:
        raise ValueError(f"cannot parse misleading features: {s!r}")
    return out


def pick(fa: pd.DataFrame) -> pd.DataFrame:
    """PER_TYPE cells per failure type, from different patients, reproducible."""
    unknown = set(fa["category"]) - set(TYPES)
    if unknown:
        raise ValueError(f"failure types without a code: {unknown}")
    parts = [g.drop_duplicates("patient_id").sample(min(PER_TYPE, g["patient_id"].nunique()),
                                                    random_state=SEED)
             for _, g in fa.groupby("category", sort=True)]
    return pd.concat(parts).sort_values(["category", "filename"]).reset_index(drop=True)


def to_png(im: np.ndarray) -> bytes:
    """RGB float/uint8 or bool mask → PNG bytes (same encoding as the API's step images)."""
    if im.dtype == bool:
        arr = im.astype(np.uint8) * 255
    elif im.dtype != np.uint8:
        arr = np.clip(np.asarray(im) * 255, 0, 255).astype(np.uint8)
    else:
        arr = im
    if arr.ndim == 3:
        arr = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)
    ok, buf = cv2.imencode(".png", arr)
    assert ok
    return buf.tobytes()


def main() -> None:
    if not (RES / "TEST_EVALUATED.lock").exists():
        raise SystemExit("run evaluate_test.py and failure_analysis.py first")
    split = load_split(ROOT / "ml/outputs/split.csv").set_index("filename")
    fa = pd.read_csv(RES / "failure_analysis.csv")
    assert (split.loc[fa["filename"], "split"] == "test").all(), "failure cells must be test cells"
    chosen = pick(fa)
    n_test = int((split["split"] == "test").sum())

    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "steps").mkdir(parents=True)
    items = []
    for row in chosen.itertuples():
        src = RAW / row.path
        stem = Path(row.filename).stem
        shutil.copyfile(src, OUT / row.filename)  # byte-for-byte, no processing
        img = cv2.imread(str(src), cv2.IMREAD_COLOR)
        steps = []
        for key, (title, im) in zip(STEP_KEYS, step_panels(pipeline.run(img)), strict=True):
            name = f"steps/{stem}_{key}.png"
            (OUT / name).write_bytes(to_png(im))
            steps.append({"key": key, "title": title, "file": name})
        items.append({
            "file": row.filename,
            "patient_id": row.patient_id,
            "truth": NAMES[int(row.label)],
            "predicted": NAMES[int(row.pred)],
            "probability_parasitized": float(row.proba_parasitized),
            "type": TYPES[row.category],
            "category": row.category,
            "reason": row.reason,
            "label_recheck": bool(row.label_recheck),
            "misleading": misleading(row.misleading_features),
            "steps": steps,
        })
    manifest = {
        "split": "test",
        "source": "ml/outputs/results/failure_analysis.csv (saved one-time test evaluation; no model run)",
        "n_misclassified": len(fa),
        "n_test": n_test,
        "items": items,
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False))
    print(f"wrote {len(items)} misclassified test cells to {OUT.relative_to(ROOT)}")
    print(chosen.groupby("category").size().to_string())


if __name__ == "__main__":
    main()
