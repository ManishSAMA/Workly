"""Public interface of the matching module: the ONLY names other modules may import (SAD §9.5).

Functions here are thin wrappers over service.py / repository.py. Signatures are finalised
when the module is implemented; the names below are fixed by Folder Structure §6.3.8.
"""


async def rank_workers_for_position(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.8 for its contract."""
    raise NotImplementedError("matching.rank_workers_for_position")


async def rank_jobs_for_worker(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.8 for its contract."""
    raise NotImplementedError("matching.rank_jobs_for_worker")


async def top_candidates_for_dispatch(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.8 for its contract."""
    raise NotImplementedError("matching.top_candidates_for_dispatch")
