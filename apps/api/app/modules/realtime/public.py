"""The ONLY names other modules may import from realtime (SAD §9.5).

Callers emit AFTER their transaction commits. Everything here is best-effort: a dead socket
is dropped, a slow client never blocks the API (each send is a short gather).
"""

import uuid
from typing import Any

import structlog
from fastapi import WebSocket

from app.modules.realtime.manager import ConnectionState, haversine_km, manager

log = structlog.get_logger("realtime")


async def _send(ws: WebSocket, state: ConnectionState, payload: dict[str, Any]) -> bool:
    try:
        await ws.send_json(payload)
        return True
    except Exception:  # noqa: BLE001 - any socket error means the connection is gone
        manager.remove(state.user_id, ws)
        return False


async def emit_to_user(user_id: uuid.UUID, event: str, data: dict[str, Any]) -> None:
    """Deliver one event to every open socket of this user."""
    sockets = manager._sockets.get(user_id)  # noqa: SLF001  public.py is the module's facade
    if not sockets:
        return
    payload = {"event": event, "data": data}
    for ws, state in list(sockets.items()):
        await _send(ws, state, payload)


async def disconnect_user(user_id: uuid.UUID) -> None:
    """Close every open socket of this user (their account was suspended or deleted)."""
    for ws in list(manager._sockets.get(user_id, {})):  # noqa: SLF001  public.py is the module's facade
        manager.remove(user_id, ws)
        try:
            await ws.close(code=4401)
        except Exception:  # noqa: BLE001 - already gone
            log.debug("ws_already_closed")


async def emit_to_workers(
    event: str,
    data: dict[str, Any],
    *,
    trade_codes: set[str] | None = None,
    near: tuple[float, float] | None = None,
    exclude_user: uuid.UUID | None = None,
) -> int:
    """Deliver one event to connected on-duty workers, filtered by trade and distance.

    Returns:
        How many sockets the event went out on (0 is normal: nobody on duty).
    """
    payload = {"event": event, "data": data}
    delivered = 0
    for state in manager.on_duty_workers():
        if exclude_user is not None and state.user_id == exclude_user:
            continue
        if trade_codes is not None and state.trades.isdisjoint(trade_codes):
            continue
        if near is not None and state.lat is not None and state.lng is not None:
            if haversine_km(state.lat, state.lng, near[0], near[1]) > state.service_radius_km:
                continue
        for ws in list(manager._sockets.get(state.user_id, {})):  # noqa: SLF001
            if await _send(ws, state, payload):
                delivered += 1
    return delivered


async def emit_job_created(job: dict[str, Any]) -> int:
    """job.created -> on-duty workers of the job's trades, inside their service radius.

    `job` needs: job_id, trade_codes, lat, lng.
    """
    return await emit_to_workers(
        "job.created",
        job,
        trade_codes=set(job.get("trade_codes") or []),
        near=(job["lat"], job["lng"]) if job.get("lat") is not None else None,
    )


async def emit_job_claimed(job_id: uuid.UUID, title: str, trade_codes: list[str], exclude_user: uuid.UUID) -> int:
    """job.claimed -> every other on-duty worker of these trades (the map pin disappears)."""
    return await emit_to_workers(
        "job.claimed", {"job_id": str(job_id), "title": title}, trade_codes=set(trade_codes), exclude_user=exclude_user
    )
