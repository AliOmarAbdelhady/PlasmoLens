"""Pure-ASGI request body cap that answers with RFC 9457 problem+json.

Checks ``Content-Length`` first (reject before reading), then counts streamed chunks (chunked
uploads without a length). When a stream goes over the limit, the body is cut off, whatever the
app answers is discarded, and a 413 problem is sent instead (exceptions raised inside
``receive`` would be wrapped by the multipart parser into a generic 400).
"""

from __future__ import annotations

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from plasmolens_api.problems import problem_json, too_large


class BodyLimitMiddleware:
    def __init__(self, app: ASGIApp, limit: int, prefix_limits: dict[str, int] | None = None):
        self.app, self.default = app, limit
        self.prefix_limits = prefix_limits or {}

    def limit_for(self, path: str) -> int:
        for prefix, lim in self.prefix_limits.items():
            if path.startswith(prefix):
                return lim
        return self.default

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        limit = self.limit_for(scope["path"])
        length = dict(scope.get("headers", [])).get(b"content-length")
        if length is not None:
            try:
                n = int(length)
            except ValueError:
                n = -1
            if n < 0 or n > limit:
                exc = too_large(limit)
                await problem_json(scope["path"], 413, "file-too-large", "File too large",
                                   str(exc.detail), {"Connection": "close"})(scope, receive, send)
                return
        seen, over, started = 0, False, False

        async def limited() -> Message:
            nonlocal seen, over
            if over:
                return {"type": "http.disconnect"}
            msg = await receive()
            if msg["type"] == "http.request":
                seen += len(msg.get("body", b""))
                if seen > limit:
                    over = True
                    return {"type": "http.request", "body": b"", "more_body": False}
            return msg

        async def guarded(msg: Message) -> None:
            nonlocal started
            if over and not started:
                return  # drop the app's answer to a truncated body
            started = started or msg["type"] == "http.response.start"
            await send(msg)

        await self.app(scope, limited, guarded)
        if over and not started:
            exc = too_large(limit)
            await problem_json(scope["path"], 413, "file-too-large", "File too large",
                               str(exc.detail), {"Connection": "close"})(scope, receive, send)
