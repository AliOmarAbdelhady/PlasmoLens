"""500-image pilot (ROADMAP Phase 1): does the pipeline work, how long does it take?

Training rows only (RULES.md R7). The accuracy printed here is a smoke test on 500 images,
NOT a result: it says nothing about final performance.

Run: uv run python ml/scripts/pilot.py
Outputs: ml/outputs/figures/pilot/*.png, ml/outputs/pilot_features.csv, printed timings.
"""

from __future__ import annotations

import io
import resource
import sys
import time
from pathlib import Path

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import GroupKFold, cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

from plasmolens import features, pipeline, viz
from plasmolens.data import load_split, train_rows

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "ml/data/raw/cell_images"
FIG = ROOT / "ml/outputs/figures/pilot"
N, SEED = 500, 42


def strip(res: pipeline.PipelineResult, title: str, path: Path) -> None:
    """The 8 required intermediate images (RULES.md §5) side by side."""
    fig, axes = plt.subplots(1, 8, figsize=(2.2 * 8, 2.6))
    viz.draw_steps(axes, res)
    fig.suptitle(title, fontsize=9)
    fig.tight_layout()
    fig.savefig(path, dpi=110)
    plt.close(fig)


def main() -> int:
    split = load_split(ROOT / "ml/outputs/split.csv")
    train = train_rows(split)
    sample = pd.concat(
        [train[train["label"] == k].sample(N // 2, random_state=SEED) for k in (0, 1)],
        ignore_index=True,
    )
    assert (sample["split"] == "train").all()
    FIG.mkdir(parents=True, exist_ok=True)

    rows, times, shapes = [], [], []
    shown = {0: 0, 1: 0}
    for _, r in sample.iterrows():
        img = pipeline.read_image(str(RAW / r["path"]))
        shapes.append(img.shape[:2])
        t0 = time.perf_counter()
        res = pipeline.run(img)
        feats = features.extract(res)
        times.append(time.perf_counter() - t0)
        rows.append({"path": r["path"], "patient_id": r["patient_id"], "label": r["label"], **feats})
        if shown[r["label"]] < 6:
            shown[r["label"]] += 1
            name = f"{r['class_name']}_{shown[r['label']]}"
            strip(res, f"{r['class_name']} — {r['path'].split('/')[-1]}", FIG / f"{name}.png")

    df = pd.DataFrame(rows)
    df.to_csv(ROOT / "ml/outputs/pilot_features.csv", index=False)
    t = np.array(times) * 1000
    hw: np.ndarray = np.array(shapes)
    print(f"images: {len(df)} (train only), image size h×w median {np.median(hw, 0)}, "
          f"min {hw.min(0)}, max {hw.max(0)}")
    print(f"pipeline+features per image: mean {t.mean():.1f} ms, p95 {np.percentile(t, 95):.1f} ms")
    print(f"→ estimated single-core time for 27,558 images: {t.mean() * 27558 / 60000:.1f} min")
    print(f"features per image: {df.shape[1] - 3}")
    print("\nseparation check (median per class):")
    print(df.groupby("label")[["n_spots", "spot_area_ratio", "largest_spot_area", "darkest_value"]]
          .median().rename(index={0: "Uninfected", 1: "Parasitized"}).round(4).to_string())
    print("share of cells with ≥1 spot:",
          df.groupby("label")["n_spots"].apply(lambda s: (s > 0).mean()).round(3).to_dict())

    X = df.drop(columns=["path", "patient_id", "label"]).to_numpy()
    y, groups = df["label"].to_numpy(), df["patient_id"].to_numpy()
    cv = GroupKFold(n_splits=5)
    models = {
        "SVM (RBF)": make_pipeline(StandardScaler(), SVC()),
        "Random Forest": RandomForestClassifier(n_estimators=300, random_state=SEED, n_jobs=-1),
    }
    print("\nsmoke-test grouped 5-fold CV on 500 train images (NOT a result):")
    for name, m in models.items():
        t0 = time.perf_counter()
        s = cross_val_score(m, X, y, cv=cv, groups=groups, n_jobs=1)
        print(f"  {name}: {s.mean():.3f} ± {s.std():.3f}  ({time.perf_counter() - t0:.1f}s)")

    rf = models["Random Forest"].fit(X, y)
    buf = io.BytesIO()
    joblib.dump(rf, buf, compress=3)
    rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6  # bytes on macOS
    print(f"\nRF (300 trees, 500 samples) file size: {buf.tell() / 1e6:.2f} MB; peak RSS {rss:.0f} MB")
    print(f"figures: {FIG.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
