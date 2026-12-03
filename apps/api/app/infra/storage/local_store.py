"""LocalFsMediaStore: files on disk, for tests and offline development only."""

from pathlib import Path

ROOT = Path("/tmp/workly-media")  # noqa: S108  tests/offline only


class LocalFsMediaStore:
    def __init__(self, root: Path = ROOT) -> None:
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)

    def presign_put(self, key: str, content_type: str, max_bytes: int, expires_s: int = 900) -> str:
        return f"file://{self.root / key}"

    def presign_get(self, key: str, expires_s: int = 900) -> str:
        return f"file://{self.root / key}"

    def delete(self, key: str) -> None:
        (self.root / key).unlink(missing_ok=True)

    def head(self, key: str) -> dict | None:
        path = self.root / key
        return {"ContentLength": path.stat().st_size} if path.exists() else None
