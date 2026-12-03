"""MongoDB migrations, in the order they must run.

To add one: create mNNNN_short_description.py with ID and `async def up(db)`,
import it here and append it to ALL_MIGRATIONS. Never edit an applied migration.
"""

from app.infra.mongo.migrations import m0001_initial

ALL_MIGRATIONS = [m0001_initial]
