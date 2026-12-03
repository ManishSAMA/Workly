"""Import every models.py so SQLAlchemy and Alembic see all tables.

When a module gets a models.py with ORM classes, add one import line here.
Alembic's env.py imports this file and uses Base.metadata as its target.
"""

from app.core import models as core_models  # noqa: F401  idempotency_records, rate_limit_counters
from app.infra.db.base import Base
from app.infra.jobsqueue import models as jobsqueue_models  # noqa: F401  background_jobs

# Business modules (uncomment as each models.py gets real classes):
from app.modules.identity import models as identity_models  # noqa: F401

metadata = Base.metadata
