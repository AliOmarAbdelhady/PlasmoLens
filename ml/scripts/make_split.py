"""Create and lock the patient-grouped split -> ml/outputs/split.csv (RULES.md R7).

Run once: uv run python ml/scripts/make_split.py
Refuses to overwrite an existing split unless --force is given.
"""

from __future__ import annotations

import sys
from pathlib import Path

from plasmolens.data import build_index, make_split

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "ml/data/raw/cell_images"
OUT = ROOT / "ml/outputs/split.csv"


def main() -> int:
    if OUT.exists() and "--force" not in sys.argv:
        print(f"{OUT} already exists — the test set is locked. Use --force only with user approval.")
        return 1
    split = make_split(build_index(RAW))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    split.to_csv(OUT, index=False)
    for name, part in split.groupby("split"):
        print(
            f"{name}: {len(part)} images, {part['patient_id'].nunique()} patients, "
            f"parasitized share {part['label'].mean():.3f}"
        )
    tr = split[split["split"] == "train"]
    print(tr.groupby("cv_fold").agg(images=("path", "size"), patients=("patient_id", "nunique"),
                                    parasitized=("label", "mean")).round(3).to_string())
    print(f"saved {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
