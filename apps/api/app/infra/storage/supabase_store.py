"""SupabaseMediaStore: Supabase Storage through its REST API (https://supabase.com/docs/reference/api).

The bucket is private. Reads go through short-lived signed URLs, so a leaked URL stops
working after `expires_s` seconds. Uses the service-role key, which bypasses Storage
policies: it must only ever live on the server.
"""

import httpx

from app.core.config import settings


class SupabaseMediaStore:
    def __init__(self) -> None:
        key = settings.supabase_service_role_key.get_secret_value()
        if not settings.supabase_url or not key:
            raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set when MEDIA_STORE=supabase")
        self._base = settings.supabase_url.rstrip("/") + "/storage/v1"
        self._bucket = settings.supabase_bucket
        self._headers = {"Authorization": f"Bearer {key}", "apikey": key}

    def _client(self) -> httpx.Client:
        return httpx.Client(headers=self._headers, timeout=15)

    def ensure_bucket(self) -> None:
        """Create the private bucket if it does not exist (called by `python -m seeds storage`)."""
        with self._client() as c:
            r = c.post(f"{self._base}/bucket", json={"id": self._bucket, "name": self._bucket, "public": False})
            if r.status_code not in (200, 201) and "already exists" not in r.text.lower():
                r.raise_for_status()

    def put(self, key: str, data: bytes, content_type: str) -> None:
        with self._client() as c:
            r = c.post(
                f"{self._base}/object/{self._bucket}/{key}",
                content=data,
                headers={"Content-Type": content_type, "x-upsert": "true"},
            )
            r.raise_for_status()

    def presign_get(self, key: str, expires_s: int = 900) -> str:
        with self._client() as c:
            r = c.post(f"{self._base}/object/sign/{self._bucket}/{key}", json={"expiresIn": expires_s})
            r.raise_for_status()
            return self._base + r.json()["signedURL"]

    def delete(self, key: str) -> None:
        with self._client() as c:
            c.delete(f"{self._base}/object/{self._bucket}/{key}")
