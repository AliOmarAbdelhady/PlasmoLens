"""Turns an ``Analysis`` into a JSON-ready dict and runs it in-process or in a process pool.

The work function ``analyse_image`` returns plain data (PNG bytes as base64 strings), so it can
cross a process boundary cheaply. INFERENCE_MODE=inprocess (default, free tier, 1 CPU) runs it
in a thread; INFERENCE_MODE=pool runs it in a ProcessPoolExecutor whose workers each load the
frozen model once.
"""

from __future__ import annotations

import asyncio
import base64
import json
from concurrent.futures import ProcessPoolExecutor
from dataclasses import asdict
from pathlib import Path
from typing import Any

import cv2
import numpy as np
import pandas as pd
from starlette.concurrency import run_in_threadpool

from plasmolens import batch, export, features
from plasmolens.analysis import Analysis, Analyzer
from plasmolens.viz import step_panels

STEP_KEYS = ["original", "enhanced", "cell_mask", "eroded_mask", "purple_mask",
             "opened_mask", "edges", "components"]

_analyzer: Analyzer | None = None


def _load_for_serving(models_dir: Path) -> Analyzer:
    """Use a fixed tree accumulation order so repeated passport and export scores agree."""
    # https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.RandomForestClassifier.html
    # n_jobs controls prediction parallelism. The fitted trees and on-disk model are unchanged.
    # https://numpy.org/doc/stable/reference/generated/numpy.sum.html — floating-point summation
    # can differ at the last bit when intermediate sums are grouped differently.
    analyzer = Analyzer.load(models_dir)
    analyzer.model.set_params(n_jobs=1)
    return analyzer


def _init_worker(models_dir: str) -> None:
    """Pool worker: one thread per process (no oversubscription), then load the model once."""
    import os

    for var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
        os.environ[var] = "1"
    cv2.setNumThreads(0)
    global _analyzer
    _analyzer = _load_for_serving(Path(models_dir))


def get_analyzer(models_dir: Path) -> Analyzer:
    global _analyzer
    if _analyzer is None:
        _analyzer = _load_for_serving(models_dir)
    return _analyzer


def png_b64(im: np.ndarray) -> str:
    """Encode a step image (RGB float/uint8 or bool mask) as base64 PNG."""
    arr: np.ndarray
    if im.dtype == bool:
        arr = im.astype(np.uint8) * 255
    elif im.dtype != np.uint8:
        arr = np.clip(np.asarray(im) * 255, 0, 255).astype(np.uint8)
    else:
        arr = im
    if arr.ndim == 3:
        arr = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)
    ok, buf = cv2.imencode(".png", arr)
    if not ok:
        raise RuntimeError("PNG encoding failed")
    return base64.b64encode(buf.tobytes()).decode("ascii")


def _clean(v: Any) -> Any:
    """Make NumPy scalars JSON-safe (NaN/inf → None)."""
    if isinstance(v, dict):
        return {k: _clean(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_clean(x) for x in v]
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (float, np.floating)):
        f = float(v)
        return f if np.isfinite(f) else None
    return v


def to_payload(a: Analysis, analyzer: Analyzer, include_images: bool = True) -> dict[str, Any]:
    out: dict[str, Any] = {
        "decision": a.decision,
        "probability_parasitized": a.probability,
        "threshold": a.threshold,
        "borderline": a.borderline,
        "explanation": a.explanation,
        "quality": [asdict(m) for m in a.quality],
        "reliable": not a.quality,
        "positions": a.positions,
        "features": a.features,
        "metrics": a.metrics,
        "model_sha256": analyzer.model_sha256,
        "pipeline_hash": analyzer.pipeline_hash,
        "similar": _similar(a, analyzer, include_images),
    }
    if include_images:
        out["steps"] = [{"key": k, "title": t, "png_base64": png_b64(im)}
                        for k, (t, im) in zip(STEP_KEYS, step_panels(a.result), strict=True)]
        out["overlay_png_base64"] = png_b64(a.overlay)
    return _clean(out)


def _similar(a: Analysis, an: Analyzer, with_thumbs: bool) -> dict[str, Any] | None:
    if a.similar is None or an.similar is None:
        return None
    items = []
    for it in a.similar["items"]:
        it = dict(it)
        i = it.pop("index")
        it["thumbnail_jpeg_base64"] = an.similar.thumbnail_b64(i) if with_thumbs else None
        items.append(it)
    return {**a.similar, "items": items}


def analyse_image(img: np.ndarray, include_images: bool = True) -> dict[str, Any]:
    """Worker entry point (process pool) — requires ``_init_worker`` to have run."""
    assert _analyzer is not None, "analyzer not initialised"
    return to_payload(_analyzer.analyse(img), _analyzer, include_images)


Entry = tuple[str, "np.ndarray | dict[str, Any]"]  # (filename, image or problem dict)


def _meta(an: Analyzer) -> dict[str, str]:
    return {"model_sha256": an.model_sha256, "pipeline_hash": an.pipeline_hash}


