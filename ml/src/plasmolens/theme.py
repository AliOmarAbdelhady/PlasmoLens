"""PlasmoLens theme for Matplotlib output (the PDF report and the server exports).

Colours come from the shared design tokens (``packages/tokens/tokens.json`` → generated
``theme_tokens.py``), so the report, the website and the apps use the same palette
(docs/DECISIONS.md 2026-12-12, "Glass slide and frosted label"). Print uses the light palette.

Fonts: Inter (body) and IBM Plex Mono (numbers, feature codes), both SIL OFL 1.1, shipped in
``fonts/`` and registered with ``FontManager.addfont`` — it registers a font file without
installing it and must run in every process
(https://matplotlib.org/stable/users/explain/text/fonts.html and the API reference
https://matplotlib.org/stable/api/font_manager_api.html#matplotlib.font_manager.FontManager.addfont). ``pdf.fonttype = 42`` embeds
them as TrueType so the PDF text stays selectable and searchable
(https://matplotlib.org/stable/users/explain/text/fonts.html#fonts-in-pdf).

The scientific images are never recoloured: masks keep ``cmap="gray"`` and photographs are
drawn as-is on the ``specimen`` (black) ground.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any, cast

import matplotlib.colors as mcolors
import numpy as np
from matplotlib import font_manager
from matplotlib.rcsetup import cycler

from .theme_tokens import BRAND, DARK, FONT_MONO, FONT_SANS, LIGHT

HERE = Path(__file__).resolve().parent
FONT_DIR = HERE / "fonts"
LOGO_PNG = HERE / "assets" / "logo-mark.png"

# print palette (light)
PAPER = LIGHT["elevated"]
GROUND = LIGHT["ground"]
SHELL = LIGHT["shell"]
ON_SHELL = LIGHT["onShell"]
ON_SHELL_2 = LIGHT["onShellSecondary"]
INK = LIGHT["text"]
MID = LIGHT["textSecondary"]
RULE = LIGHT["separator"]
ACCENT = LIGHT["accent"]
PARASITIZED = LIGHT["parasitized"]
UNINFECTED = LIGHT["uninfected"]
WARNING = LIGHT["warning"]
WARNING_WASH = LIGHT["warningWash"]
SPECIMEN = LIGHT["specimen"]
VERDICT = {"Parasitized": PARASITIZED, "Uninfected": UNINFECTED}
SANS, MONO = FONT_SANS, FONT_MONO

#: white → shell ink, for heat maps such as the confusion matrix (data, not cell images)
SEQUENTIAL = mcolors.LinearSegmentedColormap.from_list("plasmolens", [PAPER, GROUND, ACCENT,
                                                                      SHELL])

__all__ = [
    "ACCENT",
    "BRAND",
    "DARK",
    "GROUND",
    "INK",
    "LIGHT",
    "MID",
    "MONO",
    "PAPER",
    "PARASITIZED",
    "RULE",
    "SANS",
    "SEQUENTIAL",
    "SHELL",
    "SPECIMEN",
    "UNINFECTED",
    "VERDICT",
    "WARNING",
    "WARNING_WASH",
    "logo",
    "rc",
    "register_fonts",
]


@lru_cache(maxsize=1)
def register_fonts() -> tuple[str, ...]:
    """Register the bundled fonts once per process; returns the family names found."""
    names = []
    for f in sorted(FONT_DIR.glob("*.ttf")):
        font_manager.fontManager.addfont(str(f))
        names.append(font_manager.FontProperties(fname=str(f)).get_name())
    return tuple(sorted(set(names)))


def rc(base_size: float = 8) -> dict[str, Any]:
    """rcParams for themed figures (use with ``matplotlib.rc_context``)."""
    register_fonts()
    return {
        "font.family": SANS, "font.size": base_size, "pdf.fonttype": 42,
        "text.color": INK, "axes.edgecolor": MID, "axes.labelcolor": INK,
        "axes.titlecolor": INK, "xtick.color": MID, "ytick.color": MID,
        "axes.spines.top": False, "axes.spines.right": False, "axes.linewidth": 0.6,
        "xtick.major.width": 0.6, "ytick.major.width": 0.6, "grid.color": RULE,
        "axes.prop_cycle": cycler(color=[ACCENT, SHELL, PARASITIZED, UNINFECTED, WARNING]),
        "figure.facecolor": PAPER,
    }


@lru_cache(maxsize=1)
def logo() -> np.ndarray:
    """The slide-P app mark (RGBA, 256 px) for report and export headers."""
    import matplotlib.image as mpimg

    return np.asarray(mpimg.imread(LOGO_PNG))


def apply() -> None:
    """Set the theme rcParams process-wide (the exports and the report use only this theme)."""
    import matplotlib

    matplotlib.rcParams.update(cast(Any, rc()))
