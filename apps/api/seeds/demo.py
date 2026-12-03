"""Demo users, profiles and jobs for the walkthrough (non-production only).

Starter state: guarded but empty. Demo rows are added once the identity, workers and jobs
modules have their models; every row must carry is_demo = true so reports can exclude it.
"""

from app.core.config import settings


async def run() -> None:
    if settings.is_production:
        raise SystemExit("refusing to load demo data in production")
    print("demo seed: nothing to load yet (added with the identity/workers/jobs modules)")
