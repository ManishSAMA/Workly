"""LocalFsMediaStore: files on disk, for tests and offline development only."""

import tempfile
from pathlib import Path

ROOT = Path(tempfile.gettempdir()) / "workly-media"  # tests/offline only


class LocalFsMediaStore:
    def __init__(self, root: Path = ROOT) -> None:
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)

    def put(self, key: str, data: bytes, content_type: str) -> None:
        path = self.root / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def presign_get(self, key: str, expires_s: int = 900) -> str:
        return (self.root / key).as_uri()

    def delete(self, key: str) -> None:
        (self.root / key).unlink(missing_ok=True)
