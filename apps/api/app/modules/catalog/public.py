"""Public interface of the catalog module: the ONLY names other modules may import (SAD §9.5).

Functions here are thin wrappers over service.py / repository.py. Signatures are finalised
when the module is implemented; the names below are fixed by Folder Structure §6.3.2.
"""


async def get_trade(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.2 for its contract."""
    raise NotImplementedError("catalog.get_trade")


async def resolve_locality(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.2 for its contract."""
    raise NotImplementedError("catalog.resolve_locality")


async def list_trades(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.2 for its contract."""
    raise NotImplementedError("catalog.list_trades")
