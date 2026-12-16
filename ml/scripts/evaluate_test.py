"""The ONE evaluation on the locked test set (RULES.md R7).

Loads the frozen model (ml/outputs/models/model.joblib), checks its SHA-256 against the model
card, predicts the 5,555 test cells once, and writes the results. A lock file makes a second
run refuse: the test set is evaluated exactly once.

Run (only after the user approves): uv run python ml/scripts/evaluate_test.py
Outputs: ml/outputs/results/test_metrics.json, test_predictions.csv, TEST_EVALUATED.lock
"""

from __future__ import annotations

import hashlib
import json
import sys
from datetime import UTC, datetime
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import confusion_matrix

ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT / "ml/outputs/models"
RES = ROOT / "ml/outputs/results"
LOCK = RES / "TEST_EVALUATED.lock"
N_BOOT, SEED = 10_000, 42


def patient_bootstrap_ci(df: pd.DataFrame, n: int = N_BOOT) -> tuple[float, float]:
    """95% CI of accuracy resampling whole patients (cells of one patient are correlated)."""
    rng = np.random.default_rng(SEED)
    per = df.groupby("patient_id")["correct"].agg(["sum", "count"])
    s, c = per["sum"].to_numpy(), per["count"].to_numpy()
    accs = []
    for _ in range(n):
        i = rng.integers(0, len(per), len(per))
        accs.append(s[i].sum() / c[i].sum())
    lo, hi = np.percentile(accs, [2.5, 97.5])
    return float(lo), float(hi)


def main() -> int:
    if LOCK.exists():
        print(f"REFUSED: the test set was already evaluated ({LOCK.read_text().strip()}). "
              "RULES.md R7 allows exactly one evaluation.")
        return 1
    card = json.loads((MODELS / "model_card.json").read_text())
    blob = (MODELS / "model.joblib").read_bytes()
    if hashlib.sha256(blob).hexdigest() != card["sha256"]:
        print("REFUSED: model.joblib does not match model_card.json (not the frozen model).")
        return 1
    meta = json.loads((ROOT / "ml/outputs/features/features_meta.json").read_text())
    if meta["config_hash"] != card["features_config_hash"]:
        print("REFUSED: features.csv was rebuilt with a different config than the frozen model.")
        return 1
    bundle = joblib.load(MODELS / "model.joblib")
    model, cols, thr = bundle["model"], bundle["features"], bundle["threshold"]

    df = pd.read_csv(ROOT / "ml/outputs/features/features.csv")
    test = df[df["split"] == "test"].reset_index(drop=True)
    assert len(test) == 5555 and (test["cv_fold"] == -1).all()

    # Write the lock BEFORE predicting: even a crash afterwards counts as the one evaluation.
    RES.mkdir(parents=True, exist_ok=True)
    LOCK.write_text(f"{datetime.now(UTC).isoformat()} model_sha256={card['sha256']}\n")

    X, y = test[cols].to_numpy(), test["label"].to_numpy()
    proba = model.predict_proba(X)[:, 1] if hasattr(model, "predict_proba") else None
    pred = (proba >= thr).astype(int) if proba is not None else model.predict(X)
    test["pred"], test["proba_parasitized"] = pred, proba
    test["correct"] = (pred == y).astype(int)

    acc = float(test["correct"].mean())
    lo, hi = patient_bootstrap_ci(test)
    tn, fp, fn, tp = confusion_matrix(y, pred, labels=[0, 1]).ravel()
    metrics = {
        "model": card["model"], "model_sha256": card["sha256"], "threshold": thr,
        "n_test": len(test), "n_test_patients": int(test["patient_id"].nunique()),
        "accuracy": acc, "accuracy_95ci_patient_bootstrap": [lo, hi],
        "sensitivity": tp / (tp + fn), "specificity": tn / (tn + fp),
        "precision": tp / (tp + fp) if tp + fp else 0.0,
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "n_misclassified": int((1 - test["correct"]).sum()),
        "cv_accuracy_train": card["cv_accuracy_mean"],
        "evaluated_at": LOCK.read_text().split()[0],
    }
    (RES / "test_metrics.json").write_text(json.dumps(metrics, indent=2))
    test[["filename", "path", "patient_id", "label", "pred", "proba_parasitized", "correct"]].to_csv(
        RES / "test_predictions.csv", index=False)
    print(json.dumps(metrics, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
