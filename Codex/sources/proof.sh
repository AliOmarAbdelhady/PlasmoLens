set -e
export MPLCONFIGDIR="$PWD/work/mpl" PYTHONDONTWRITEBYTECODE=1
../.venv/bin/python sources/poster.py draft
pdftoppm -scale-to 1800 -png -singlefile work/draft.pdf work/draft
