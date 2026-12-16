"""Phase 3: tune, compare and freeze the classifier — TRAINING rows only (RULES.md R7).

Stage A (tuning):    hyper-parameters searched on patient-grouped 5-fold CV, repeat seed 0.
Stage B (selection): every tuned candidate re-scored on two *different* patient-grouped
                     partitions (seeds 1, 2 → 10 folds) to avoid selection optimism
                     (Cawley & Talbot 2010). The top-scoring candidate is compared with
                     FINAL_MODEL using the Nadeau–Bengio corrected resampled t-test.
Final model:         FINAL_MODEL (user decision 2026-12-11, docs/DECISIONS.md): Random Forest.
                     It tied the top CV score (stacking, +0.0001, p=0.89), so the simpler,
                     faster, more explainable model is frozen (parsimony). The script refuses to
                     freeze it if the top candidate is significantly better (p < 0.05).
Threshold:           chosen on the final model's out-of-fold probabilities (seed 1), never on test.
Freeze:              final model refitted on all training rows → ml/outputs/models/model.joblib
                     + model_card.json. The test set is NOT read here.

Run: uv run python ml/scripts/train_models.py
"""

from __future__ import annotations

import hashlib
import json
import platform
import sys
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.model_selection import GridSearchCV, RandomizedSearchCV

from plasmolens import model as M

ROOT = Path(__file__).resolve().parents[2]
FEAT = ROOT / "ml/outputs/features"
OUT_MODELS = ROOT / "ml/outputs/models"
OUT_RES = ROOT / "ml/outputs/results"
FINAL_MODEL = "Random Forest"  # user decision 2026-12-11
META_COLS = ["filename", "path", "patient_id", "split", "cv_fold", "label"]


def load_train() -> tuple[pd.DataFrame, np.ndarray, np.ndarray, np.ndarray, list[str]]:
    df = pd.read_csv(FEAT / "features.csv")
    train = df[df["split"] == "train"].reset_index(drop=True)
    assert (train["split"] == "train").all() and len(train) == 22003
    cols = [c for c in df.columns if c not in META_COLS]
    return train, train[cols].to_numpy(), train["label"].to_numpy(), train["patient_id"].to_numpy(), cols


def tune(X: np.ndarray, y: np.ndarray, fold0: np.ndarray) -> dict[str, dict]:
    cv = M.splits_from_folds(fold0)
    searches = {
        "svm": GridSearchCV(M.svm(), {"svc__C": [0.3, 1, 3, 10, 30],
                                      "svc__gamma": ["scale", 0.003, 0.01, 0.03]}, cv=cv, n_jobs=-1),
        "rf": RandomizedSearchCV(
            M.random_forest(n_jobs=1),
            {"n_estimators": [300, 500, 800], "max_features": ["sqrt", "log2", 0.2, 0.35],
             "min_samples_leaf": [1, 2, 4], "max_depth": [None, 20, 30],
             "class_weight": [None, "balanced_subsample"]},
            n_iter=24, cv=cv, n_jobs=-1, random_state=M.SEED),
        "knn": GridSearchCV(M.knn(), {"kneighborsclassifier__n_neighbors": [5, 11, 21, 41]}, cv=cv, n_jobs=-1),
        "lr": GridSearchCV(M.logistic(), {"logisticregression__C": [0.01, 0.1, 1, 10]}, cv=cv, n_jobs=-1),
        "dt": GridSearchCV(M.decision_tree(), {"max_depth": [4, 6, 8, 12, None],
                                               "min_samples_leaf": [1, 5, 20]}, cv=cv, n_jobs=-1),
    }
    best: dict[str, dict] = {}
    for name, s in searches.items():
        t0 = time.perf_counter()
        s.fit(X, y)
        best[name] = {k.split("__")[-1]: (v.item() if hasattr(v, "item") else v)
                      for k, v in s.best_params_.items()}
        print(f"  tuned {name}: {best[name]}  cv0={s.best_score_:.4f}  ({time.perf_counter() - t0:.0f}s)")
        pd.DataFrame(s.cv_results_).to_csv(OUT_RES / f"tuning_{name}.csv", index=False)
    return best


