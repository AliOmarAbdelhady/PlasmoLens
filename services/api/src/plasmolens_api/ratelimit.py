"""Per-IP sliding-window rate limit (in memory; one instance on the free tier).

The gateway (Cloudflare / proxy) also limits per IP; this is defence in depth. With several
instances a shared store would be needed — v1 is a single stateless instance (DECISIONS.md).
Memory is bounded: at most ``max_clients`` addresses are tracked (least recently seen evicted).
"""

from __future__ import annotations

import math
import threading
import time
from collections import OrderedDict, deque

from fastapi import Request

from plasmolens_api.problems import Problem
from plasmolens_api.settings import Settings


class RateLimiter:
    def __init__(self, per_minute: int, window: float = 60.0, max_clients: int = 10_000):
        self.per_minute, self.window, self.max_clients = per_minute, window, max_clients
        self._hits: OrderedDict[str, deque[float]] = OrderedDict()
        self._lock = threading.Lock()

    def hit(self, key: str, cost: int = 1) -> None:
        now = time.monotonic()
        with self._lock:
            q = self._hits.get(key)
            if q is None:
                q = self._hits[key] = deque()
                while len(self._hits) > self.max_clients:
                    self._hits.popitem(last=False)  # O(1): least recently seen client
            else:
                self._hits.move_to_end(key)
            while q and now - q[0] >= self.window:
                q.popleft()
            if len(q) + cost > self.per_minute:
                retry = max(1, math.ceil(self.window - (now - q[0]))) if q else 1
                raise Problem(429, "rate-limited", "Too many requests",
                              f"Limit is {self.per_minute} images per minute per address.",
                              headers={"Retry-After": str(retry)}, retry_after=retry)
            q.extend([now] * cost)

    def __len__(self) -> int:
        return len(self._hits)


def client_ip(request: Request, settings: Settings) -> str:
    """Client address. A proxy header is used only when configured (CLIENT_IP_HEADER).

    ``cf-connecting-ip`` (set by Cloudflare, overwritten on every request) is preferred; for
    ``x-forwarded-for`` the RIGHTMOST entry is used — the one appended by our trusted proxy —
    because clients can put anything on the left.
    """
    name = settings.client_ip_header
    if name:
        value = request.headers.get(name)
        if value:
            return value.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"
