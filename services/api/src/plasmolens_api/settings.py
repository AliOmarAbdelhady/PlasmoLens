"""Runtime settings from environment variables (12-factor; no secrets needed in v1)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]


def _int(name: str, default: int) -> int:
    return int(os.environ.get(name, default))


@dataclass(frozen=True)
class Settings:
    models_dir: Path = field(default_factory=lambda: Path(
        os.environ.get("PLASMOLENS_MODELS_DIR", ROOT / "ml/outputs/models")))
    # in-process (free tier, 1 CPU) or a process pool of workers
    inference_mode: str = field(default_factory=lambda: os.environ.get("INFERENCE_MODE", "inprocess"))
    workers: int = field(default_factory=lambda: _int("INFERENCE_WORKERS", 2))
    max_upload_bytes: int = field(default_factory=lambda: _int("MAX_UPLOAD_BYTES", 5 * 1024 * 1024))
    max_side: int = field(default_factory=lambda: _int("MAX_IMAGE_SIDE", 2048))
    max_pixels: int = field(default_factory=lambda: _int("MAX_IMAGE_PIXELS", 4 * 1024 * 1024))
    batch_max_files: int = field(default_factory=lambda: _int("BATCH_MAX_FILES", 100))
    # whole multipart body of a batch / export request (dataset cells are ~10–30 kB each)
    batch_max_bytes: int = field(default_factory=lambda: _int("BATCH_MAX_BYTES", 20 * 1024 * 1024))
    # images per minute per address; must be >= BATCH_MAX_FILES or large batches never pass
    rate_limit_per_minute: int = field(default_factory=lambda: _int("RATE_LIMIT_PER_MINUTE", 200))
    # Header holding the client IP set by a TRUSTED proxy (e.g. cf-connecting-ip). Empty = use
    # the socket address. Never set it when clients can reach the app directly.
    client_ip_header: str = field(
        default_factory=lambda: os.environ.get("CLIENT_IP_HEADER", "").strip().lower())
    cors_origins: tuple[str, ...] = field(default_factory=lambda: tuple(
        o for o in os.environ.get("CORS_ORIGINS", "").split(",") if o))

    def __post_init__(self) -> None:
        if self.batch_max_files > self.rate_limit_per_minute:
            raise ValueError(
                f"BATCH_MAX_FILES ({self.batch_max_files}) must not exceed RATE_LIMIT_PER_MINUTE "
                f"({self.rate_limit_per_minute}): such batches could never be accepted")
