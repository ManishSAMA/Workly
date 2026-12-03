# Adding an endpoint

Doc first → schema → service → router → tests → regenerate types (API §28.3).

1. Make sure the endpoint is in the API Design document (path, request, response, errors, rate limit).
2. `schemas.py`: request model (with one example in `json_schema_extra`) and response projection.
3. `service.py`: the use case. Raise `AppError` subclasses with the documented codes.
4. `router.py`: declare `summary`, `description` (requirement IDs), `response_model`, `responses={…}`,
   and dependencies in the fixed order: rate limit → auth → capability → idempotency.
5. Tests: `test_api.py` (status codes, error codes) and `test_authz.py` (who may call it).
6. `make openapi && make types`, then use the generated types in the frontend feature's `api.ts`.
