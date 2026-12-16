"""Batch summary: share of parasitized cells ("parasitemia") among a set of analysed cells.

Thin-film parasitemia is (parasitized RBCs / total RBCs) × 100, counted over 500–2,000 RBCs
(CDC DPDx, https://www.cdc.gov/dpdx/diagnosticprocedures/blood/microexam.html; WHO MM-SOP-08/09,
https://www.who.int/publications/i/item/HTM-GMP-MM-SOP-08). Here the "count" comes from our
classifier, so we report:

* the apparent share with a Wilson 95% interval (Wilson 1927, JASA 22(158):209–212,
  doi:10.1080/01621459.1927.10502953; recommended over Wald by Brown, Cai & DasGupta 2001,
  Statistical Science 16(2):101–133, doi:10.1214/ss/1009213286, and by Agresti & Coull 1998,
  The American Statistician 52(2):119–126, doi:10.1080/00031305.1998.10480550);
* a Rogan–Gladen estimate corrected for the model's test sensitivity/specificity
  (Rogan & Gladen 1978, Am J Epidemiol 107(1):71–76, https://pubmed.ncbi.nlm.nih.gov/623091/),
  clipped to [0, 1]; its interval maps the Wilson bounds through the same correction and
  ignores the uncertainty of sensitivity/specificity themselves (stated in ``notes``).

This is an educational estimate from single-cell images, not a clinical parasite count.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from typing import Any

MIN_CELLS_CDC = 500  # CDC: count at least 500 RBCs (2,000 when parasitemia is low)


def wilson(k: int, n: int, z: float = 1.959964) -> tuple[float, float]:
    """Wilson score interval for k successes in n trials."""
    if n == 0:
        return 0.0, 1.0
    p = k / n
    den = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / den
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den
    return max(0.0, centre - half), min(1.0, centre + half)


def rogan_gladen(p: float, sensitivity: float, specificity: float) -> float:
    """True prevalence from an apparent one: (p + Sp − 1) / (Se + Sp − 1), clipped to [0, 1]."""
    j = sensitivity + specificity - 1
    if j <= 0:
        raise ValueError("Youden's J must be positive (sensitivity + specificity > 1)")
    return min(1.0, max(0.0, (p + specificity - 1) / j))


def summarise(decisions: Sequence[str], reliable: Sequence[bool], borderline: Sequence[bool],
              sensitivity: float, specificity: float) -> dict[str, Any]:
    """Counts, apparent and corrected parasitemia (%) with 95% intervals, and caveat codes."""
    n = len(decisions)
    k = sum(d == "Parasitized" for d in decisions)
    lo, hi = wilson(k, n)
    p = k / n if n else 0.0
    notes = []
    if n < MIN_CELLS_CDC:
        notes.append({"code": "few_cells", "params": {"n": n, "recommended": MIN_CELLS_CDC},
                      "text": f"Only {n} cells; clinical thin-film counts use at least "
                              f"{MIN_CELLS_CDC} red blood cells, so the interval is wide."})
    n_unrel = sum(not r for r in reliable)
    if n_unrel:
        notes.append({"code": "unreliable_included", "params": {"n": n_unrel},
                      "text": f"{n_unrel} cell(s) had quality warnings; their decisions are "
                              "less reliable but are included in the counts."})
    notes.append({"code": "corrected_interval_approx", "params": {},
                  "text": "The corrected interval applies the sensitivity/specificity "
                          "correction to the Wilson bounds and ignores the uncertainty of "
                          "sensitivity and specificity themselves."})
    pct = lambda x: round(100 * x, 2)
    return {
        "n_cells": n,
        "n_parasitized": k,
        "n_uninfected": n - k,
        "n_borderline": sum(bool(b) for b in borderline),
        "n_unreliable": n_unrel,
        "parasitemia_pct": pct(p),
        "parasitemia_ci95_pct": [pct(lo), pct(hi)],
        "corrected_parasitemia_pct": pct(rogan_gladen(p, sensitivity, specificity)) if n else 0.0,
        "corrected_ci95_pct": [pct(rogan_gladen(lo, sensitivity, specificity)),
                               pct(rogan_gladen(hi, sensitivity, specificity))],
        "sensitivity": sensitivity,
        "specificity": specificity,
        "notes": notes,
    }
