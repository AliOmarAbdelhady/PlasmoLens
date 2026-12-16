"""Stateless sensitivity probes and display-only microscope settings.

https://captum.ai/api/occlusion.html — rectangular replacement and signed score differences.
https://shap.readthedocs.io/en/stable/generated/shap.maskers.Image.html — blur as a reference.
Only the methods are relevant. All edits use OpenCV and NumPy.
https://docs.opencv.org/4.x/d4/d13/tutorial_py_filtering.html — Gaussian defocus.
https://docs.opencv.org/4.x/d3/dc1/tutorial_basic_linear_transform.html — gain and saturation.
"""

from pathlib import Path
from typing import Annotated, Literal

import cv2
import numpy as np
from fastapi import APIRouter, File, Query, Request, UploadFile
from pydantic import BaseModel

from plasmolens.viz import step_panels
from plasmolens_api.ratelimit import client_ip
from plasmolens_api.schemas import Problem
from plasmolens_api.service import STEP_KEYS, get_analyzer, png_b64
from plasmolens_api.uploads import decode

router = APIRouter()
Mode = Literal["heatmap", "microscope"]
Reference = Literal["blur", "mean"]
Layer = Literal[
    "original",
    "red",
    "green",
    "blue",
    "enhanced",
    "overlay",
    "cell_mask",
    "eroded_mask",
    "purple_mask",
    "opened_mask",
    "edges",
    "components",
]


class OpticsResult(BaseModel):
    model_sha256: str
    pipeline_hash: str
    probability: float
    width: int
    height: int
    preview: str | None
    # Row-major, original P(parasitized) minus masked P(parasitized).
    deltas: list[float]


def explore(
    models_dir: Path,
    img: np.ndarray,
    mode: Mode,
    grid: int,
    reference: Reference,
    layer: Layer,
    light: int,
    defocus: int,
) -> OpticsResult:
    analyzer = get_analyzer(models_dir)
    baseline = analyzer.analyse(img)
    h, w = img.shape[:2]
    result = OpticsResult(
        model_sha256=analyzer.model_sha256,
        pipeline_hash=analyzer.pipeline_hash,
        probability=baseline.probability,
        width=w,
        height=h,
        preview=None,
        deltas=[],
    )
    if mode == "heatmap":
        if reference == "blur":
            replacement = cv2.blur(img, (max(3, w // grid), max(3, h // grid)))
        else:
            inside = img[baseline.result.eroded_mask]
            color = inside.mean(axis=0) if inside.size else img.mean(axis=(0, 1))
            replacement = np.full_like(img, np.rint(color))
        for row in range(grid):
            for col in range(grid):
                tile = np.s_[
                    row * h // grid : (row + 1) * h // grid, col * w // grid : (col + 1) * w // grid
                ]
                changed = img.copy()
                changed[tile] = replacement[tile]
                masked = analyzer.analyse(changed).probability
                result.deltas.append(baseline.probability - masked)
        return result

    # Apply settings only to the chosen display layer, never to the model input.
    if layer in ("red", "green", "blue"):
        panel = img[..., ("blue", "green", "red").index(layer)]
    elif layer == "overlay":
        panel = baseline.overlay
    else:
        panel = step_panels(baseline.result)[STEP_KEYS.index(layer)][1]
    if panel.dtype != np.uint8:
        panel = (np.clip(panel, 0, 1) * 255).astype(np.uint8)
    if defocus:
        panel = cv2.GaussianBlur(panel, (0, 0), defocus * 0.9)
    result.preview = png_b64(cv2.convertScaleAbs(panel, alpha=1 + light * 0.2))
    return result


@router.post(
    "/api/v1/optics",
    operation_id="exploreOptics",
    tags=["analysis"],
    responses={code: {"model": Problem} for code in (400, 413, 415, 422, 429, 500)},
)
async def optics(
    request: Request,
    file: Annotated[UploadFile, File()],
    mode: Mode,
    grid: Annotated[int, Query(ge=3, le=5)] = 4,
    reference: Reference = "blur",
    layer: Layer = "original",
    light: Annotated[int, Query(ge=-2, le=2)] = 0,
    defocus: Annotated[int, Query(ge=0, le=3)] = 0,
) -> OpticsResult:
    state = request.app.state
    cfg = state.settings
    cost = 1 + grid**2 if mode == "heatmap" else 1
    state.limiter.hit(client_ip(request, cfg), cost=cost)
    img = decode(await file.read(cfg.max_upload_bytes + 1), cfg)
    return await state.service._run(
        explore, cfg.models_dir, img, mode, grid, reference, layer, light, defocus
    )
