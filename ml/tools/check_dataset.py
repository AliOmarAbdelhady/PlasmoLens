"""Verify the raw dataset: counts, non-image files, duplicates and patient groups.

Run: uv run python ml/tools/check_dataset.py [ml/data/raw/cell_images]
"""

from __future__ import annotations

import collections
import hashlib
import re
import sys
from pathlib import Path

CLASSES = ("Parasitized", "Uninfected")
# Patient/slide ID = filename prefix before "thin"/"ThinF" (e.g. C100P61, C13N, C51AP12, C167P128Re).
PATIENT_RE = re.compile(r"^(C\d+[A-Z]?(?:P\d+)?N?)(?:Re)?_?[Tt]hin")


def patient_id(filename: str) -> str:
    m = PATIENT_RE.match(filename)
    if not m:
        raise ValueError(f"cannot parse patient id from {filename!r}")
    return m.group(1)


def main(root: Path) -> int:
    hashes: dict[str, list[str]] = collections.defaultdict(list)
    groups: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    for cls in CLASSES:
        files = sorted((root / cls).iterdir())
        pngs = [f for f in files if f.suffix.lower() == ".png"]
        print(f"{cls}: {len(pngs)} png, non-image files ignored: {[f.name for f in files if f not in pngs]}")
        for f in pngs:
            hashes[hashlib.sha256(f.read_bytes()).hexdigest()].append(f"{cls}/{f.name}")
            groups[patient_id(f.name)][cls] += 1
    dups = [v for v in hashes.values() if len(v) > 1]
    print(f"unique images: {len(hashes)}, duplicate groups: {len(dups)}")
    both = sum(1 for c in groups.values() if len(c) == 2)
    healthy = sum(1 for c in groups.values() if set(c) == {"Uninfected"})
    print(f"patients: {len(groups)} (with parasitized cells: {both}, uninfected-only: {healthy})")
    return 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1] if len(sys.argv) > 1 else "ml/data/raw/cell_images")))