def run_batch(entries: list[Entry], include_images: bool, export_format: str | None,
              sensitivity: float, specificity: float) -> dict[str, Any]:
    """Analyse many images (worker side); optionally build a CSV / PDF export of them."""
    assert _analyzer is not None, "analyzer not initialised"
    items: list[dict[str, Any]] = []
    overlays: list[np.ndarray | None] = []
    for i, (name, img) in enumerate(entries):
        if isinstance(img, dict):
            items.append({"index": i, "filename": name, "ok": False, "error": img,
                          "result": None})
            overlays.append(None)
            continue
        a = _analyzer.analyse(img)
        items.append({"index": i, "filename": name, "ok": True, "error": None,
                      "result": to_payload(a, _analyzer, include_images)})
        overlays.append(a.overlay if export_format == "pdf" else None)
    ok = [it["result"] for it in items if it["ok"]]
    summary = batch.summarise([r["decision"] for r in ok], [r["reliable"] for r in ok],
                              [r["borderline"] for r in ok], sensitivity, specificity)
    out: dict[str, Any] = {"items": items, "summary": summary,
                           "model_sha256": _analyzer.model_sha256,
                           "pipeline_hash": _analyzer.pipeline_hash}
    if export_format == "csv":
        out["export"] = export.to_csv(items, _analyzer.columns).encode("utf-8-sig")
    elif export_format == "pdf":
        out["export"] = export.batch_pdf(items, overlays, summary, _meta(_analyzer))
    return out


def run_single_export(img: np.ndarray, name: str, kind: str) -> bytes:
    """Per-analysis PDF report or share-card PNG (worker side)."""
    assert _analyzer is not None, "analyzer not initialised"
    a = _analyzer.analyse(img)
    if kind == "pdf":
        sim, idx = a.similar, _analyzer.similar
        thumbs = ([idx.thumbnail_rgb(it["index"]) for it in sim["items"]]
                  if sim is not None and idx is not None else None)
        return export.analysis_pdf(a, name, _meta(_analyzer), thumbs)
    return export.share_card(a, _meta(_analyzer))


class InferenceService:
    def __init__(self, models_dir: Path, mode: str = "inprocess", workers: int = 2):
        if mode not in ("inprocess", "pool"):
            raise ValueError(f"INFERENCE_MODE must be 'inprocess' or 'pool', got {mode!r}")
        self.models_dir, self.mode = models_dir, mode
        self.analyzer = get_analyzer(models_dir)  # also validates the model in the parent
        self.info = self.model_info()  # read once; the model is frozen
        self._pool: ProcessPoolExecutor | None = None
        if mode == "pool":
            self._pool = ProcessPoolExecutor(workers, initializer=_init_worker,
                                             initargs=(str(models_dir),))

    async def _run(self, fn: Any, *args: Any) -> Any:
        if self._pool is not None:
            loop = asyncio.get_running_loop()
            return await loop.run_in_executor(self._pool, fn, *args)
        return await run_in_threadpool(fn, *args)

    async def analyse(self, img: np.ndarray, include_images: bool = True) -> dict[str, Any]:
        return await self._run(analyse_image, img, include_images)

    async def batch(self, entries: list[Entry], include_images: bool = False,
                    export_format: str | None = None) -> dict[str, Any]:
        t = self.info["test"]
        return await self._run(run_batch, entries, include_images, export_format,
                               t["sensitivity"], t["specificity"])

    async def single_export(self, img: np.ndarray, name: str, kind: str) -> bytes:
        return await self._run(run_single_export, img, name, kind)

    def close(self) -> None:
        if self._pool is not None:
            self._pool.shutdown(cancel_futures=True)

    # ── model information for the "how it works" / model-card page ──────────────────────
    def model_info(self) -> dict[str, Any]:
        d = self.models_dir
        results = d.parent / "results"
        card = json.loads((d / "model_card.json").read_text())
        card.pop("features", None)
        test = json.loads((results / "test_metrics.json").read_text())
        comp = pd.read_csv(results / "model_comparison.csv")[["model", "cv_accuracy", "cv_std"]]
        fam = pd.read_csv(results / "permutation_importance_families.csv")
        feats = [{"name": f, "meaning": m, "why": w}
                 for f in self.analyzer.columns for m, w in [features.describe(f)]]
        return _clean({
            "model": card, "test": test,
            "comparison": comp.to_dict(orient="records"),
            "family_importance": fam.to_dict(orient="records"),
            "features": feats,
            "pipeline": {"hash": self.analyzer.pipeline_hash,
                         "steps": ["enhancement (Gray World)", "cell mask (Otsu)",
                                   "erosion", "purple mask (LAB)", "opening",
                                   "connected components", "88 features",
                                   "Random Forest", "decision"]},
            "ood_threshold": self.analyzer.ref.ood["threshold"],
            "limitations": [
                "Single segmented cells on a black background only (like the dataset).",
                "Research / education tool — not a medical device; not for diagnosis.",
                ("Test accuracy is measured on held-out patients of one dataset; other "
                "microscopes or stains may behave differently."),
            ],
        })
