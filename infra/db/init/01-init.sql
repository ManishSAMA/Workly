-- Runs once, on an empty PostgreSQL volume (DB §5.1).
-- Extensions the schema needs. Table privileges for workly_app are granted by
-- the Alembic migration 0001_initial, after the tables exist.
CREATE EXTENSION IF NOT EXISTS postgis;     -- geography(Point,4326), ST_DWithin, ST_Distance
CREATE EXTENSION IF NOT EXISTS pg_trgm;     -- fuzzy locality-name search (gin_trgm_ops)
CREATE EXTENSION IF NOT EXISTS btree_gist;  -- EXCLUDE constraint mixing "=" and "&&" (unavailable ranges)
