"""Property-based API fuzzing from the committed OpenAPI contract (Schemathesis).

Every operation gets generated requests (valid and invalid); the response must not be a server
error, must match the documented status codes, content types and schemas (incl. RFC 9457
problem+json for errors). Schemathesis is approved as a dev tool (docs/debate/backend/VERDICT.md
§3). Docs: https://schemathesis.readthedocs.io/
"""

import schemathesis
from fastapi.testclient import TestClient
from hypothesis import HealthCheck, settings

from plasmolens_api.main import create_app
from plasmolens_api.settings import Settings

app = create_app(Settings(rate_limit_per_minute=100_000, batch_max_files=10))
_client = TestClient(app)
_client.__enter__()  # run the lifespan once (loads the frozen model) for the whole module

schema = schemathesis.openapi.from_asgi("/openapi.json", app)


@schema.parametrize()
@settings(max_examples=60, deadline=None, suppress_health_check=list(HealthCheck))
def test_api_conforms_to_contract(case):
    # positive_data_acceptance is excluded on purpose: the contract can only say "a binary
    # file"; whether it is a decodable cell image is decided by its content (signature, size,
    # pixels), so schema-valid bytes are legitimately rejected with documented 413/415/422.
    case.call_and_validate(excluded_checks=[schemathesis.checks.positive_data_acceptance])
