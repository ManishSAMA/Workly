"""WebSocket endpoint for the mobile apps: GET /api/v1/ws?token=<access_jwt>.

The socket is a dumb pipe plus a small state machine:

- connect: token verified like any other request; worker connections are seeded from
  worker_profiles (trades, base location, service radius) and start off-duty;
  DEMAND connections start "reachable" for assignment events.
- message {"type": "duty", "on_duty": bool, "lat": f, "lng": f, "trades": [..]}:
  the worker app's on-duty toggle and live location (lat/lng optional).
- server -> client: {"event": ..., "data": {...}} broadcasts (see public.py).

Ping every 25 s keeps proxies from idling the socket out.
"""

import uuid
from typing import Annotated

import jwt
from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import decode_access_token
from app.infra.db.sql import fetch_all, fetch_one
from app.modules.realtime.manager import ConnectionState, manager

router = APIRouter(tags=["realtime"])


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


@router.websocket("/ws")
async def ws_endpoint(
    websocket: WebSocket,
    token: Annotated[str | None, Query()] = None,
) -> None:
    if not token:
        await websocket.close(code=4401)
        return
    try:
        claims = decode_access_token(token)
    except jwt.PyJWTError:
        await websocket.close(code=4401)
        return
    user_id = uuid.UUID(claims["sub"])
    caps = frozenset(claims.get("caps", []))

    await websocket.accept()
    state = ConnectionState(user_id=user_id, capabilities=caps, on_duty="WORKER" not in caps)
    sm = websocket.app.state.sessionmaker  # like get_sessionmaker, but websockets have no Request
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
    except WebSocketDisconnect:
        pass
    finally:
        manager.remove(user_id, websocket)
