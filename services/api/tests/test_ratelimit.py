import pytest
from starlette.requests import Request

from plasmolens_api.problems import Problem
from plasmolens_api.ratelimit import RateLimiter, client_ip
from plasmolens_api.settings import Settings


def test_memory_is_bounded_and_lru():
    rl = RateLimiter(per_minute=5, max_clients=100)
    for i in range(1_000):
        rl.hit(f"10.0.{i // 256}.{i % 256}")
    assert len(rl) == 100


def test_limit_and_retry_after():
    rl = RateLimiter(per_minute=2)
    rl.hit("a")
    rl.hit("a")
    with pytest.raises(Problem) as e:
        rl.hit("a")
    assert e.value.status == 429 and int(e.value.headers["Retry-After"]) >= 1
    rl.hit("b")  # other clients unaffected


def _req(headers: dict[str, str]) -> Request:
    return Request({"type": "http", "client": ("1.2.3.4", 1), "path": "/",
                    "headers": [(k.encode(), v.encode()) for k, v in headers.items()]})


def test_client_ip_ignores_headers_unless_configured():
    r = _req({"x-forwarded-for": "6.6.6.6", "cf-connecting-ip": "7.7.7.7"})
    assert client_ip(r, Settings(client_ip_header="")) == "1.2.3.4"
    assert client_ip(r, Settings(client_ip_header="cf-connecting-ip")) == "7.7.7.7"


def test_forwarded_for_uses_rightmost_hop():
    r = _req({"x-forwarded-for": "6.6.6.6, 9.9.9.9"})  # client-spoofed left, proxy-added right
    assert client_ip(r, Settings(client_ip_header="x-forwarded-for")) == "9.9.9.9"
