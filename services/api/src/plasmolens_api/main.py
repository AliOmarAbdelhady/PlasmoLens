"""FastAPI app: ``/api/v1/health``, ``/api/v1/model``, ``POST /api/v1/analyses``.

Run: ``uv run uvicorn plasmolens_api.main:app``. The OpenAPI contract is exported to
``services/api/openapi.json`` (``python -m plasmolens_api.export_openapi``).
"""

from __future__ import annotations

import json
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from typing import Annotated, Any, Literal

import cv2
import numpy as np
from fastapi import FastAPI, File, Query, Request, Response, UploadFile
from fastapi import Path as PathParam
from fastapi.middleware.cors import CORSMiddleware

from plasmolens import export
from plasmolens_api import __version__, problems
from plasmolens_api.bodylimit import BodyLimitMiddleware
from plasmolens_api.cards import router as cards_router
from plasmolens_api.compare import router as compare_router
from plasmolens_api.gateway import Gateway
from plasmolens_api.inspections import Inspection, Tool, inspect_image
from plasmolens_api.optics import router as optics_router
from plasmolens_api.problems import Problem
from plasmolens_api.ratelimit import RateLimiter, client_ip
from plasmolens_api.rooms import router as rooms_router
from plasmolens_api.schemas import AnalysisResult, BatchResult, Health, ModelInfo
from plasmolens_api.schemas import Problem as ProblemModel
from plasmolens_api.service import Entry, InferenceService
from plasmolens_api.settings import Settings
from plasmolens_api.uploads import decode

_DESCRIPTIONS = {400: "Bad request", 413: "File or image too large", 415: "Unsupported type",
                 422: "Invalid request or undecodable image", 429: "Rate limited",
                 500: "Internal error"}


def _errors(*codes: int) -> dict[int | str, dict[str, Any]]:
    # model= registers the Problem schema; _problem_openapi() moves it to problem+json
    return {c: {"model": ProblemModel, "description": _DESCRIPTIONS[c]} for c in codes}


BINARY = {"type": "string", "format": "binary"}


def _stamp() -> str:
    return datetime.now(UTC).strftime("%Y%m%d-%H%M%S")


