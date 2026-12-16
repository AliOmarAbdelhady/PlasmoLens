"""Exports for the apps: per-analysis PDF, batch PDF, share-card PNG and CSV — Matplotlib only.

Uses the object-oriented Matplotlib API (``Figure`` + Agg / PDF canvases, no pyplot), so it is
safe to call from several threads at once. Styled with the shared PlasmoLens theme
(``plasmolens.theme``: design tokens "Glass slide and frosted label", Inter + IBM Plex Mono
embedded as TrueType). Cell images are never recoloured; verdict colours always come with an
icon (ring-spot = parasitized, check-ring = uninfected, triangle = borderline/warning).

PDF via ``matplotlib.backends.backend_pdf.PdfPages``
(https://matplotlib.org/stable/api/backend_pdf_api.html); figures saved with ``Figure.savefig``
(https://matplotlib.org/stable/api/_as_gen/matplotlib.figure.Figure.savefig.html).
CSV cells that start with ``= + - @`` (or tab/CR) are prefixed with ``'`` so spreadsheets do not
run them as formulas (OWASP CSV Injection, https://owasp.org/www-community/attacks/CSV_Injection).
"""

from __future__ import annotations

import csv
import io
import re
import textwrap
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any

import numpy as np
from matplotlib.axes import Axes
from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.backends.backend_pdf import PdfPages
from matplotlib.figure import Figure
from matplotlib.lines import Line2D
from matplotlib.patches import Circle, FancyBboxPatch, Polygon, Rectangle
from matplotlib.ticker import FuncFormatter, MaxNLocator

from plasmolens import theme
from plasmolens.analysis import Analysis
from plasmolens.viz import step_panels

theme.apply()

A4 = (8.27, 11.69)
INK, MUTED, RULE, FAINT = theme.INK, theme.MID, theme.RULE, theme.GROUND
DISCLAIMER = ("Research and education tool. Not a medical device; not for diagnosis or "
              "treatment decisions.")
_FORMULA = ("=", "+", "-", "@", "\t", "\r", "\n")


# ── helpers ─────────────────────────────────────────────────────────────────────────────
def safe_name(name: str | None, fallback: str = "image") -> str:
    """Display-only file name: no path, no control characters, at most 120 characters."""
    base = re.split(r"[\\/]", name or "")[-1]
    base = re.sub(r"[\x00-\x1f\x7f]", "", base).strip()
    return (base or fallback)[:120]


def _csv_safe(v: Any) -> Any:
    """Neutralise text a spreadsheet would run as a formula (also after leading spaces)."""
    if isinstance(v, str) and (v.startswith(_FORMULA) or v.lstrip(" ").startswith(_FORMULA)):
        return "'" + v
    return v


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")


def _wrap(text: str, width: int) -> str:
    return "\n".join(textwrap.wrap(text, width)) or ""


def _lines(text: str, width: int, max_lines: int) -> str:
    """Wrap to at most max_lines lines, ending with '…' when text was cut."""
    lines = textwrap.wrap(text, width)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        lines[-1] = lines[-1][: width - 1].rstrip() + "…"
    return "\n".join(lines)


def _fmt(v: float | None) -> str:
    if v is None:
        return "–"
    if v == 0 or 0.01 <= abs(v) < 10_000:
        return f"{v:.3g}" if abs(v) < 1 else f"{v:,.2f}".rstrip("0").rstrip(".")
    return f"{v:.2e}"


