#!/bin/sh
# Rebuild everything. Run from the repo root: sh claude-banner/src/export.sh
set -e
uv run --no-sync python claude-banner/src/logos.py
uv run --no-sync python claude-banner/src/assets.py
node claude-banner/src/banner.mjs
cd claude-banner/output
pdftoppm -r 300 -png -singlefile PlasmoLens-A1-banner.pdf PlasmoLens-A1-banner-300dpi
pdftoppm -r 72 -png -singlefile PlasmoLens-A1-banner.pdf preview
