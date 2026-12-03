"""Public interface of the media module: the ONLY names other modules may import (SAD §9.5).

Functions here are thin wrappers over service.py / repository.py. Signatures are finalised
when the module is implemented; the names below are fixed by Folder Structure §6.3.3.
"""


async def create_upload(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.3 for its contract."""
    raise NotImplementedError("media.create_upload")


async def finalize_upload(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.3 for its contract."""
    raise NotImplementedError("media.finalize_upload")


async def presigned_get(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.3 for its contract."""
    raise NotImplementedError("media.presigned_get")


async def schedule_delete(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.3 for its contract."""
    raise NotImplementedError("media.schedule_delete")