def _page(fig: Figure, title: str, meta: dict[str, str], page: int | None = None) -> None:
    """Shell band with the mark and name, page title, footer with provenance + disclaimer."""
    fig.add_artist(Rectangle((0, 0.952), 1, 0.048, transform=fig.transFigure,
                             color=theme.SHELL, lw=0, zorder=-2))
    _logo(fig, (0.07, 0.959, 0.034, 0.034 * fig.get_figwidth() / fig.get_figheight()))
    fig.text(0.115, 0.9735, "PlasmoLens", fontsize=10.5, color=theme.ON_SHELL, weight="bold",
             va="center")
    fig.text(0.93, 0.9735, "Classical image processing · scikit-learn", fontsize=7,
             color=theme.ON_SHELL_2, va="center", ha="right")
    fig.text(0.07, 0.925, title, fontsize=15, color=INK, weight="bold")
    foot = f"model {meta['model_sha256'][:12]} · pipeline {meta['pipeline_hash']} · {meta['date']}"
    fig.add_artist(_hline(fig, 0.045))
    fig.text(0.07, 0.03, foot, fontsize=6.5, color=MUTED, family=theme.MONO)
    fig.text(0.07, 0.016, DISCLAIMER, fontsize=6.5, color=MUTED)
    if page is not None:
        fig.text(0.93, 0.03, str(page), fontsize=7, color=MUTED, ha="right", weight="bold")


def _logo(fig: Figure, rect: tuple[float, float, float, float]) -> None:
    ax = fig.add_axes(rect)
    ax.imshow(theme.logo(), interpolation="antialiased")
    ax.axis("off")


def icon(fig: Figure, kind: str, x: float, y: float, h: float, color: str) -> None:
    """Draw the verdict/warning icon (same geometry as the app icons, 24-unit grid);
    (x, y) = lower-left corner in figure fraction, h = height in figure fraction."""
    w = h * fig.get_figheight() / fig.get_figwidth()
    ax = fig.add_axes((x, y, w, h))
    ax.set_xlim(0, 24)
    ax.set_ylim(24, 0)
    ax.set_aspect("equal")
    ax.axis("off")
    lw = 2 * h * fig.get_figheight() * 72 / 24  # 2-unit stroke in points
    if kind == "warning":
        ax.add_patch(Polygon([(12, 2.8), (21.6, 19.4), (21.6, 20.9), (2.4, 20.9), (2.4, 19.4)],
                             closed=True, color=color, lw=0))
        ax.add_patch(Rectangle((11, 9), 2, 6, color="white", lw=0))
        ax.add_patch(Circle((12, 17.6), 1.2, color="white", lw=0))
        return
    ax.add_patch(Circle((12, 12), 9, fill=False, ec=color, lw=lw))
    if kind == "Parasitized":
        ax.add_patch(Circle((16, 8.5), 2.6, color=color, lw=0))
    else:
        ax.add_line(Line2D([8, 10.7, 16], [12.5, 15.2, 9.8], color=color, lw=lw,
                           solid_capstyle="round", solid_joinstyle="round"))


def _card(fig: Figure, x: float, y: float, w: float, h: float, warn: bool) -> None:
    """The frosted-label card (white on celadon); borderline = amber wash + dashed border."""
    fig.add_artist(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=0.012",
                                  transform=fig.transFigure, mutation_aspect=fig.get_figwidth()
                                  / fig.get_figheight(),
                                  fc=theme.WARNING_WASH if warn else theme.PAPER,
                                  ec=theme.WARNING if warn else theme.RULE,
                                  lw=1.2 if warn else 0.6, ls=(0, (4, 2)) if warn else "-",
                                  zorder=-1))


def _middle(text: str, n: int) -> str:
    """Shorten to n characters with '…' in the middle (keeps the extension visible)."""
    if len(text) <= n:
        return text
    head = (n - 1) // 2
    return text[:head] + "…" + text[len(text) - (n - 1 - head):]


def _fit_text(fig: Figure, x: float, y: float, text: str, max_width: float,
              **kw: Any) -> None:
    """Draw text, shortening it in the middle until it fits max_width (figure fraction)."""
    # one Agg canvas per figure (its renderer is cached); never a new canvas per call
    canvas = fig.canvas if isinstance(fig.canvas, FigureCanvasAgg) else FigureCanvasAgg(fig)
    renderer = canvas.get_renderer()
    t = fig.text(x, y, text, **kw)
    n = len(text)
    while n > 5 and t.get_window_extent(renderer).width > max_width * fig.bbox.width:
        n -= 1
        t.set_text(_middle(text, n))


def _hline(fig: Figure, y: float) -> Any:
    from matplotlib.lines import Line2D

    return Line2D([0.07, 0.93], [y, y], transform=fig.transFigure, color=RULE, lw=0.6)


