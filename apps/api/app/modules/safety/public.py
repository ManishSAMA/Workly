"""Public interface of the safety module: the ONLY names other modules may import (SAD §9.5).

Functions here are thin wrappers over service.py / repository.py. Signatures are finalised
when the module is implemented; the names below are fixed by Folder Structure §6.3.12.
"""


async def is_blocked_between(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.12 for its contract."""
    raise NotImplementedError("safety.is_blocked_between")


async def blocked_ids_for(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.12 for its contract."""
    raise NotImplementedError("safety.blocked_ids_for")