def main() -> None:
    OUT_RES.mkdir(parents=True, exist_ok=True)
    OUT_MODELS.mkdir(parents=True, exist_ok=True)
    _train, X, y, groups, cols = load_train()
    folds = [M.grouped_folds(y, groups, seed) for seed in (0, 1, 2)]

    tuned_path = OUT_RES / "tuned_params.json"
    if "--reuse-tuning" in sys.argv and tuned_path.exists():
        p = json.loads(tuned_path.read_text())
        print(f"Stage A — reusing {tuned_path.relative_to(ROOT)}: {p}")
    else:
        print("Stage A — tuning on repeat seed 0")
        p = tune(X, y, folds[0])
        tuned_path.write_text(json.dumps(p, indent=2, default=str))
    svm_p = {"C": p["svm"]["C"], "gamma": p["svm"]["gamma"]}
    rf_p = {k: v for k, v in p["rf"].items()}

    candidates: dict[str, M.Factory] = {
        "Naive Bayes": lambda g: M.naive_bayes(),
        "Decision Tree": lambda g: M.decision_tree(**p["dt"]),
        "Logistic Regression": lambda g: M.logistic(**p["lr"]),
        "kNN": lambda g: M.knn(p["knn"]["n_neighbors"]),
        "SVM (RBF)": lambda g: M.svm(**svm_p),
        "Random Forest": lambda g: M.random_forest(**rf_p),
        "Soft voting (SVM+RF)": lambda g: M.make_voting(g, svm_p, rf_p),
        "Stacking (SVM+RF+kNN → LR)": lambda g: M.make_stacking(g, svm_p, rf_p, p["knn"]["n_neighbors"]),
    }

    print("Stage B — comparing on repeats seed 1 and 2 (10 patient-grouped folds)")
    results: dict[str, M.CVResult] = {}
    for name, f in candidates.items():
        t0 = time.perf_counter()
        results[name] = M.evaluate(name, f, X, y, groups, folds[1:])
        r = results[name]
        print(f"  {name:28s} {r.mean:.4f} ± {r.std:.4f}  ({time.perf_counter() - t0:.0f}s)")

    table = pd.DataFrame([{"model": n, "cv_accuracy": r.mean, "cv_std": r.std,
                           **{f"fold_{i}": s for i, s in enumerate(r.scores)}}
                          for n, r in results.items()]).sort_values("cv_accuracy", ascending=False)
    table.to_csv(OUT_RES / "model_comparison.csv", index=False)

    ranked = table["model"].tolist()
    top, win = results[ranked[0]], results[FINAL_MODEL]
    second = results[ranked[1]] if top.name == FINAL_MODEL else top
    n_va = len(y) // M.N_FOLDS
    t, pval = M.corrected_ttest(second.scores, win.scores, len(y) - n_va, n_va)
    print(f"\nfinal: {win.name} {win.mean:.4f}; best other: {second.name} {second.mean:.4f} "
          f"(Δ={second.mean - win.mean:+.4f}, corrected t={t:.2f}, p={pval:.3f})")
    if second.mean > win.mean and pval < 0.05:
        raise SystemExit(f"{second.name} is significantly better than {FINAL_MODEL}; ask the user.")

    threshold, oof_acc = 0.5, None
    if win.oof_proba is not None:
        threshold, oof_acc = M.best_threshold(y, win.oof_proba)
        acc05 = float(((win.oof_proba >= 0.5).astype(int) == y).mean())
        print(f"threshold from OOF (seed 1): {threshold:.3f} → {oof_acc:.4f} (0.5 → {acc05:.4f})")
        if oof_acc - acc05 < 0.001:  # not worth moving the threshold for noise-level gains
            threshold, oof_acc = 0.5, acc05

    final = candidates[win.name](groups).fit(X, y)
    path = OUT_MODELS / "model.joblib"
    joblib.dump({"model": final, "features": cols, "threshold": threshold}, path, compress=3)
    sha = hashlib.sha256(path.read_bytes()).hexdigest()
    feat_meta = json.loads((FEAT / "features_meta.json").read_text())
    card = {
        "model": win.name, "threshold": threshold, "sha256": sha,
        "size_mb": round(path.stat().st_size / 1e6, 2),
        "cv_accuracy_mean": win.mean, "cv_accuracy_std": win.std, "cv_scheme":
            "patient-grouped StratifiedGroupKFold, 5 folds × repeats seed 1,2 (tuned on seed 0)",
        "selection": "user decision 2026-12-11: simplest model tied with the top CV score",
        "best_other": {"model": second.name, "cv_accuracy_mean": second.mean,
                       "corrected_t": t, "p_value": pval},
        "params": {"svm": svm_p, "rf": rf_p, "knn": p["knn"], "lr": p["lr"], "dt": p["dt"]},
        "n_train": len(y), "n_train_patients": len(set(groups)), "features": cols,
        "features_config_hash": feat_meta["config_hash"],
        "versions": {"python": platform.python_version(), "sklearn": sklearn.__version__},
        "test_set_used": False,
    }
    (OUT_MODELS / "model_card.json").write_text(json.dumps(card, indent=2, default=str))
    print(f"frozen → {path.relative_to(ROOT)} ({card['size_mb']} MB, sha256 {sha[:12]}…)")


if __name__ == "__main__":
    main()
