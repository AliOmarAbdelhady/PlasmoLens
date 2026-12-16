"""Only accept the configured Pages gateway when deployed behind it.
https://fastapi.tiangolo.com/advanced/middleware/ — add ASGI middleware.
https://www.starlette.io/middleware/ — handle HTTP and WebSocket scopes together.
"""

from secrets import compare_digest

from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send


class Gateway:
    def __init__(self, app: ASGIApp, secret: str):
        self.app = app
        self.secret = secret.encode()

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] in {"http", "websocket"}:
            header = Headers(scope=scope).get("x-proxy-secret", "")
            if not compare_digest(header.encode(), self.secret):
                if scope["type"] == "websocket":
                    await send({"type": "websocket.close", "code": 1008})
                else:
                    await JSONResponse({"detail": "Forbidden"}, 403)(scope, receive, send)
                return
        await self.app(scope, receive, send)
