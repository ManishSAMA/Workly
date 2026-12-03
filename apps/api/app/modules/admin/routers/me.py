"""Admin routes: GET /admin/me, the caller's roles, so the web app shows only their areas."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.modules.admin.service import Admin, require_roles

router = APIRouter()


@router.get("/me")
async def admin_me(admin: Annotated[Admin, Depends(require_roles())]) -> dict:
    return {"user_id": admin.user_id, "roles": sorted(admin.roles)}
