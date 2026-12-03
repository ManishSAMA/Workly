"""Pillow: verify the type, strip EXIF (location!), re-encode, resize and make a thumbnail."""

from io import BytesIO

from PIL import Image

MAX_SIDE = 1600
THUMB_SIDE = 320
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}


def process_image(raw: bytes) -> tuple[bytes, bytes]:
    """Return (full-size JPEG, thumbnail JPEG). Raises ValueError for unsupported files."""
    img = Image.open(BytesIO(raw))
    if img.format not in ALLOWED_FORMATS:
        raise ValueError("UNSUPPORTED_IMAGE_TYPE")
    img = img.convert("RGB")  # re-encoding drops EXIF metadata
    img.thumbnail((MAX_SIDE, MAX_SIDE))
    full = BytesIO()
    img.save(full, "JPEG", quality=85)
    img.thumbnail((THUMB_SIDE, THUMB_SIDE))
    thumb = BytesIO()
    img.save(thumb, "JPEG", quality=80)
    return full.getvalue(), thumb.getvalue()
