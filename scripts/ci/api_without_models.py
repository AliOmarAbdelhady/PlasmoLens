"""Run from the repository root with uv run --frozen python scripts/ci/api_without_models.py.

https://docs.pytest.org/en/stable/how-to/usage.html#calling-pytest-from-python-code
confirms pytest.main accepts specific node IDs and returns the process exit code.
https://docs.python.org/3/library/unittest.mock.html#where-to-patch
confirms scoped patching at the module where each name is looked up.
"""

import os
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import pytest

TESTS = Path(__file__).resolve().parents[2] / "services/api/tests"

# Include whole suites where possible. In mixed files, explicitly select tests that
# complete before inference. A renamed or deleted node fails collection.
NODES = (
    "test_rooms.py",
    "test_gateway.py",
    "test_cards.py",
    "test_invite.py",
    "test_ratelimit.py",
    "test_uploads.py",
    "test_api.py::test_openapi_file_is_up_to_date",
    "test_api.py::test_openapi_errors_use_problem_schema",
    "test_api.py::test_bad_uploads_are_rejected",
    "test_api.py::test_missing_file_is_validation_problem",
    "test_api.py::test_unknown_route_is_problem",
    "test_api.py::test_oversized_file_is_413_problem",
    "test_api.py::test_streamed_body_without_length_is_capped",
    "test_api.py::test_decoder_bomb_webp_is_413_not_500",
    "test_api.py::test_padded_jpeg_bomb_is_413",
    "test_api.py::test_huge_dimensions_rejected_from_header",
    "test_api.py::test_security_headers",
    "test_api.py::test_bad_inference_mode_fails_fast",
    "test_batch_api.py::test_batch_file_count_limit",
    "test_batch_api.py::test_bad_single_export_is_problem",
    "test_batch_api.py::test_batch_body_limit_is_separate",
    "test_batch_api.py::test_settings_refuse_batches_larger_than_rate_budget",
)


@dataclass(frozen=True)
class HealthMetadata:
    model_sha256: str = "ci"
    pipeline_hash: str = "ci"
    similar: None = None


def main() -> int:
    # Settings reads this default at import time. Never fall back to local artifacts.
    with (
        TemporaryDirectory() as empty,
        patch.dict(os.environ, PLASMOLENS_MODELS_DIR=empty, INFERENCE_MODE="inprocess"),
    ):
        from plasmolens_api import service

        # Keep the real lifespan, routes, middleware, and TestClient fixtures. Only
        # health metadata is synthetic. The room suite supplies its own invented cases.
        metadata = HealthMetadata()
        with (
            patch.object(service, "get_analyzer", return_value=metadata),
            patch.object(service.InferenceService, "model_info", return_value={}),
            patch.object(
                service.InferenceService,
                "_run",
                side_effect=AssertionError("Model-free tests cannot run inference"),
            ) as inference,
        ):
            result = pytest.main(
                [
                    "-q",
                    "--disable-plugin-autoload",
                    str(Path(__file__).with_name("check_missing_assets.py")),
                ]
                + [str(TESTS / node) for node in NODES]
            )
            inference.assert_not_called()
            return result


if __name__ == "__main__":
    raise SystemExit(main())