def _image(ax: Axes, im: np.ndarray, title: str | None = None, size: float = 8,
           title_color: str = INK) -> None:
    """A scientific image on the black specimen ground; never tinted (masks stay grey)."""
    ax.set_facecolor(theme.SPECIMEN)
    if im.dtype == bool:  # fixed range: an all-True mask is white, not black
        ax.imshow(im, cmap="gray", vmin=0, vmax=1, interpolation="nearest")
    else:
        ax.imshow(im, cmap="gray" if im.ndim == 2 else None, interpolation="nearest")
    if title:
        ax.set_title(title, fontsize=size, color=title_color, loc="left", pad=3)
    ax.set_xticks([])
    ax.set_yticks([])
    for sp in ax.spines.values():
        sp.set_visible(False)


def _prob_bar(ax: Axes, p: float, threshold: float, color: str = INK,
              band: tuple[float, float] | None = None) -> None:
    ax.barh([0], [1], color=FAINT, height=0.6)
    if band:  # borderline: show the uncertainty band instead of a confident solid bar
        ax.barh([0], [band[1] - band[0]], left=band[0], color=theme.WARNING_WASH, height=0.6,
                edgecolor=theme.WARNING, lw=0.6)
    ax.barh([0], [p], color=color, height=0.6 if not band else 0.25)
    ax.axvline(threshold, color=INK, lw=1, ls=(0, (2, 2)))
    ax.set_xlim(0, 1)
    ax.set_yticks([])
    ax.set_xticks([0, threshold, 1], ["0", f"threshold {threshold:g}", "1"], fontsize=7)
    for s in ("top", "right", "left"):
        ax.spines[s].set_visible(False)


def _positions(ax: Axes, pos: dict[str, Any]) -> None:
    """Training-cell distribution (p5–p95 whiskers, IQR box) per class + this cell's value."""
    stats = []
    for key, lab in (("quantiles_uninfected", "Uninfected"),
                     ("quantiles_parasitized", "Parasitized")):
        q = pos[key]
        stats.append({"label": lab, "whislo": q[0], "q1": q[1], "med": q[2], "q3": q[3],
                      "whishi": q[4], "fliers": []})
    b = ax.bxp(stats, orientation="horizontal", widths=0.5, showfliers=False,
               patch_artist=True, medianprops={"color": INK},
               whiskerprops={"color": MUTED}, capprops={"color": MUTED})
    for patch, c in zip(b["boxes"], (theme.UNINFECTED, theme.PARASITIZED), strict=True):
        patch.set(facecolor=c, alpha=0.18, edgecolor=c)
    if pos["value"] is not None:
        ax.axvline(pos["value"], color=theme.SHELL, lw=1.6)
    ax.set_title(f"{pos['feature']} = {_fmt(pos['value'])}", fontsize=7.5, loc="left",
                 family=theme.MONO)
    ax.tick_params(labelsize=6.5)
    ax.xaxis.set_major_locator(MaxNLocator(5))
    ax.xaxis.set_major_formatter(FuncFormatter(lambda v, _: _fmt(v)))
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)


# ── single analysis ─────────────────────────────────────────────────────────────────────
def _to_pdf(figs: Sequence[Figure], title: str) -> bytes:
    buf = io.BytesIO()
    with PdfPages(buf, metadata={"Title": title, "Creator": "PlasmoLens"}) as pdf:
        for f in figs:
            pdf.savefig(f)
    return buf.getvalue()


def to_png(fig: Figure, dpi: int = 100) -> bytes:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=dpi)
    return buf.getvalue()


def analysis_pdf(a: Analysis, filename: str, meta: dict[str, str],
                 similar_thumbs: Sequence[np.ndarray] | None = None) -> bytes:
    """A4 report of one analysis: decision and why; every step image; similar training cells
    (third page, when the similar-cells index is available)."""
    return _to_pdf(analysis_figures(a, filename, meta, similar_thumbs),
                   f"PlasmoLens analysis — {safe_name(filename)}")


