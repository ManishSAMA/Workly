"""Public interface of the jobs module: the ONLY names other modules may import (SAD §9.5).

Functions here are thin wrappers over service.py / repository.py. Signatures are finalised
when the module is implemented; the names below are fixed by Folder Structure §6.3.7.
"""


async def get_position_for_hiring(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.7 for its contract."""
    raise NotImplementedError("jobs.get_position_for_hiring")


async def reserve_opening(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.7 for its contract."""
    raise NotImplementedError("jobs.reserve_opening")


async def release_opening(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.7 for its contract."""
    raise NotImplementedError("jobs.release_opening")


async def get_revision(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.7 for its contract."""
    raise NotImplementedError("jobs.get_revision")


async def get_job_summary(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.7 for its contract."""
    raise NotImplementedError("jobs.get_job_summary")
