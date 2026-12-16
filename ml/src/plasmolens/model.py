"""Model candidates and patient-grouped evaluation (RULES.md R5–R7).

Only scikit-learn classifiers from the R5 list are used: kNN, SVM, Decision Tree, Random Forest,
Logistic Regression, Naive Bayes — plus Voting/Stacking built from them (R6). Inputs are our
hand-crafted features only (R4). All evaluation here runs on TRAINING rows; the test set is read
only by ``ml/scripts/evaluate_test.py`` (R7).

Leakage notes:
- Scaling lives inside each Pipeline, so it is fitted on the training fold only.
- scikit-learn 1.10 does not route ``groups`` to StackingClassifier's internal CV, so stacking
  is built per fit with explicit patient-grouped splits of *its own* training data
  (``make_stacking``); its meta-learner never sees out-of-fold predictions that mix a patient.

Sources: see docs/research/phase3-ml.md (scikit-learn docs for each estimator and for
StratifiedGroupKFold; Nadeau & Bengio 2003 for the corrected resampled t-test).
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

import numpy as np
from scipy import stats
from sklearn.base import BaseEstimator
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import RandomForestClassifier, StackingClassifier, VotingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold, StratifiedGroupKFold
from sklearn.naive_bayes import GaussianNB
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier

SEED = 42
N_FOLDS = 5
# Factory: (groups of the rows it will be fitted on) -> unfitted estimator.
Factory = Callable[[np.ndarray], BaseEstimator]


def grouped_folds(y: np.ndarray, groups: np.ndarray, seed: int, n: int = N_FOLDS) -> np.ndarray:
    """Fold id (0..n-1) per row from a patient-grouped, stratified split."""
    fold = np.full(len(y), -1)
    cv = StratifiedGroupKFold(n_splits=n, shuffle=True, random_state=seed)
    for k, (_, va) in enumerate(cv.split(np.zeros(len(y)), y, groups)):
        fold[va] = k
    return fold


def splits_from_folds(fold: np.ndarray) -> list[tuple[np.ndarray, np.ndarray]]:
    return [(np.flatnonzero(fold != k), np.flatnonzero(fold == k)) for k in np.unique(fold)]


# ---------------------------------------------------------------- base estimators (R5)

def svm(C: float = 3.0, gamma: float | str = "scale") -> Pipeline:
    return make_pipeline(StandardScaler(), SVC(C=C, gamma=gamma, cache_size=2000,
                                               random_state=SEED))


def random_forest(**params) -> RandomForestClassifier:
    defaults = {"n_estimators": 500, "n_jobs": -1, "random_state": SEED}
    return RandomForestClassifier(**(defaults | params))


def logistic(C: float = 1.0) -> Pipeline:
    return make_pipeline(StandardScaler(), LogisticRegression(C=C, max_iter=5000))


def knn(k: int = 15) -> Pipeline:
    return make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=k, weights="distance"))


def decision_tree(max_depth: int | None = 8, min_samples_leaf: int = 5) -> DecisionTreeClassifier:
    return DecisionTreeClassifier(max_depth=max_depth, min_samples_leaf=min_samples_leaf,
                                  random_state=SEED)


def naive_bayes() -> Pipeline:
    return make_pipeline(StandardScaler(), GaussianNB())


# ---------------------------------------------------------------- ensembles (R6)

def grouped_inner_splits(groups: np.ndarray) -> list[tuple[np.ndarray, np.ndarray]]:
    """Patient-grouped 5-fold splits of the rows an ensemble is about to be fitted on."""
    return list(GroupKFold(n_splits=N_FOLDS).split(np.zeros(len(groups)), groups=groups))


def calibrated_svm(groups: np.ndarray, svm_params: dict) -> CalibratedClassifierCV:
    """SVM with Platt (sigmoid) probabilities calibrated on patient-grouped folds.

    Replaces ``SVC(probability=True)``, which is deprecated in scikit-learn 1.10 and calibrates
    on an internal split that ignores patients.
    """
    return CalibratedClassifierCV(svm(**svm_params), method="sigmoid",
                                  cv=grouped_inner_splits(groups), ensemble=True)


def make_voting(groups: np.ndarray, svm_params: dict, rf_params: dict) -> VotingClassifier:
    """Soft voting: average of patient-grouped calibrated SVM probabilities and RF probabilities."""
    return VotingClassifier(
        [("svm", calibrated_svm(groups, svm_params)), ("rf", random_forest(**rf_params))],
        voting="soft",
    )


def make_stacking(groups: np.ndarray, svm_params: dict, rf_params: dict, knn_k: int) -> StackingClassifier:
    """Stacking whose internal CV is patient-grouped on the rows it will be fitted on."""
    inner = grouped_inner_splits(groups)
    return StackingClassifier(
        [("svm", svm(**svm_params)), ("rf", random_forest(**rf_params)), ("knn", knn(knn_k))],
        final_estimator=LogisticRegression(max_iter=5000),
        cv=inner, stack_method="auto", n_jobs=1,
    )


# ---------------------------------------------------------------- evaluation

@dataclass
class CVResult:
    name: str
    scores: np.ndarray  # accuracy per (repeat, fold)
    oof_proba: np.ndarray | None  # out-of-fold P(parasitized) for the first repeat

    @property
    def mean(self) -> float:
        return float(self.scores.mean())

    @property
    def std(self) -> float:
        return float(self.scores.std(ddof=1))


def _proba(model: BaseEstimator, X: np.ndarray) -> np.ndarray | None:
    if hasattr(model, "predict_proba"):
        try:
            return model.predict_proba(X)[:, 1]
        except AttributeError:
            return None
    return None


def evaluate(name: str, factory: Factory, X: np.ndarray, y: np.ndarray, groups: np.ndarray,
             fold_sets: list[np.ndarray]) -> CVResult:
    """Accuracy on every fold of every repeat; OOF probabilities from the first repeat."""
    scores = []
    oof = np.full(len(y), np.nan)
    for r, fold in enumerate(fold_sets):
        for tr, va in splits_from_folds(fold):
            m = factory(groups[tr]).fit(X[tr], y[tr])
            scores.append(float((m.predict(X[va]) == y[va]).mean()))
            if r == 0:
                p = _proba(m, X[va])
                if p is not None:
                    oof[va] = p
    return CVResult(name, np.asarray(scores), None if np.isnan(oof).all() else oof)


def corrected_ttest(a: np.ndarray, b: np.ndarray, n_train: int, n_test: int) -> tuple[float, float]:
    """Nadeau & Bengio (2003) corrected resampled t-test on paired CV scores.

    var_corrected = (1/k + n_test/n_train) * var(d), with k = number of paired scores.
    Returns (t, two-sided p).
    """
    d = np.asarray(a) - np.asarray(b)
    k = len(d)
    var = np.var(d, ddof=1)
    if var == 0:  # identical differences on every fold
        return (0.0, 1.0) if d.mean() == 0 else (float(np.sign(d.mean()) * np.inf), 0.0)
    t = d.mean() / np.sqrt((1 / k + n_test / n_train) * var)
    return float(t), float(2 * stats.t.sf(abs(t), df=k - 1))


def best_threshold(y: np.ndarray, proba: np.ndarray) -> tuple[float, float]:
    """Decision threshold on OOF probabilities that maximises accuracy (train data only)."""
    grid = np.linspace(0.2, 0.8, 121)
    accs = np.array([((proba >= t).astype(int) == y).mean() for t in grid])
    i = int(np.argmax(accs))
    return float(grid[i]), float(accs[i])