def _similar_page(a: Analysis, thumbs: Sequence[np.ndarray], meta: dict[str, str]) -> Figure:
    sim = a.similar or {}
    fig = Figure(figsize=A4)
    _page(fig, "Most similar training cells", meta, 3)
    text = (f"The {sim['k']} training cells (from a pool of {sim['pool_size']:,}) that most "
            "often fall in the same leaves of the model's trees as this cell (Random Forest "
            f"proximity, 1 = every tree). {sim['n_parasitized']} of the {sim['k']} are "
            f"parasitized. {sim['note']}")
    if sim.get("in_training_pool"):
        text += (" This image itself is one of the training cells, so it appears below "
                 "with proximity 1.00.")
    fig.text(0.07, 0.885, _wrap(text, 110), fontsize=8, color=INK, va="top", linespacing=1.4)
    for i, (it, im) in enumerate(zip(sim["items"], thumbs, strict=True)):
        r, c = divmod(i, 4)
        x, y = 0.07 + c * 0.22, 0.6 - r * 0.3
        _image(fig.add_axes((x, y, 0.19, 0.19)), im)
        icon(fig, it["label"], x, y - 0.024, 0.012, theme.VERDICT[it["label"]])
        fig.text(x + 0.022, y - 0.02, it["label"], fontsize=9, weight="bold",
                 color=theme.VERDICT[it["label"]])
        if it.get("same_image"):
            fig.text(x, y - 0.072, "= the uploaded image", fontsize=7.5, weight="bold",
                     color=INK)
        fig.text(x, y - 0.038, f"proximity {it['proximity']:.2f} · spots {it['n_spots']:.0f}",
                 fontsize=7.5, color=INK)
        _fit_text(fig, x, y - 0.054, f"patient {it['patient_id']}", 0.19, fontsize=7,
                  color=MUTED)
    return fig


