"""Design tokens and the Matplotlib theme (Phase 6.1)."""

from __future__ import annotations

import importlib.util
import io
import json
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
TOKENS = ROOT / "packages" / "tokens"


def _build():
    spec = importlib.util.spec_from_file_location("tokens_build", TOKENS / "build.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_generated_files_are_up_to_date():
    assert _build().main(["--check"]) == 0, "run: python packages/tokens/build.py"


def test_every_listed_pair_meets_wcag_contrast():
    b = _build()
    rows = b.contrast_report(json.loads((TOKENS / "tokens.json").read_text()))
    assert len(rows) > 60
    bad = [r for r in rows if r[3] < r[4]]
    assert not bad, bad


def test_contrast_formula_known_values():
    b = _build()
    assert b.contrast("#000000", "#FFFFFF") == pytest.approx(21.0)
    assert b.contrast("#777777", "#FFFFFF") == pytest.approx(4.48, abs=0.01)


def test_tokens_follow_dtcg_colour_format():
    t = json.loads((TOKENS / "tokens.json").read_text())
    b = _build()
    n = 0
    units = set()
    for path, tok in b.walk(t):
        if tok["$type"] == "dimension":
            units.add(tok["$value"]["unit"])
        assert "$type" in tok, path
        if tok["$type"] == "color":
            v = tok["$value"]
            assert v["colorSpace"] == "srgb" and re.fullmatch(r"#[0-9A-F]{6}", v["hex"]), path
            b.check_color(path, v)
            n += 1
    assert n > 100
    assert units <= {"px", "rem"}  # DTCG 2025.10 dimension units


def test_platform_sections_are_separate():
    """iOS keeps the HIG ladder and 44 pt targets; Android uses Material 3 (48 dp, Roboto)."""
    t = json.loads((TOKENS / "tokens.json").read_text())
    assert t["ios"]["typography"]["body"]["$value"]["fontSize"] == {"value": 17, "unit": "px"}
    assert t["ios"]["typography"]["body"]["$value"]["fontFamily"] == ["SF Pro"]
    assert t["ios"]["$extensions"]["dev.plasmolens"]["platformUnit"] == "pt"
    assert t["ios"]["minTarget"]["$value"]["value"] == 44
    m3 = t["android"]
    assert m3["minTarget"]["$value"] == {"value": 48, "unit": "px"}  # px = dp (see $extensions)
    assert m3["typography"]["bodyLarge"]["$value"]["fontFamily"][0] == "Roboto"
    assert m3["motion"]["easing"]["emphasizedDecelerate"]["$value"] == [0.05, 0.7, 0.1, 1]
    assert m3["shape"]["extraLarge"]["$value"]["value"] == 28
    for role in ("primary", "onPrimary", "surfaceContainerHigh", "outlineVariant", "scrim"):
        assert role in m3["color"]["light"] and role in m3["color"]["dark"]
    assert "Roboto" not in json.dumps(t["ios"])


def test_css_has_glass_fallbacks():
    css = (TOKENS / "dist" / "tokens.css").read_text()
    for needle in ("prefers-reduced-transparency: reduce", "@supports not",
                   "prefers-contrast: more", "prefers-color-scheme: dark", "--pl-parasitized"):
        assert needle in css


def test_fonts_register_and_embed_as_truetype():
    from matplotlib.figure import Figure

    from plasmolens import theme

    assert set(theme.register_fonts()) == {"Inter", "IBM Plex Mono"}
    theme.apply()
    fig = Figure(figsize=(2, 1))
    fig.text(0.1, 0.5, "PlasmoLens 0.9662", family=theme.SANS)
    fig.text(0.1, 0.2, "spot_area_ratio", family=theme.MONO)
    buf = io.BytesIO()
    fig.savefig(buf, format="pdf")
    pdf = buf.getvalue()
    assert b"/FontFile2" in pdf  # TrueType (Type 42) embedding
    assert b"Inter" in pdf and b"IBMPlexMono" in pdf
    assert b"DejaVu" not in pdf


def test_theme_matches_tokens():
    from plasmolens import theme

    t = json.loads((TOKENS / "tokens.json").read_text())
    light = {k: v["$value"]["hex"] for k, v in t["color"]["light"].items()
             if isinstance(v, dict) and "$value" in v}
    assert theme.PARASITIZED == light["parasitized"] and theme.UNINFECTED == light["uninfected"]
    assert theme.SHELL == light["shell"] and theme.SPECIMEN == "#000000"
    assert theme.logo().shape == (256, 256, 4)