def _problem_openapi(app: FastAPI) -> None:
    """Errors are served as application/problem+json only (RFC 9457) — say so in the contract."""
    original = app.openapi

    def openapi() -> dict[str, Any]:
        if app.openapi_schema:
            return app.openapi_schema
        schema = original()
        ref = {"$ref": "#/components/schemas/Problem"}
        for path in schema["paths"].values():
            for op in path.values():
                for status, resp in op.get("responses", {}).items():
                    if status[0] in "45":
                        resp["content"] = {"application/problem+json": {"schema": ref}}
        app.openapi_schema = schema
        return schema

    app.openapi = openapi  # type: ignore[method-assign]


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        svc = InferenceService(settings.models_dir, settings.inference_mode, settings.workers)
        app.state.service = svc
        try:
            yield
        finally:
            svc.close()

    app = FastAPI(
        title="PlasmoLens API", version=__version__, lifespan=lifespan,
        description="Classical image processing + scikit-learn malaria cell classifier. "
                    "Research / education only — not a medical device.",
    )
    app.state.settings = settings
    app.state.limiter = RateLimiter(settings.rate_limit_per_minute)
    app.include_router(compare_router)
    app.include_router(cards_router)
    app.state.rooms = {}
    app.include_router(rooms_router)
    app.include_router(optics_router)
    problems.install(app)
    _problem_openapi(app)
    if settings.cors_origins:
        app.add_middleware(CORSMiddleware, allow_origins=list(settings.cors_origins),
                           allow_methods=["GET", "POST"], allow_headers=["*"])

    @app.middleware("http")
    async def security_headers(request: Request, call_next: Any) -> Any:
        response = await call_next(request)
        for k, v in problems.SECURITY_HEADERS.items():
            response.headers.setdefault(k, v)
        return response

    # outermost: bound the whole request (multipart overhead included) before parsing
    batch_limit = settings.batch_max_bytes + 64 * 1024
    app.add_middleware(BodyLimitMiddleware, limit=settings.max_upload_bytes + 64 * 1024,
                       prefix_limits={"/api/v1/batches": batch_limit,
                                      "/api/v1/exports": batch_limit})

    if secret := os.environ.get("PROXY_SECRET"):
        app.add_middleware(Gateway, secret=secret)

    async def read_one(request: Request, file: UploadFile, cost: int = 1) -> np.ndarray:
        request.app.state.limiter.hit(client_ip(request, settings), cost=cost)
        data = await file.read(settings.max_upload_bytes + 1)
        return decode(data, settings)

    async def read_many(request: Request, files: list[UploadFile]) -> list[Entry]:
        if len(files) > settings.batch_max_files:
            raise Problem(422, "too-many-files", "Too many files",
                          f"A batch may contain at most {settings.batch_max_files} images.",
                          max_files=settings.batch_max_files)
        request.app.state.limiter.hit(client_ip(request, settings), cost=len(files))
        entries: list[Entry] = []
        for f in files:
            name = export.safe_name(f.filename)
            try:
                entries.append((name, decode(await f.read(settings.max_upload_bytes + 1),
                                             settings)))
            except Problem as p:  # one bad file does not fail the batch
                entries.append((name, {"status": p.status, "code": p.code, "title": p.title,
                                       "detail": p.detail}))
        return entries

    def attachment(content: bytes, media_type: str, name: str) -> Response:
        return Response(content, media_type=media_type,
                        headers={"Content-Disposition": f'attachment; filename="{name}"'})

    @app.get("/api/v1/health", response_model=Health, responses=_errors(500), tags=["meta"])
    def health(request: Request) -> dict[str, Any]:
        svc: InferenceService = request.app.state.service
        return {"status": "ok", "version": __version__,
                "model_sha256": svc.analyzer.model_sha256,
                "pipeline_hash": svc.analyzer.pipeline_hash,
                "inference_mode": svc.mode,
                "similar_cells": svc.analyzer.similar is not None}

    # https://docs.opencv.org/4.12.0/d2/dbb/classcv_1_1QRCodeEncoder.html — encode text.
    # https://docs.expo.dev/linking/into-your-app/ — app scheme links directly to the lobby.
    @app.get("/api/v1/invite/{code}.png", response_class=Response, tags=["teaching"],
             responses={200: {"content": {"image/png": {"schema": {"type": "string",
                         "format": "binary"}}}}, **_errors(422, 429, 500)})
    def invite(request: Request, code: Annotated[str, PathParam(pattern=r"^[0-9]{6}$")]) -> Response:
        request.app.state.limiter.hit(client_ip(request, settings))
        qr = cv2.QRCodeEncoder.create().encode(f"plasmolens:///tool/live?code={code}")
        image = np.pad(qr, 4, constant_values=255).repeat(10, axis=0).repeat(10, axis=1)
        ok, encoded = cv2.imencode(".png", image)
        if not ok:
            raise RuntimeError("Invitation encoding failed")
        return Response(encoded.tobytes(), media_type="image/png")

    @app.get("/api/v1/model", response_model=ModelInfo, responses=_errors(500), tags=["meta"],
             summary="Model card, test metrics, model comparison and feature table")
    def model(request: Request) -> dict[str, Any]:
        return request.app.state.service.info

    @app.post("/api/v1/analyses", response_model=AnalysisResult,
              responses=_errors(400, 413, 415, 422, 429, 500),
              tags=["analysis"], summary="Analyse one single-cell image")
    async def analyse(
        request: Request,
        file: Annotated[UploadFile, File(description="PNG, JPEG or WebP of one cell")],
        include_images: Annotated[bool, Query(description="Return step images")] = True,
    ) -> dict[str, Any]:
        img = await read_one(request, file)
        return await request.app.state.service.analyse(img, include_images)

    @app.post("/api/v1/inspections", response_model=Inspection,
              responses=_errors(400, 413, 415, 422, 429, 500),
              tags=["analysis"], summary="Inspect a cell with the frozen pipeline")
    async def inspect_cell(
        request: Request, file: Annotated[UploadFile, File()], tool: Tool,
        level: Annotated[int, Query(ge=1, le=3)] = 2,
    ) -> Inspection:
        img = await read_one(request, file, cost=5 if tool in ("stress", "audit") else 1)
        svc: InferenceService = request.app.state.service
        return await svc._run(inspect_image, settings.models_dir, img, tool, level)

    @app.post("/api/v1/analyses/report", response_class=Response,
              responses={200: {"content": {"application/pdf": {"schema": BINARY}},
                               "description": "A4 PDF: 2 pages, plus a 3rd with similar training cells when the index is loaded"},
                         **_errors(400, 413, 415, 422, 429, 500)},
              tags=["export"], summary="PDF report of one analysis")
    async def analysis_report(
        request: Request,
        file: Annotated[UploadFile, File(description="PNG, JPEG or WebP of one cell")],
    ) -> Response:
        img = await read_one(request, file)
        name = export.safe_name(file.filename)
        pdf = await request.app.state.service.single_export(img, name, "pdf")
        return attachment(pdf, "application/pdf", f"plasmolens-{_stamp()}.pdf")

    @app.post("/api/v1/analyses/share-card", response_class=Response,
              responses={200: {"content": {"image/png": {"schema": BINARY}},
                               "description": "1200×630 PNG"},
                         **_errors(400, 413, 415, 422, 429, 500)},
              tags=["export"], summary="Share card image of one analysis")
    async def share_card(
        request: Request,
        file: Annotated[UploadFile, File(description="PNG, JPEG or WebP of one cell")],
    ) -> Response:
        img = await read_one(request, file)
        png = await request.app.state.service.single_export(img, "", "png")
        return attachment(png, "image/png", f"plasmolens-{_stamp()}.png")

    @app.post("/api/v1/batches", response_model=BatchResult,
              responses=_errors(400, 413, 422, 429, 500), tags=["analysis"],
              summary="Analyse many cells + parasitemia summary")
    async def batches(
        request: Request,
        files: Annotated[list[UploadFile], File(description="Up to BATCH_MAX_FILES images")],
        include_images: Annotated[bool, Query(description="Return step images")] = False,
    ) -> dict[str, Any]:
        entries = await read_many(request, files)
        return await request.app.state.service.batch(entries, include_images)

    @app.post("/api/v1/exports", response_class=Response,
              responses={200: {"content": {"text/csv": {"schema": BINARY},
                                           "application/json": {"schema": {
                                               "$ref": "#/components/schemas/BatchResult"}},
                                           "application/pdf": {"schema": BINARY}},
                               "description": "Downloadable export file"},
                         **_errors(400, 413, 422, 429, 500)},
              tags=["export"], summary="Analyse cells and download CSV, JSON or PDF")
    async def exports(
        request: Request,
        files: Annotated[list[UploadFile], File(description="Up to BATCH_MAX_FILES images")],
        format: Annotated[Literal["csv", "json", "pdf"], Query()] = "csv",
    ) -> Response:
        entries = await read_many(request, files)
        svc = request.app.state.service
        if format == "json":
            out = await svc.batch(entries, False)
            body = json.dumps(BatchResult.model_validate(out).model_dump(mode="json"),
                              indent=2).encode()
            return attachment(body, "application/json", f"plasmolens-{_stamp()}.json")
        out = await svc.batch(entries, False, format)
        media = "text/csv; charset=utf-8" if format == "csv" else "application/pdf"
        return attachment(out["export"], media, f"plasmolens-{_stamp()}.{format}")

    return app


app = create_app()


def run() -> None:  # pragma: no cover
    import uvicorn

    uvicorn.run("plasmolens_api.main:app", host="0.0.0.0", port=8000)


__all__ = ["Problem", "app", "create_app"]