def analysis_figures(a: Analysis, filename: str, meta: dict[str, str],
                     similar_thumbs: Sequence[np.ndarray] | None = None) -> list[Figure]:
    meta = {**meta, "date": meta.get("date") or _now()}
    ex = a.explanation
    figs = []
    # page 1 — decision and why (the frosted-label card on the celadon ground)
    fig = Figure(figsize=A4)
    _page(fig, "Single-cell analysis", meta, 1)
    _fit_text(fig, 0.07, 0.905, safe_name(filename), 0.86, fontsize=8, color=MUTED)
    fig.add_artist(Rectangle((0, 0.6), 1, 0.29, transform=fig.transFigure, color=theme.GROUND,
                             lw=0, zorder=-2))
    warn = bool(a.borderline or a.quality)
    _card(fig, 0.07, 0.615, 0.86, 0.265, warn)
    _image(fig.add_axes((0.09, 0.64, 0.3, 0.215)), a.overlay)
    fig.text(0.09, 0.625, "White: cell (eroded mask) · yellow: detected spots", fontsize=6.5,
             color=MUTED)
    x0, y = 0.43, 0.835
    if warn:
        label = "Borderline — check it yourself" if a.borderline else "Check the warnings below"
        icon(fig, "warning", x0, y + 0.004, 0.016, theme.WARNING)
        fig.text(x0 + 0.03, y + 0.012, label, fontsize=8.5, color=theme.WARNING, weight="bold",
                 va="center")
        y -= 0.035
    vc = theme.VERDICT[a.decision]
    icon(fig, a.decision, x0, y - 0.003, 0.026, vc)
    fig.text(x0 + 0.045, y + 0.01, a.decision, fontsize=22, weight="bold", color=vc,
             va="center")
    fig.text(x0, y - 0.03, f"P(parasitized) = {a.probability:.3f} · confidence: "
             f"{ex['confidence']}", fontsize=9, color=INK)
    band = (0.35, 0.65) if a.borderline else None
    _prob_bar(fig.add_axes((x0, y - 0.07, 0.47, 0.02)), a.probability, a.threshold, vc, band)
    fig.text(x0, y - 0.105, "Why", fontsize=8, color=MUTED, weight="bold")
    fig.text(x0, y - 0.115, _lines(ex["reason"]["text"], 62, 5), fontsize=8.5, color=INK,
             va="top", linespacing=1.4)
    other = "uninfected" if a.decision == "Parasitized" else "parasitized"
    y = 0.57
    for title, rows, typical in (
            ("Evidence for the decision", ex["supporting"], a.decision.lower()),
            ("Evidence against it", ex["opposing"], other)):
        fig.text(0.07, y, title, fontsize=10, weight="bold", color=INK)
        y -= 0.022
        if not rows:
            fig.text(0.07, y, "None of the important features points this way.",
                     fontsize=8, color=MUTED)
            y -= 0.03
            continue
        fig.text(0.07, y, "feature", fontsize=7, color=MUTED)
        fig.text(0.37, y, "this cell", fontsize=7, color=MUTED)
        fig.text(0.47, y, f"typical {typical}", fontsize=7, color=MUTED)
        fig.text(0.60, y, "meaning", fontsize=7, color=MUTED)
        y -= 0.018
        for r in rows:
            kw: dict[str, Any] = {"fontsize": 7.5, "va": "top"}
            fig.text(0.07, y, r["feature"], color=INK, family=theme.MONO, **kw)
            fig.text(0.37, y, _fmt(r["value"]), color=INK, **kw)
            fig.text(0.47, y, _fmt(r["median_pred"]), color=MUTED, **kw)
            fig.text(0.60, y, _wrap(r["meaning"], 48), color=INK, linespacing=1.3, **kw)
            y -= 0.018 * max(1, len(textwrap.wrap(r["meaning"], 48)))
        y -= 0.015

    fig.text(0.07, y, "Quality checks", fontsize=10, weight="bold", color=INK)
    y -= 0.022
    if not a.quality:
        fig.text(0.07, y, "No warnings: the image looks like the training cells.",
                 fontsize=8, color=INK)
        y -= 0.02
    for m in a.quality:
        icon(fig, "warning", 0.07, y - 0.011, 0.012, theme.WARNING)
        fig.text(0.093, y, _wrap(m.text, 98), fontsize=8, color=INK, va="top")
        y -= 0.018 * len(textwrap.wrap(m.text, 100)) + 0.006
    fig.text(0.07, max(y - 0.01, 0.06), _wrap(ex["note"], 120), fontsize=6.5, color=MUTED)
    figs.append(fig)

    # page 2 — every pipeline step (RULES §5) + where the cell sits
    fig = Figure(figsize=A4)
    _page(fig, "Pipeline steps and position among training cells", meta, 2)
    panels = step_panels(a.result)
    for i, (name, im) in enumerate(panels):
        r, c = divmod(i, 4)
        _image(fig.add_axes((0.07 + c * 0.22, 0.70 - r * 0.2, 0.19, 0.17)), im, name, 7.5)
    fig.text(0.07, 0.47, "Where this cell sits (training cells: box = middle 50%, whiskers = "
             "5th–95th percentile; line = this cell)", fontsize=8, color=MUTED)
    for i, pos in enumerate(a.positions):
        r, c = divmod(i, 2)
        _positions(fig.add_axes((0.17 + c * 0.44, 0.35 - r * 0.125, 0.31, 0.075)), pos)
    figs.append(fig)
    if a.similar and similar_thumbs:
        figs.append(_similar_page(a, similar_thumbs, meta))
    return figs


def share_card(a: Analysis, meta: dict[str, str]) -> bytes:
    """1200×630 PNG (Open Graph size) with the overlay, the decision and the disclaimer."""
    return to_png(share_card_figure(a, meta), dpi=100)


