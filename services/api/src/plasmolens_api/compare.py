"""Optional training-only comparisons. Neither tool alters the released prediction.

https://www.stat.berkeley.edu/~breiman/RandomForests/cc_home.htm — shared leaf proximity.
https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.RandomForestClassifier.html
— apply returns one terminal leaf ID per tree.
https://fastapi.tiangolo.com/tutorial/request-files/ and https://www.starlette.io/requests/
— bounded reads from multipart uploads.
"""

import hashlib
import json
from functools import lru_cache
from http import HTTPStatus
from pathlib import Path
from typing import Any, Literal

import joblib
import numpy as np
from fastapi import APIRouter, Request, UploadFile
from pydantic import BaseModel

from plasmolens.analysis import NAMES, Analysis, Analyzer
from plasmolens.similar import fingerprint
from plasmolens_api.problems import Problem
from plasmolens_api.ratelimit import client_ip
from plasmolens_api.uploads import decode

router = APIRouter(prefix="/api/v1", tags=["teaching"])
Kind = Literal["opinion", "compare"]


class TeachingCase(BaseModel):
    file: str
    label: str
    decision: str
    probability_parasitized: float
    fold: int
    n_spots: int
    spot_area_ratio: float


class Teaching(BaseModel):
    items: list[TeachingCase]


class Match(BaseModel):
    label: str
    proximity: float
    thumbnail_jpeg_base64: str
    measurements: dict[str, float]
    differences: dict[str, float]


class Comparison(BaseModel):
    decision: str
    probability_parasitized: float
    reliable: bool
    svm_probability: float | None
    match: Match | None


def unavailable() -> Problem:
    return Problem(
        503,
        "teaching-unavailable",
        "Training examples unavailable",
        "The teaching assets are missing or incompatible with this model.",
    )


@lru_cache(maxsize=1)
def _assets(directory: Path, analyzer: Analyzer) -> dict[str, Any]:
    path = directory / "teaching.json"
    if not path.exists():
        raise unavailable()
    meta = json.loads(path.read_text())
    if (
        meta["model_sha256"] != analyzer.model_sha256
        or meta["pipeline_hash"] != analyzer.pipeline_hash
    ):
        raise unavailable()
    return meta


@lru_cache(maxsize=1)
def _svm(path: Path, digest: str) -> Any:
    if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise unavailable()
    return joblib.load(path)


def opinion_score(models_dir: Path, analyzer: Analyzer, analysis: Analysis) -> float:
    meta = _assets(models_dir, analyzer)
    svm = _svm(models_dir / "opinion.joblib", meta["svm_sha256"])
    return float(svm.predict_proba(analyzer.vector(analysis.features))[0, 1])


def opinion(models_dir: Path, analyzer: Analyzer, analysis: Analysis) -> str:
    return NAMES[int(opinion_score(models_dir, analyzer, analysis) >= 0.5)]


def closest(models_dir: Path, analyzer: Analyzer, analysis: Analysis) -> Match:
    pool = analyzer.similar
    if pool is None:
        raise unavailable()
    x = analyzer.vector(analysis.features)
    label = int(analysis.decision == "Uninfected")
    eligible = np.flatnonzero((pool.labels == label) & (pool.hashes != fingerprint(x[0])))
    if not len(eligible):
        raise unavailable()
    proximity = (pool.leaves == analyzer.model.apply(x)[0]).mean(axis=1)
    i = int(eligible[np.argmax(proximity[eligible])])
    values = _assets(models_dir, analyzer)["pool"].get(str(pool.filenames[i]))
    if not values:
        raise unavailable()
    return Match(
        label=NAMES[label],
        proximity=float(proximity[i]),
        thumbnail_jpeg_base64=pool.thumbnail_b64(i),
        measurements=values,
        differences={k: v - analysis.features[k] for k, v in values.items()},
    )


@router.get("/teaching", responses={503: {"description": "Teaching assets unavailable"}})
def teaching(request: Request) -> Teaching:
    svc = request.app.state.service
    return Teaching(items=_assets(svc.models_dir, svc.analyzer)["items"])


def _compare(directory: Path, an: Analyzer, image: np.ndarray, tool: Kind) -> Comparison:
    a = an.analyse(image)
    return Comparison(
        decision=a.decision,
        probability_parasitized=a.probability,
        reliable=not a.quality,
        svm_probability=opinion_score(directory, an, a) if tool == "opinion" else None,
        match=closest(directory, an, a) if tool == "compare" else None,
    )


def _run_comparison(directory: Path, image: np.ndarray, tool: Kind) -> Comparison | None:
    from plasmolens_api.service import get_analyzer

    try:
        return _compare(directory, get_analyzer(directory), image, tool)
    except Problem as exc:
        # Translate missing assets in the parent. Problem cannot cross a process boundary.
        if exc.status == 503:
            return None
        raise


@router.post(
    "/comparison",
    responses={
        code: {"description": HTTPStatus(code).phrase}
        for code in (400, 413, 415, 422, 429, 500, 503)
    },
)
async def comparison(request: Request, file: UploadFile, tool: Kind) -> Comparison:
    state = request.app.state
    state.limiter.hit(client_ip(request, state.settings))
    image = decode(await file.read(state.settings.max_upload_bytes + 1), state.settings)
    svc = state.service
    result = await svc._run(_run_comparison, svc.models_dir, image, tool)
    if result is None:
        raise unavailable()
    return result
