"""Object storage adapters (SAD §18.5). Pick one with get_media_store()."""

from app.core.config import settings
from app.infra.storage.base import MediaStore


def get_media_store() -> MediaStore:
    """Return the configured store: Supabase Storage (MVP), MinIO, or the local filesystem (tests)."""
    if settings.media_store == "local":
        from app.infra.storage.local_store import LocalFsMediaStore

        return LocalFsMediaStore()
    if settings.media_store == "supabase":
        from app.infra.storage.supabase_store import SupabaseMediaStore

        return SupabaseMediaStore()
    from app.infra.storage.minio_store import MinioMediaStore

    return MinioMediaStore()
