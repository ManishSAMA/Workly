"""MediaStore protocol: what the media module needs from object storage.

The API never returns a permanent URL; downloads are signed for 15 minutes (API-D12).
In the MVP the API receives the file itself (multipart) and writes it with put(), so the
browser never talks to storage with write rights.
"""

from typing import Protocol


class MediaStore(Protocol):
    def put(self, key: str, data: bytes, content_type: str) -> None: ...
    def presign_get(self, key: str, expires_s: int = 900) -> str: ...
    def delete(self, key: str) -> None: ...