def share_card_figure(a: Analysis, meta: dict[str, str]) -> Figure:
    fig = Figure(figsize=(12, 6.3), dpi=100, facecolor=theme.GROUND)
    fig.add_artist(Rectangle((0, 0), 0.47, 1, transform=fig.transFigure, color=theme.SHELL,
                             lw=0, zorder=-2))
    _image(fig.add_axes((0.045, 0.1, 0.38, 0.8)), a.overlay)
    ex = a.explanation
    _logo(fig, (0.5, 0.83, 0.05, 0.05 * 12 / 6.3))
    fig.text(0.565, 0.875, "PlasmoLens", fontsize=20, color=theme.SHELL, weight="bold",
             va="center")
    vc = theme.VERDICT[a.decision]
    icon(fig, a.decision, 0.5, 0.635, 0.075, vc)
    fig.text(0.548, 0.672, a.decision, fontsize=40, weight="bold", color=vc, va="center")
    fig.text(0.5, 0.57, f"P(parasitized) {a.probability:.2f} · confidence: {ex['confidence']}",
             fontsize=17, color=INK)
    fig.text(0.5, 0.50, _lines(ex["reason"]["text"], 56, 5), fontsize=13, color=INK, va="top",
             linespacing=1.4)
    if a.quality or a.borderline:
        text = (a.quality[0].text if a.quality else
                "Borderline: the probability is close to the threshold.")
        more = f" (+{len(a.quality) - 1} more)" if len(a.quality) > 1 else ""
        icon(fig, "warning", 0.5, 0.205, 0.035, theme.WARNING)
        fig.text(0.53, 0.238, _lines(text + more, 60, 2), fontsize=11, color=theme.WARNING,
                 va="top", linespacing=1.3, weight="bold")
    fig.text(0.5, 0.05, _wrap(DISCLAIMER, 70) + f"\nmodel {meta['model_sha256'][:12]}",
             fontsize=9, color=MUTED, linespacing=1.4)
    return fig


# ── batches ─────────────────────────────────────────────────────────────────────────────
def batch_pdf(items: Sequence[dict[str, Any]], overlays: Sequence[np.ndarray | None],
              summary: dict[str, Any], meta: dict[str, str]) -> bytes:
    """Summary page, a table of all cells, then a contact sheet of overlays."""
    return _to_pdf(batch_figures(items, overlays, summary, meta), "PlasmoLens batch analysis")


