"""Read-only probes of the same frozen Analyzer used by /analyses.

Tree path and leaf indexing: https://scikit-learn.org/stable/auto_examples/tree/plot_unveil_tree_structure.html
Forest probabilities average leaf probabilities: https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.RandomForestClassifier.html
Gaussian kernel semantics: https://docs.opencv.org/4.x/d4/d13/tutorial_py_filtering.html
Seeded noise: https://numpy.org/doc/stable/reference/random/generated/numpy.random.Generator.standard_normal.html
Region perimeter and intensity: https://scikit-image.org/docs/stable/api/skimage.measure.html#skimage.measure.regionprops
"""

import itertools
from collections.abc import Iterator
from pathlib import Path
from typing import Literal

import cv2
import numpy as np
import pandas as pd
from pydantic import BaseModel
from skimage.measure import regionprops

from plasmolens.analysis import Analysis, Analyzer
from plasmolens_api.problems import Problem

Tool = Literal["trees", "evidence", "stress", "audit"]


class Branch(BaseModel):
    feature: str
    value: float
    threshold: float
    left: bool


class TreeTrace(BaseModel):
    probability: float
    leaf_samples: int
    path: list[Branch]


class Spot(BaseModel):
    x: int
    y: int
    width: int
    height: int
    area: int
    fraction: float
    contrast: float
    circularity: float


class Simulation(BaseModel):
    kind: str
    probability: float
    changed: bool
    spots: int
    warnings: list[str]
    preview: str


class Audit(BaseModel):
    distance: float
    limit: float
    outliers: int
    second_opinion: str | None
    review: bool


class Inspection(BaseModel):
    model_sha256: str
    pipeline_hash: str
    probability: float
    trees: list[TreeTrace]
    spots: list[Spot]
    simulations: list[Simulation]
    audit: Audit | None


def traces(an: Analyzer, a: Analysis) -> list[TreeTrace]:
    x = an.vector(a.features).astype(np.float32)
    results = []
    for estimator in an.model.estimators_:
        tree = estimator.tree_
        nodes = estimator.decision_path(x).indices
        path = []
        for node, child in itertools.pairwise(nodes):
            col = tree.feature[node]
            path.append(
                Branch(
                    feature=an.columns[col],
                    value=x[0, col],
                    threshold=tree.threshold[node],
                    left=child == tree.children_left[node],
                )
            )
        results.append(
            TreeTrace(
                probability=estimator.predict_proba(x)[0, 1],
                leaf_samples=tree.n_node_samples[nodes[-1]],
                path=path,
            )
        )
    return results


def measurements(a: Analysis) -> list[Spot]:
    res = a.result
    size = int(res.eroded_mask.sum())
    if not res.n_spots:
        return []
    median = np.median(res.lab[..., 0][res.eroded_mask])
    spots = []
    for region in regionprops(res.labels, intensity_image=res.lab[..., 0]):
        rows, cols = region.slice
        area = int(region.area)
        perimeter = region.perimeter
        spots.append(
            Spot(
                x=cols.start,
                y=rows.start,
                width=cols.stop - cols.start,
                height=rows.stop - rows.start,
                area=area,
                fraction=area / size,
                contrast=region.intensity_mean - median,
                circularity=min(1.0, 4 * np.pi * area / perimeter**2) if perimeter else 0.0,
            )
        )
    return spots


def variants(img: np.ndarray, level: int) -> Iterator[tuple[str, np.ndarray]]:
    yield "blur", cv2.GaussianBlur(img, (0, 0), 0.75 * level)
    yield "bright", cv2.convertScaleAbs(img, alpha=1 + level * 0.1)
    yield "dim", cv2.convertScaleAbs(img, alpha=1 - level * 0.1)
    noise = np.random.default_rng(42).standard_normal(img.shape, dtype=np.float32)
    yield "noise", np.clip(img + noise * (4 * level), 0, 255).astype(np.uint8)


def simulate(an: Analyzer, a: Analysis, img: np.ndarray, level: int) -> list[Simulation]:
    from plasmolens_api.service import png_b64

    results = []
    for kind, changed in variants(img, level):
        run = an.analyse(changed)
        scale = min(1, 256 / max(changed.shape[:2]))
        preview = cv2.resize(
            changed,
            (max(1, round(changed.shape[1] * scale)), max(1, round(changed.shape[0] * scale))),
            interpolation=cv2.INTER_AREA,
        )
        results.append(
            Simulation(
                kind=kind,
                probability=run.probability,
                changed=run.decision != a.decision,
                spots=run.result.n_spots,
                warnings=[q.code for q in run.quality],
                preview=png_b64(preview[..., ::-1]),
            )
        )
    return results


def inspect_image(models_dir: Path, img: np.ndarray, tool: Tool, level: int) -> Inspection:
    from plasmolens_api.service import get_analyzer

    an = get_analyzer(models_dir)
    a = an.analyse(img)
    simulations = simulate(an, a, img, level) if tool in ("stress", "audit") else []
    audit = None
    if tool == "audit":
        from plasmolens_api.compare import opinion

        distance, outliers = an.ref.ood_distance(pd.Series(a.features))
        second = None
        try:
            second = opinion(models_dir, an, a)
        except Problem as exc:
            if exc.status != 503:
                raise
        review = (
            bool(a.quality)
            or a.borderline
            or not a.result.eroded_mask.any()
            or (second is not None and second != a.decision)
            or any(s.changed for s in simulations)
        )
        audit = Audit(
            distance=distance,
            limit=an.ref.ood["threshold"],
            outliers=outliers,
            second_opinion=second,
            review=review,
        )
    return Inspection(
        model_sha256=an.model_sha256,
        pipeline_hash=an.pipeline_hash,
        probability=a.probability,
        trees=traces(an, a) if tool == "trees" else [],
        spots=measurements(a) if tool == "evidence" else [],
        simulations=simulations,
        audit=audit,
    )
