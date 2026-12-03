"""Public interface of the audit module: the ONLY names other modules may import (SAD §9.5).

Functions here are thin wrappers over service.py / repository.py. Signatures are finalised
when the module is implemented; the names below are fixed by Folder Structure §6.3.15.
"""


async def record(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.15 for its contract."""
    raise NotImplementedError("audit.record")
