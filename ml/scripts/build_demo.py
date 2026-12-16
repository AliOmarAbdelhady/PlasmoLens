"""Copy ~20 TRAINING-split cells into apps/web/public/demo/ for the demo gallery (R7, RULES §4).

The demo gallery lets visitors try the app without their own image. Cells come only from the
training split in ml/outputs/split.csv (never test), are copied byte-for-byte (no image
processing), and the folder is git-ignored: the dataset is never committed. CI fetches the
dataset and runs this script before building the web app (DECISIONS 2026-12-11).

Run: uv run python ml/scripts/build_demo.py
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "ml/data/raw/cell_images"
OUT = ROOT / "apps/web/public/demo"
PER_CLASS = 9
SEED = 42
# Two cells shown in the design work: one clear Parasitized, one borderline Uninfected.
PINNED = ["C115P76ThinF_IMG_20150930_162315_cell_256.png", "C182P143NThinF_IMG_20151201_172759_cell_38.png"]


def main() -> None:
    split = pd.read_csv(ROOT / "ml/outputs/split.csv")
    train = split[split["split"] == "train"]
    picked = [train[train["filename"].isin(PINNED)]]
    for cls in ("Parasitized", "Uninfected"):
        rest = train[(train["class_name"] == cls) & ~train["filename"].isin(PINNED)]
        picked.append(rest.drop_duplicates("patient_id").sample(PER_CLASS, random_state=SEED))
    demo = pd.concat(picked).sample(frac=1, random_state=SEED)
    assert set(demo["split"]) == {"train"}, "demo cells must come from the training split (R7)"

    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    items = []
    for row in demo.itertuples():
        shutil.copyfile(RAW / row.path, OUT / row.filename)
        items.append({"file": row.filename, "label": row.class_name, "patient_id": row.patient_id})
    (OUT / "manifest.json").write_text(json.dumps({"split": "train", "items": items}, indent=1))
    print(f"wrote {len(items)} training cells to {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