def batch_figures(items: Sequence[dict[str, Any]], overlays: Sequence[np.ndarray | None],
                  summary: dict[str, Any], meta: dict[str, str]) -> list[Figure]:
    meta = {**meta, "date": meta.get("date") or _now()}
    figs: list[Figure] = []
    page = 1
    fig = Figure(figsize=A4)
    _page(fig, "Batch analysis", meta, page)
    s = summary
    fig.text(0.07, 0.87, "Share of parasitized cells", fontsize=9, color=MUTED)
    big = f"{s['parasitemia_pct']:.1f}%" if s["n_cells"] else "—"
    fig.text(0.07, 0.82, big, fontsize=34, weight="bold", color=theme.SHELL)
    if not s["n_cells"]:
        fig.text(0.25, 0.83, "no cell could be analysed", fontsize=10, color=MUTED)
    lo, hi = s["parasitemia_ci95_pct"]
    fig.text(0.07, 0.79, f"95% CI {lo:.1f}–{hi:.1f}%  ·  {s['n_parasitized']} of "
             f"{s['n_cells']} cells", fontsize=10)
    clo, chi = s["corrected_ci95_pct"]
    fig.text(0.07, 0.765, f"Corrected for test sensitivity {s['sensitivity']:.3f} and "
             f"specificity {s['specificity']:.3f}: {s['corrected_parasitemia_pct']:.1f}% "
             f"(≈ {clo:.1f}–{chi:.1f}%)", fontsize=8.5, color=INK)
    rows = [("Cells analysed", s["n_cells"]), ("Parasitized", s["n_parasitized"]),
            ("Uninfected", s["n_uninfected"]), ("Borderline", s["n_borderline"]),
            ("With quality warnings", s["n_unreliable"]),
            ("Files that could not be analysed",
             sum(1 for it in items if not it.get("ok")))]
    y = 0.71
    for k, v in rows:
        fig.text(0.07, y, k, fontsize=9, color=INK)
        fig.text(0.45, y, str(v), fontsize=9, color=INK, ha="right")
        y -= 0.022
    y -= 0.02
    fig.text(0.07, y, "Notes", fontsize=10, weight="bold")
    y -= 0.022
    for n in s["notes"]:
        fig.text(0.07, y, "•  " + _wrap(n["text"], 100), fontsize=8, va="top")
        y -= 0.018 * len(textwrap.wrap(n["text"], 100)) + 0.008
    fig.text(0.07, y - 0.01, _wrap(
        "Parasitemia here is the share of the uploaded single-cell images that the model "
        "classified as parasitized (CDC: parasitized RBCs / total RBCs × 100). It is an "
        "educational estimate, not a clinical count.", 110), fontsize=7.5, color=MUTED,
        va="top")
    figs.append(fig)

    per_page = 38
    for start in range(0, len(items), per_page):
        page += 1
        fig = Figure(figsize=A4)
        _page(fig, "All cells", meta, page)
        cols = [(0.07, "#"), (0.12, "file"), (0.50, "decision"), (0.64, "P(par.)"),
                (0.74, "confidence"), (0.86, "warnings")]
        y = 0.89
        for x, h in cols:
            fig.text(x, y, h, fontsize=7, color=MUTED, weight="bold")
        for it in items[start:start + per_page]:
            y -= 0.021
            r = it.get("result") or {}
            vals = [str(it["index"] + 1), ""]
            if it.get("ok"):
                vals += [r["decision"], f"{r['probability_parasitized']:.3f}",
                         r["explanation"]["confidence"], str(len(r["quality"]) or "")]
            else:
                vals += ["error", "", it["error"]["code"][:22], ""]
            for col, ((x, _), v) in enumerate(zip(cols, vals, strict=True)):
                tc = theme.VERDICT.get(v, INK) if col == 2 else INK
                fig.text(x, y, v, fontsize=7.5, color=tc, weight="bold" if col == 2 else "normal")
            _fit_text(fig, 0.12, y, safe_name(it["filename"]), 0.34, fontsize=7.5, color=INK)
        figs.append(fig)

    thumbs = [(it, im) for it, im in zip(items, overlays, strict=True) if im is not None]
    per_sheet = 42  # 7 rows × 6, clear of the footer
    for start in range(0, len(thumbs), per_sheet):
        page += 1
        fig = Figure(figsize=A4)
        _page(fig, "Cells (overlay: white = cell, yellow = spots)", meta, page)
        for i, (it, im) in enumerate(thumbs[start:start + per_sheet]):
            r, c = divmod(i, 6)
            ax = fig.add_axes((0.07 + c * 0.145, 0.78 - r * 0.105, 0.12, 0.085))
            res = it["result"]
            _image(ax, im, f"{it['index'] + 1}. {res['decision'][:3]} "
                   f"{res['probability_parasitized']:.2f}", 6.5,
                   title_color=theme.VERDICT[res["decision"]])
        figs.append(fig)
    return figs


# ── CSV ─────────────────────────────────────────────────────────────────────────────────
def to_csv(items: Sequence[dict[str, Any]], feature_names: Sequence[str]) -> str:
    """One row per file: decision, probability, explanation codes, warnings, 88 features."""
    head = ["index", "filename", "status", "error_code", "decision", "probability_parasitized",
            "threshold", "borderline", "confidence", "reason_code", "reliable", "warnings",
            "model_sha256", "pipeline_hash", *feature_names]
    out = io.StringIO()
    w = csv.writer(out, lineterminator="\n")
    w.writerow(head)
    for it in items:
        r = it.get("result") or {}
        if it.get("ok"):
            row = [it["index"], it["filename"], "ok", "", r["decision"],
                   r["probability_parasitized"], r["threshold"], r["borderline"],
                   r["explanation"]["confidence"], r["explanation"]["reason"]["code"],
                   r["reliable"], ";".join(m["code"] for m in r["quality"]),
                   r["model_sha256"], r["pipeline_hash"],
                   *[r["features"].get(f) for f in feature_names]]
        else:
            row = [it["index"], it["filename"], "error", it["error"]["code"],
                   *[""] * (len(head) - 4)]
        w.writerow([_csv_safe(v) for v in row])
    return out.getvalue()
