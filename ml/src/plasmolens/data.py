"""Dataset indexing and the patient-grouped train/test split.

RULES.md R7: the test set is split off first, saved, and never used for training, CV,
tuning, calibration or selection. No patient appears in both train and test.

Method (AGENTS.md §2 sources):
- scikit-learn ``StratifiedGroupKFold`` keeps groups out of overlapping folds while
  preserving class proportions:
  https://scikit-learn.org/1.10/modules/generated/sklearn.model_selection.StratifiedGroupKFold.html
- Patient-level splitting prevents leakage on this dataset (Rajaraman et al., PeerJ 2019):
  https://peerj.com/articles/6977
"""

from __future__ import annotations

import hashlib
import re
from pathlib import Path

import pandas as pd
from sklearn.model_selection import StratifiedGroupKFold

CLASSES: tuple[str, str] = ("Uninfected", "Parasitized")  # label 0, label 1
SEED = 42
N_OUTER = 5  # 1 of 5 folds -> ~20% test
N_CV = 5  # 5-fold patient-grouped CV inside train

# Patient/slide ID = filename prefix before "thin"/"Thin", e.g. C100P61, C13N, C51AP12.
# A trailing "Re" (re-imaged slide, e.g. C167P128ReThinF) belongs to the same patient C167P128.
_PATIENT_RE = re.compile(r"^(C\d+[A-Z]?(?:P\d+)?N?)(?:Re)?_?[Tt]hin")


def patient_id(filename: str) -> str:
    """Return the patient/slide ID encoded in a dataset filename."""
    m = _PATIENT_RE.match(filename)
    if not m:
        raise ValueError(f"cannot parse patient id from {filename!r}")
    return m.group(1)


def build_index(raw_dir: Path, with_hash: bool = True) -> pd.DataFrame:
    """One row per PNG: relative path, filename, label (0/1), class name, patient id, sha256.

    Labels come from the folder name only (RULES.md §4). Non-PNG files (Thumbs.db) are skipped.
    """
    rows = []
    for label, cls in enumerate(CLASSES):
        for f in sorted((raw_dir / cls).glob("*.png")):
            rows.append(
                {
                    "path": f"{cls}/{f.name}",
                    "filename": f.name,
                    "label": label,
                    "class_name": cls,
                    "patient_id": patient_id(f.name),
                    "sha256": hashlib.sha256(f.read_bytes()).hexdigest() if with_hash else "",
                }
            )
    df = pd.DataFrame(rows)
    if df.empty:
        raise FileNotFoundError(f"no PNG images found under {raw_dir}")
    if with_hash and df["sha256"].duplicated().any():
        raise ValueError("duplicate images found; deduplicate before splitting")
    return df


def make_split(index: pd.DataFrame, seed: int = SEED) -> pd.DataFrame:
    """Add ``split`` (train/test) and ``cv_fold`` (0..N_CV-1 for train, -1 for test).

    Outer: StratifiedGroupKFold(N_OUTER) by patient; fold 0 becomes the test set.
    Inner: StratifiedGroupKFold(N_CV) by patient on the training rows only.
    """
    df = index.sort_values("path").reset_index(drop=True).copy()
    outer = StratifiedGroupKFold(n_splits=N_OUTER, shuffle=True, random_state=seed)
    _, test_idx = next(outer.split(df, df["label"], groups=df["patient_id"]))
    df["split"] = "train"
    df.loc[test_idx, "split"] = "test"

    df["cv_fold"] = -1
    train = df[df["split"] == "train"]
    inner = StratifiedGroupKFold(n_splits=N_CV, shuffle=True, random_state=seed)
    for fold, (_, val_idx) in enumerate(inner.split(train, train["label"], train["patient_id"])):
        df.loc[train.index[val_idx], "cv_fold"] = fold
    validate_split(df)
    return df


def validate_split(df: pd.DataFrame) -> None:
    """Raise if any patient leaks across train/test or across CV folds."""
    train_p = set(df.loc[df["split"] == "train", "patient_id"])
    test_p = set(df.loc[df["split"] == "test", "patient_id"])
    if train_p & test_p:
        raise AssertionError(f"patients in both train and test: {sorted(train_p & test_p)[:5]}")
    train = df[df["split"] == "train"]
    if (train["cv_fold"] < 0).any():
        raise AssertionError("training rows without a CV fold")
    if (df.loc[df["split"] == "test", "cv_fold"] != -1).any():
        raise AssertionError("test rows must not belong to a CV fold")
    folds_per_patient = train.groupby("patient_id")["cv_fold"].nunique()
    if (folds_per_patient > 1).any():
        raise AssertionError("a patient appears in more than one CV fold")


def load_split(path: Path) -> pd.DataFrame:
    """Load the locked split CSV and re-validate it (no patient leakage)."""
    df = pd.read_csv(path)
    validate_split(df)
    return df


def train_rows(split: pd.DataFrame) -> pd.DataFrame:
    """Training rows only. Use this everywhere before final evaluation (R7)."""
    validate_split(split)
    train = split[split["split"] == "train"].copy()
    assert (train["split"] == "train").all() and (train["cv_fold"] >= 0).all()
    return train
