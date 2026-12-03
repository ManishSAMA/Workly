"""Public interface of the identity module: the ONLY names other modules may import (SAD §9.5).

Functions here are thin wrappers over service.py / repository.py. Signatures are finalised
when the module is implemented; the names below are fixed by Folder Structure §6.3.1.
"""


async def get_current_principal(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.1 for its contract."""
    raise NotImplementedError("identity.get_current_principal")


async def require_capability(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.1 for its contract."""
    raise NotImplementedError("identity.require_capability")


async def require_permission(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.1 for its contract."""
    raise NotImplementedError("identity.require_permission")


async def require_recent_auth(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.1 for its contract."""
    raise NotImplementedError("identity.require_recent_auth")


async def revoke_all_sessions(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.1 for its contract."""
    raise NotImplementedError("identity.revoke_all_sessions")
