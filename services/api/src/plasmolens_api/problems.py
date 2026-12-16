"""RFC 9457 Problem Details (application/problem+json) for every error.

https://www.rfc-editor.org/rfc/rfc9457.html — members: type (URI), title, status, detail,
instance, plus extension members (here: ``code`` and optional ``errors``).
"""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

PROBLEM_JSON = "application/problem+json"
TYPE_BASE = "https://plasmolens.app/problems/"


class Problem(Exception):
    def __init__(self, status: int, code: str, title: str, detail: str,
                 headers: dict[str, str] | None = None, **extra: Any):
        super().__init__(detail)
        self.status, self.code, self.title, self.detail = status, code, title, detail
        self.headers, self.extra = headers or {}, extra


SECURITY_HEADERS = {"X-Content-Type-Options": "nosniff", "Cache-Control": "no-store"}


def problem_json(path: str, status: int, code: str, title: str, detail: str,
                 headers: dict[str, str] | None = None, **extra: Any) -> JSONResponse:
    body = {"type": TYPE_BASE + code, "title": title, "status": status, "detail": detail,
            "instance": path, "code": code, **extra}
    return JSONResponse(body, status_code=status, media_type=PROBLEM_JSON,
                        headers={**SECURITY_HEADERS, **(headers or {})})


def problem_response(request: Request, status: int, code: str, title: str, detail: str,
                     headers: dict[str, str] | None = None, **extra: Any) -> JSONResponse:
    return problem_json(request.url.path, status, code, title, detail, headers, **extra)


def too_large(limit: int) -> StarletteHTTPException:
    return StarletteHTTPException(413, detail=f"The request must be at most {limit // 1024} kB.")


_STATUS_CODES = {400: "bad-request", 404: "not-found", 405: "method-not-allowed",
                 413: "file-too-large", 429: "rate-limited"}
_TITLES = {400: "Bad request", 404: "Not found", 405: "Method not allowed",
           413: "File too large", 429: "Too many requests"}


def install(app: FastAPI) -> None:
    @app.exception_handler(Problem)
    async def _problem(request: Request, exc: Problem) -> JSONResponse:
        return problem_response(request, exc.status, exc.code, exc.title, exc.detail,
                                exc.headers, **exc.extra)

    @app.exception_handler(RequestValidationError)
    async def _validation(request: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [{"loc": [str(p) for p in e.get("loc", ())], "msg": e.get("msg", "")}
                  for e in exc.errors()]
        return problem_response(request, 422, "validation-error", "Invalid request",
                                "The request is missing a field or has an invalid value.",
                                errors=errors)

    @app.exception_handler(StarletteHTTPException)
    async def _http(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = _STATUS_CODES.get(exc.status_code, f"http-{exc.status_code}")
        title = _TITLES.get(exc.status_code, str(exc.detail))
        return problem_response(request, exc.status_code, code, title,
                                str(exc.detail), headers=getattr(exc, "headers", None))

    @app.exception_handler(Exception)
    async def _unexpected(request: Request, exc: Exception) -> JSONResponse:
        return problem_response(request, 500, "internal-error", "Internal error",
                                "Something went wrong while analysing the image.")
