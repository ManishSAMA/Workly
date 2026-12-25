"""HTTP routes for media (API §12, simplified for the MVP).

MVP flow: the browser sends the picture to the API as multipart/form-data; the API checks it,
strips EXIF (which can hold the GPS position of the photo), re-encodes it and stores it in the
private Supabase Storage bucket. Reads return a signed URL that expires after 15 minutes.

Each picture keeps three owners: `owner_id` (the user who uploaded it) and, as foreign keys,
`worker_profile_id` (employee) or `demand_profile_id` (client), so a picture always points at
the profile it belongs to.
"""

import asyncio
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.errors import NotFound, PayloadTooLarge, ValidationFailed
from app.core.ids import new_id
from app.core.ratelimit import enforce
from app.infra.db.engine import get_sessionmaker
from app.infra.db.sql import execute, fetch_one
from app.infra.images.processor import process_image
from app.infra.storage import get_media_store
from app.modules.identity.deps import Principal, current_principal
from app.modules.media import public

router = APIRouter(prefix="/media", tags=["media"])
SM = Annotated[async_sessionmaker[AsyncSession], Depends(get_sessionmaker)]
Caller = Annotated[Principal, Depends(current_principal)]

MAX_BYTES = 5 * 1024 * 1024  # 5 MB (SAD §19.14)
IMAGE_KINDS = {"PROFILE_PHOTO", "PORTFOLIO", "JOB_PHOTO"}
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}


VISIBLE_SQL = """
SELECT m.id, m.kind, m.object_key FROM media_objects m WHERE m.id = :id AND m.state = 'READY' AND (
  m.kind IN ('PROFILE_PHOTO','PORTFOLIO') OR m.owner_id = :u OR CAST(:admin AS boolean)
  OR EXISTS (SELECT 1 FROM assignments a JOIN jobs j ON j.id = a.job_id
             WHERE :u IN (a.worker_user_id, a.demand_user_id)
               AND (a.after_photo_media_id = m.id OR j.before_photo_media_id = m.id
                    OR EXISTS (SELECT 1 FROM job_media jm WHERE jm.job_id = j.id AND jm.media_id = m.id)))
  OR EXISTS (SELECT 1 FROM jobs j WHERE j.status IN ('OPEN','PARTIALLY_FILLED')
               AND (j.before_photo_media_id = m.id
                    OR EXISTS (SELECT 1 FROM job_media jm WHERE jm.job_id = j.id AND jm.media_id = m.id))))
"""


@router.post("", status_code=201)
async def upload(
    sm: SM,
    principal: Caller,
    kind: Annotated[str, Form()],
    file: Annotated[UploadFile, File()],
) -> dict:
    """Upload one picture. `kind` is PROFILE_PHOTO or PORTFOLIO (worker) or JOB_PHOTO (hirer)."""
    await enforce(sm, "upload", str(principal.user_id))
    if kind not in IMAGE_KINDS:
        raise ValidationFailed("VALIDATION_FAILED", fields={"kind": "UNSUPPORTED_KIND"})
    if file.content_type not in ALLOWED_TYPES:
        raise ValidationFailed("UNSUPPORTED_MEDIA_TYPE", fields={"file": "UNSUPPORTED_MEDIA_TYPE"})
    raw = await file.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise PayloadTooLarge("PAYLOAD_TOO_LARGE")
    try:
        full, _thumb = process_image(raw)
    except Exception as exc:  # Pillow raises many types for broken files
        raise ValidationFailed("VALIDATION_FAILED", fields={"file": "DECODE_FAILED"}) from exc

    media_id = new_id()
    key = f"{kind}/{media_id}.jpg"  # opaque: holds no user data
    await asyncio.to_thread(get_media_store().put, key, full, "image/jpeg")

    async with sm() as s, s.begin():
        worker = await fetch_one(s, "SELECT id FROM worker_profiles WHERE user_id = :u", u=principal.user_id)
        demand = await fetch_one(s, "SELECT id FROM demand_profiles WHERE user_id = :u", u=principal.user_id)
        await execute(
            s,
            "INSERT INTO media_objects (id, owner_id, kind, object_key, content_type, size_bytes, state, "
            "  worker_profile_id, demand_profile_id) "
            "VALUES (:id, :owner, :kind, :key, 'image/jpeg', :size, 'READY', :wp, :dp)",
            id=media_id,
            owner=principal.user_id,
            kind=kind,
            key=key,
            size=len(full),
            # Worker pictures point at the employee profile, job pictures at the client profile.
            wp=worker["id"] if worker and kind != "JOB_PHOTO" else None,
            dp=demand["id"] if demand and kind == "JOB_PHOTO" else None,
        )
    return {"media_id": media_id, "kind": kind, "url": await public.signed_url(media_id, key)}


@router.post("/upload-direct", status_code=201)
async def upload_direct(
    sm: SM, principal: Caller, kind: Annotated[str, Form()], file: Annotated[UploadFile, File()]
) -> dict:
    """Mobile apps: one multipart call -> media_id + URL (alias of POST /media, kept for clarity)."""
    return await upload(sm, principal, kind, file)


@router.get("/{media_id}")
async def get_media(media_id: uuid.UUID, sm: SM, principal: Caller) -> dict:
    """A fresh signed URL for a picture the caller may see.

    Profile and portfolio pictures are public to signed-in users. A job picture shows somebody's
    home, so only its uploader, the two sides of a hire on that job, workers looking at the job
    while it is open, and administrators may open it.
    """
    async with sm() as s:
        row = await fetch_one(s, VISIBLE_SQL, id=media_id, u=principal.user_id, admin=principal.is_admin)
    if row is None:
        raise NotFound("NOT_FOUND")
    return {"media_id": row["id"], "kind": row["kind"], "url": await public.signed_url(row["id"], row["object_key"])}
