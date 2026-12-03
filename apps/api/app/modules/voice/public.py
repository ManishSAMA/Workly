"""Public interface of the voice module: the ONLY names other modules may import (SAD §9.5).

Functions here are thin wrappers over service.py / repository.py. Signatures are finalised
when the module is implemented; the names below are fixed by Folder Structure §6.3.5.
"""


async def start_extraction(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.5 for its contract."""
    raise NotImplementedError("voice.start_extraction")


async def get_extraction(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.5 for its contract."""
    raise NotImplementedError("voice.get_extraction")
