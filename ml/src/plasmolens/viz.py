"""Matplotlib helpers that show the 8 required intermediate images (RULES.md §5).

Shared by the pilot, the failure analysis, the notebook and the report, so every figure of
the pipeline steps looks the same.
"""

from __future__ import annotations

from collections.abc import Sequence

import numpy as np
from matplotlib.axes import Axes
from skimage.color import label2rgb

from plasmolens.pipeline import PipelineResult


def label_image(labels: np.ndarray) -> np.ndarray:
    """Connected components as distinct colours on black (so one spot is not grey-on-black)."""
    return label2rgb(labels, bg_label=0, bg_color=(0, 0, 0))


def step_panels(res: PipelineResult) -> list[tuple[str, np.ndarray]]:
    """(title, image) for each required step, in pipeline order. Colour images are RGB."""
    return [
        ("original", res.original[..., ::-1]), ("enhanced (Gray World)", res.enhanced[..., ::-1]),
        ("cell mask (Otsu)", res.cell_mask), ("eroded mask", res.eroded_mask),
        ("purple mask (LAB)", res.purple_mask), ("opened mask", res.opened_mask),
        ("edges (Canny)", res.edges), (f"components: {res.n_spots}", label_image(res.labels)),
    ]


def draw_steps(axes: Sequence[Axes], res: PipelineResult, fontsize: int = 8) -> None:
    """Draw the 8 step images into 8 axes."""
    for ax, (name, im) in zip(axes, step_panels(res), strict=True):
        cmap = "gray" if im.ndim == 2 else None
        ax.imshow(im, cmap=cmap, interpolation="nearest")
        ax.set_title(name, fontsize=fontsize)
        ax.axis("off")
