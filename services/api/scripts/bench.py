"""Latency benchmark for POST /api/v1/analyses against a running server (dev tool).

Uses real TRAINING cells from the local dataset (never test cells, RULES R7) or the synthetic
cell when the dataset is absent. Sequential requests, one client, warm-up excluded; reports
p50 / p95 / p99 in milliseconds for each variant and writes JSON next to this script.

  uv run python services/api/scripts/bench.py --url http://127.0.0.1:8765 --n 200 --label docker
"""

from __future__ import annotations

import argparse
import json
import statistics
import time
from pathlib import Path

import cv2
import httpx
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[3]
RAW = ROOT / "ml/data/raw/cell_images"
FEATURES = ROOT / "ml/outputs/features/features.csv"


def _cells(n: int) -> list[bytes]:
    if RAW.exists() and FEATURES.exists():
        df = pd.read_csv(FEATURES, usecols=["path", "split", "label"])
        train = df[df["split"] == "train"]  # R7: never benchmark on test cells
        rows = train.sample(n, random_state=0, replace=len(train) < n)
        return [(RAW / p).read_bytes() for p in rows["path"]]
    img = np.zeros((120, 120, 3), np.uint8)
    cv2.circle(img, (60, 60), 45, (170, 140, 210), -1)
    cv2.circle(img, (70, 50), 6, (140, 40, 110), -1)
    return [cv2.imencode(".png", img)[1].tobytes()] * n


def _pct(xs: list[float], q: float) -> float:
    return float(np.percentile(xs, q))


def run(url: str, n: int, warmup: int = 10) -> dict[str, dict[str, float]]:
    cells = _cells(n + warmup)
    out = {}
    with httpx.Client(base_url=url, timeout=60) as c:
        for variant, params in (("with_images", {}), ("no_images", {"include_images": "false"})):
            times = []
            for i, data in enumerate(cells):
                t = time.perf_counter()
                r = c.post("/api/v1/analyses", params=params,
                           files={"file": ("cell.png", data, "image/png")})
                dt = (time.perf_counter() - t) * 1000
                r.raise_for_status()
                if i >= warmup:
                    times.append(dt)
            out[variant] = {"n": len(times), "p50_ms": _pct(times, 50), "p95_ms": _pct(times, 95),
                            "p99_ms": _pct(times, 99), "mean_ms": statistics.fmean(times)}
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8000")
    ap.add_argument("--n", type=int, default=200)
    ap.add_argument("--label", default="local")
    a = ap.parse_args()
    res = {"label": a.label, "url": a.url, "results": run(a.url, a.n)}
    path = Path(__file__).with_name(f"bench_{a.label}.json")
    path.write_text(json.dumps(res, indent=2) + "\n")
    for k, v in res["results"].items():
        print(f"{a.label:>12} {k:<12} p50 {v['p50_ms']:6.1f}  p95 {v['p95_ms']:6.1f}  "
              f"p99 {v['p99_ms']:6.1f} ms  (n={v['n']})")


if __name__ == "__main__":
    main()
