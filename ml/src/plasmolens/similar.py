"""Most similar TRAINING cells by Random Forest proximity, with small thumbnails.

Proximity of two cells = share of the forest's trees in which both land in the same leaf
(Breiman & Cutler, https://www.stat.berkeley.edu/~breiman/RandomForests/cc_home.htm; Rhodes,
Cutler & Moon 2022, arXiv:2201.12682). Leaf indices come from the frozen model's
``RandomForestClassifier.apply`` (scikit-learn), so the cells shown are the ones *the model*
treats as alike, not just a generic distance.

Caveat: training cells were in-bag for most trees, so proximities to them are optimistic and
lean towards their own label (Rhodes et al. 2022); we show them as examples, not as a vote.

The index holds a pool of TRAINING cells only (RULES.md R7). It contains thumbnails made from
the dataset, so the file is git-ignored and never committed (RULES.md §4); it is rebuilt with
``ml/scripts/build_similar.py``. Stored without pickle (plain NumPy arrays in ``.npz``).
"""

from __future__ import annotations

import base64
import hashlib
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

SHOW_FEATURES = ("n_spots", "spot_area_ratio")


def fingerprint(x: np.ndarray) -> int:
    """64-bit fingerprint of a feature vector: equal only for bit-identical features, i.e.
    the same image (the pipeline is deterministic — parity tests show Δ = 0.0)."""
    digest = hashlib.sha256(np.ascontiguousarray(x, dtype=np.float64).tobytes()).digest()
    return int.from_bytes(digest[:8], "little")


@dataclass
class SimilarIndex:
    leaves: np.ndarray  # (n, n_trees) leaf id of each pool cell in each tree
    labels: np.ndarray  # (n,) 0 = Uninfected, 1 = Parasitized
    filenames: np.ndarray  # (n,) str
    patients: np.ndarray  # (n,) str
    shown: np.ndarray  # (n, len(SHOW_FEATURES)) float
    thumbs: np.ndarray  # concatenated JPEG bytes (uint8)
    offsets: np.ndarray  # (n + 1,) byte offsets into thumbs
    model_sha256: str
    hashes: np.ndarray  # (n,) uint64 fingerprint of each cell's 88 features (same-image check)

    @classmethod
    def build(cls, model: Any, X: np.ndarray, labels: np.ndarray, filenames: list[str],
              patients: list[str], shown: np.ndarray, thumbs: list[bytes],
              model_sha256: str) -> SimilarIndex:
        leaves = model.apply(X)
        dtype = np.int16 if leaves.max() < np.iinfo(np.int16).max else np.int32
        offsets = np.concatenate([[0], np.cumsum([len(t) for t in thumbs])]).astype(np.int64)
        return cls(leaves.astype(dtype), np.asarray(labels, np.int8), np.asarray(filenames),
                   np.asarray(patients), np.asarray(shown, np.float32),
                   np.frombuffer(b"".join(thumbs), np.uint8), offsets, model_sha256,
                   np.array([fingerprint(row) for row in X], dtype=np.uint64))

    def save(self, path: Path) -> None:
        np.savez_compressed(path, leaves=self.leaves, labels=self.labels,
                            filenames=self.filenames, patients=self.patients, shown=self.shown,
                            thumbs=self.thumbs, offsets=self.offsets,
                            model_sha256=np.asarray(self.model_sha256), hashes=self.hashes)

    @classmethod
    def load(cls, path: Path) -> SimilarIndex:
        with np.load(path, allow_pickle=False) as z:
            return cls(z["leaves"], z["labels"], z["filenames"], z["patients"], z["shown"],
                       z["thumbs"], z["offsets"], str(z["model_sha256"]), z["hashes"])

    def __len__(self) -> int:
        return len(self.labels)

    def thumbnail(self, i: int) -> bytes:
        return self.thumbs[self.offsets[i]:self.offsets[i + 1]].tobytes()

    def query(self, model: Any, x: np.ndarray, k: int = 8,
              max_per_patient: int = 2) -> dict[str, Any]:
        """The k most similar pool cells (at most ``max_per_patient`` from one patient)."""
        x = np.asarray(x, np.float64).reshape(1, -1)
        leaf = model.apply(x)[0].astype(self.leaves.dtype)
        same = self.hashes == fingerprint(x[0])
        prox = (self.leaves == leaf).mean(axis=1)
        # by proximity; on ties the uploaded image itself first (so the patient cap can never
        # drop it), then by pool index for a stable order
        order = np.lexsort((np.arange(len(prox)), ~same, -prox))
        picked: list[int] = []
        per_patient: dict[str, int] = {}
        for i in order:
            p = str(self.patients[i])
            if per_patient.get(p, 0) >= max_per_patient:
                continue
            per_patient[p] = per_patient.get(p, 0) + 1
            picked.append(int(i))
            if len(picked) == k:
                break
        items = [{
            "label": "Parasitized" if self.labels[i] == 1 else "Uninfected",
            "proximity": float(prox[i]),
            "filename": str(self.filenames[i]),
            "patient_id": str(self.patients[i]),
            **{f: float(self.shown[i, j]) for j, f in enumerate(SHOW_FEATURES)},
            "same_image": bool(same[i]),
            "index": i,
        } for i in picked]
        return {
            "k": len(items),
            "pool_size": len(self),
            "n_parasitized": sum(it["label"] == "Parasitized" for it in items),
            "in_training_pool": bool(same.any()),
            "items": items,
            "note": "Examples, not a vote: the model has seen these cells during training, so "
                    "their proximities are optimistic.",
        }

    def thumbnail_rgb(self, i: int) -> np.ndarray:
        import cv2

        img = cv2.imdecode(np.frombuffer(self.thumbnail(i), np.uint8), cv2.IMREAD_COLOR)
        if img is None:
            raise ValueError(f"thumbnail {i} cannot be decoded")
        return np.ascontiguousarray(img[..., ::-1])

    def thumbnail_b64(self, i: int) -> str:
        return base64.b64encode(self.thumbnail(i)).decode("ascii")
