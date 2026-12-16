import numpy as np
import pytest

from plasmolens import model as M


def _data(n_patients=30, cells=12, seed=0):
    rng = np.random.default_rng(seed)
    groups = np.repeat(np.arange(n_patients), cells)
    y = (rng.random(len(groups)) < 0.5).astype(int)
    X = rng.normal(size=(len(groups), 6)) + y[:, None] * 1.5
    return X, y, groups


def test_grouped_folds_never_split_a_patient():
    _X, y, g = _data()
    fold = M.grouped_folds(y, g, seed=1)
    assert (fold >= 0).all()
    for p in np.unique(g):
        assert len(np.unique(fold[g == p])) == 1


def test_repeats_differ():
    _X, y, g = _data()
    assert not np.array_equal(M.grouped_folds(y, g, 0), M.grouped_folds(y, g, 1))


def test_stacking_inner_cv_is_patient_grouped():
    _X, _y, g = _data()
    st = M.make_stacking(g, {"C": 1.0, "gamma": "scale"}, {"n_estimators": 20}, 5)
    for tr, va in st.cv:
        assert not set(g[tr]) & set(g[va])


def test_evaluate_and_ttest():
    X, y, g = _data()
    folds = [M.grouped_folds(y, g, s) for s in (1, 2)]
    a = M.evaluate("lr", lambda grp: M.logistic(), X, y, g, folds)
    b = M.evaluate("nb", lambda grp: M.naive_bayes(), X, y, g, folds)
    assert len(a.scores) == 10 and a.mean > 0.8 and a.oof_proba is not None
    _t, p = M.corrected_ttest(a.scores, b.scores, 288, 72)
    assert 0.0 <= p <= 1.0
    assert M.corrected_ttest(a.scores, a.scores, 288, 72) == (0.0, 1.0)


def test_corrected_ttest_is_more_conservative_than_naive():
    from scipy import stats

    rng = np.random.default_rng(0)
    a, b = 0.95 + rng.normal(0, 0.005, 10), 0.945 + rng.normal(0, 0.005, 10)
    _, p_corr = M.corrected_ttest(a, b, 17600, 4400)
    assert p_corr >= stats.ttest_rel(a, b).pvalue


@pytest.mark.parametrize("shift", [0.0, 0.2])
def test_best_threshold_recovers_shift(shift):
    rng = np.random.default_rng(0)
    y = rng.integers(0, 2, 2000)
    proba = np.clip(0.5 + shift + (y - 0.5) * 0.6 + rng.normal(0, 0.1, 2000), 0, 1)
    thr, acc = M.best_threshold(y, proba)
    assert abs(thr - (0.5 + shift)) < 0.1 and acc > 0.9


def test_voting_calibration_is_patient_grouped():
    _X, _y, g = _data()
    v = M.make_voting(g, {"C": 1.0, "gamma": "scale"}, {"n_estimators": 20})
    for tr, va in v.estimators[0][1].cv:
        assert not set(g[tr]) & set(g[va])
