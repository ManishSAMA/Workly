"""Real-time push over WebSockets for the two mobile apps (no Firebase).

/app/modules/realtime/:
    manager.py  in-memory ConnectionManager keyed by user_id (two phones, one process)
    router.py   GET /ws?token=<access_jwt> + the duty/beacon messages that keep state fresh
    public.py   the ONLY names other modules may import (SAD §9.5): emit_to_user, emit_to_workers

Events are JSON: {"event": "...", "data": {...}}. Services call the public emitters AFTER
their transaction commits, so a socket never announces data that a rolled-back transaction
would have taken back.
"""
