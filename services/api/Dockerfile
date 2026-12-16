# PlasmoLens API image — build from the repository root:
#   docker build -f services/api/Dockerfile -t plasmolens-api .
# Model artefacts (model.joblib, similar.npz) are git-ignored and must exist locally
# (see services/api/README.md). The dataset itself is never copied (.dockerignore, RULES §4).
#
# Sources: uv Docker guide https://docs.astral.sh/uv/guides/integration/docker/ (two-step
# cached sync, --frozen, --no-editable, UV_COMPILE_BYTECODE); Docker build best practices
# https://docs.docker.com/build/building/best-practices/ (multi-stage, pinned bases);
# Render https://render.com/docs/web-services (bind 0.0.0.0 on $PORT, default 10000).

ARG PYTHON_IMAGE=python:3.12.12-slim-bookworm

FROM ghcr.io/astral-sh/uv:0.13.10 AS uv

FROM ${PYTHON_IMAGE} AS build
COPY --from=uv /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
# 1) third-party dependencies only (cached layer while the lock file is unchanged)
COPY pyproject.toml uv.lock ./
COPY ml/pyproject.toml ml/pyproject.toml
COPY services/api/pyproject.toml services/api/pyproject.toml
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-install-workspace
# 2) our two packages, installed non-editable so the runtime needs no source tree
COPY ml/src ml/src
COPY services/api/src services/api/src
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-editable

FROM ${PYTHON_IMAGE} AS runtime
RUN groupadd --system app && useradd --system --gid app --home-dir /app --no-create-home app
WORKDIR /app
COPY --from=build --chown=app:app /app/.venv /app/.venv
COPY --chown=app:app ml/outputs/models/ /app/ml/outputs/models/
COPY --chown=app:app ml/outputs/results/ /app/ml/outputs/results/
ENV PATH=/app/.venv/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    PLASMOLENS_MODELS_DIR=/app/ml/outputs/models \
    MPLCONFIGDIR=/tmp/matplotlib \
    MPLBACKEND=Agg \
    PORT=8000 \
    KEEP_ALIVE_SECONDS=65
USER app
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["python", "-c", "import os, urllib.request; urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{os.environ[\"PORT\"]}/api/v1/health', headers={'X-Proxy-Secret':os.environ.get('PROXY_SECRET','')}), timeout=4)"]
# exec so uvicorn is PID 1 and receives SIGTERM; $PORT is set by Render (default 10000).
# Keep-alive longer than the proxy's idle timeout, so the proxy never reuses a connection the
# app has just closed (uvicorn's default is 5 s).
CMD ["sh", "-c", "exec uvicorn plasmolens_api.main:app --host 0.0.0.0 --port \"$PORT\" --no-server-header --timeout-keep-alive \"$KEEP_ALIVE_SECONDS\""]
