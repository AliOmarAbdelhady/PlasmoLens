"""Write the report's feature table (meaning + why it helps) → ml/report/feature_table.md."""

from __future__ import annotations

import json
from pathlib import Path

from plasmolens.features import describe

ROOT = Path(__file__).resolve().parents[2]


def main() -> None:
    cols = json.loads((ROOT / "ml/outputs/features/features_meta.json").read_text())["feature_columns"]
    lines = ["# Feature table", "", f"{len(cols)} hand-crafted features (RULES.md §6). Never raw pixels.",
             "", "| Feature | Meaning | Why it helps |", "|---|---|---|"]
    for c in cols:
        meaning, why = describe(c)
        lines.append(f"| `{c}` | {meaning} | {why} |")
    out = ROOT / "ml/report/feature_table.md"
    out.write_text("\n".join(lines) + "\n")
    print(f"wrote {out.relative_to(ROOT)} ({len(cols)} rows)")


if __name__ == "__main__":
    main()
