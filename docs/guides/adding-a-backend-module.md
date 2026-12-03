# Adding to a backend module

All 17 modules already exist as skeletons in `apps/api/app/modules/`. Building one means filling
in its files in this order (Folder Structure §5.4, §16):

1. **`domain.py`**: enums and state-transition tables, pure functions. Write `tests/test_domain.py` first.
2. **`models.py`**: one SQLAlchemy class per table, matching DB §5 exactly (the table already exists).
   Add `from app.modules.<m> import models` to `app/infra/db/registry.py`, then run `alembic check`:
   it must say *No new upgrade operations detected*. If it lists differences, fix the model, not the database.
3. **`repository.py`**: queries only. No decisions.
4. **`schemas.py`**: `…In` models extend `StrictModel`; `…Out` projections extend `ResponseModel`.
5. **`service.py`**: one function per use case, one transaction each (`UnitOfWork`), side effects via `enqueue()`.
6. **`router.py`**: thin handlers. Copy the documented example in API Design §29.2.
7. **`public.py`**: what other modules may call.
8. **`handlers.py`**: `@job_handler("<module>.<event>")` for its background jobs; periodic ones also get a row in
   `app/infra/jobsqueue/schedule.py`.
9. Regenerate the contract: `make openapi && make types`.

Run `pytest`, `ruff check .` and `lint-imports` before pushing.
