# Contributing to Workly

## Branches and commits (Folder Structure §14.7)

- Branch names: `feat/<req-id>-short-name`, `fix/<short-name>`, `docs/<short-name>`, `chore/<short-name>`.
  Example: `feat/HIRE-007-final-opening-lock`.
- Commit and PR titles include the requirement ID when there is one.

## Before you push

```bash
make lint        # ruff, eslint, tsc
make test-api    # pytest
make test-web    # vitest
```
Optional: `pip install pre-commit && pre-commit install` runs the same checks on every commit.

## Definition of Done (per feature)

1. The endpoint is documented in the API Design document first.
2. Backend: domain rules, service, router, tests (`test_domain`, `test_service`, `test_api`, `test_authz`).
3. `make openapi && make types` run and committed.
4. Frontend: feature screen replaces its placeholder, works at 360 px and 1440 px, all text in `en.json` and `hi.json`.
5. Reduced motion checked for any new animation.
6. PR template checklist complete.

## Comments

Follow Folder Structure §15: every module, file and public function says what it does and why;
no commented-out code; no TODO without an issue number.
