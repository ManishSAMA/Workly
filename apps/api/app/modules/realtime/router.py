"""WebSocket endpoint for the mobile apps: GET /api/v1/ws.

Sign-in: the first message is {"type": "auth", "token": "<access_jwt>"}. Older app builds put the
token in the address (?token=); that still works, but addresses end up in proxy logs, so new
clients must not use it.

The socket is a dumb pipe plus a small state machine:

- connect: token verified like any other request; worker connections are seeded from
  worker_profiles (trades, base location, service radius) and start off-duty;
  DEMAND connections start "reachable" for assignment events.
- message {"type": "duty", "on_duty": bool, "lat": f, "lng": f, "trades": [..]}:
  the worker app's on-duty toggle and live location (lat/lng optional).
- server -> client: {"event": ..., "data": {...}} broadcasts (see public.py).

Ping every 25 s keeps proxies from idling the socket out.
"""

import asyncio
import uuid
from typing import Annotated

import jwt
from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.core.security import decode_access_token
from app.infra.db.sql import fetch_all, fetch_one
from app.modules.identity import public as identity_public
from app.modules.realtime.manager import ConnectionState, manager

router = APIRouter(tags=["realtime"])
AUTH_TIMEOUT_SECONDS = 10


async def _seed_worker_state(s: AsyncSession, user_id: uuid.UUID, state: ConnectionState) -> None:
    """Fill trades/location from worker_profiles so the first job.created after connecting can match."""
    row = await fetch_one(
        s,
        "SELECT ST_Y(base_location::geometry) AS lat, ST_X(base_location::geometry) AS lng, "
        "service_radius_km FROM worker_profiles WHERE user_id = :u",
        u=user_id,
    )
    if row is None:
        return
    state.lat, state.lng = row["lat"], row["lng"]
    state.service_radius_km = float(row["service_radius_km"]) or 15.0
    trades = await fetch_all(
        s,
        "SELECT wt.trade_code FROM worker_trades wt JOIN worker_profiles p ON p.id = wt.worker_id WHERE p.user_id = :u",
        u=user_id,
    )
    state.trades = {t["trade_code"] for t in trades}


async def _token_from_first_message(websocket: WebSocket) -> str | None:
    """Wait a few seconds for {"type": "auth", "token": "..."}; None when it does not come."""
    try:
        message = await asyncio.wait_for(websocket.receive_json(), timeout=AUTH_TIMEOUT_SECONDS)
    except (TimeoutError, WebSocketDisconnect, ValueError, KeyError):
        return None
    if not isinstance(message, dict) or message.get("type") != "auth":
        return None
    return str(message.get("token") or "")


@router.websocket("/ws")
async def ws_endpoint(
    websocket: WebSocket,
    token: Annotated[str | None, Query()] = None,
) -> None:
    accepted = False
    if not token:
        await websocket.accept()
        accepted = True
        token = await _token_from_first_message(websocket)
    sm = websocket.app.state.sessionmaker  # like get_sessionmaker, but websockets have no Request
    try:
        claims = decode_access_token(token or "")
        user_id = uuid.UUID(claims["sub"])
        await identity_public.ensure_live(sm, user_id, uuid.UUID(claims["sid"]))
    except (jwt.PyJWTError, AppError):
        await websocket.close(code=4401)
        return
    caps = frozenset(claims.get("caps", []))

    if not accepted:
        await websocket.accept()
    state = ConnectionState(user_id=user_id, capabilities=caps, on_duty="WORKER" not in caps)
    async with sm() as s:
        await _seed_worker_state(s, user_id, state)
    manager.add(state, websocket)
    try:
        while True:
            message = await websocket.receive_json()
            if message.get("type") == "duty" and "WORKER" in caps:
                state.on_duty = bool(message.get("on_duty", state.on_duty))
                lat, lng = message.get("lat"), message.get("lng")
                if isinstance(lat, (int, float)) and isinstance(lng, (int, float)):
                    state.lat, state.lng = float(lat), float(lng)
                trades = message.get("trades")
                if isinstance(trades, list):
                    state.trades = {str(t) for t in trades}
    except (WebSocketDisconnect, RuntimeError):  # RuntimeError: we closed it ourselves (disconnect_user)
        pass
    finally:
        manager.remove(user_id, websocket)
