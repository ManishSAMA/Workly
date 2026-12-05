"""In-memory connection registry for /api/v1/ws.

One ConnectionManager per process (the demo runs a single uvicorn process; with several
replicas a job.created may arrive on a worker connected to another replica — acceptable for
the two-phone demo, the phones also poll on reconnect).

Per connection we keep the state the broadcast filters need: whether this is an on-duty
worker, their trade codes and their approximate location. The worker app refreshes that
state with a {"type":"duty", ...} message; on connect we seed it from worker_profiles.
"""

import math
import uuid
from dataclasses import dataclass, field

from fastapi import WebSocket


@dataclass
class ConnectionState:
    """Everything a broadcast filter needs to know about one socket."""

    user_id: uuid.UUID
    capabilities: frozenset[str]
    on_duty: bool = False  # workers: wants job.created pushes; clients: always reachable
    lat: float | None = None
    lng: float | None = None
    trades: set[str] = field(default_factory=set)
    service_radius_km: float = 15.0  # demo default when the profile has none


class ConnectionManager:
    """user_id -> open sockets. A user (client app + worker app) may hold several."""

    def __init__(self) -> None:
        self._sockets: dict[uuid.UUID, dict[WebSocket, ConnectionState]] = {}

    def add(self, state: ConnectionState, ws: WebSocket) -> None:
        self._sockets.setdefault(state.user_id, {})[ws] = state

    def remove(self, user_id: uuid.UUID, ws: WebSocket) -> None:
        sockets = self._sockets.get(user_id)
        if not sockets:
            return
        sockets.pop(ws, None)
        if not sockets:
            self._sockets.pop(user_id, None)

    def states(self, user_id: uuid.UUID) -> list[ConnectionState]:
        return list(self._sockets.get(user_id, {}).values())

    def on_duty_workers(self) -> list[ConnectionState]:
        """One state per connected on-duty worker (deduplicated by user_id)."""
        seen: set[uuid.UUID] = set()
        out: list[ConnectionState] = []
        for sockets in self._sockets.values():
            for state in sockets.values():
                if state.on_duty and state.user_id not in seen:
                    seen.add(state.user_id)
                    out.append(state)
        return out


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in km (broadcast filtering only; the database still does the real geo)."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


manager = ConnectionManager()
