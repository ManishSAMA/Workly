"""Public interface of the hiring module: the ONLY names other modules may import (SAD §9.5).

Functions here are thin wrappers over service.py / repository.py. Signatures are finalised
when the module is implemented; the names below are fixed by Folder Structure §6.3.9.
"""


async def create_assignment_from_selection(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.9 for its contract."""
    raise NotImplementedError("hiring.create_assignment_from_selection")


async def is_participant(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.9 for its contract."""
    raise NotImplementedError("hiring.is_participant")


async def get_assignment_participants(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.9 for its contract."""
    raise NotImplementedError("hiring.get_assignment_participants")


async def get_assignment(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.9 for its contract."""
    raise NotImplementedError("hiring.get_assignment")
