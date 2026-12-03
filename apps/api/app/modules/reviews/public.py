"""Public interface of the reviews module: the ONLY names other modules may import (SAD §9.5).

Functions here are thin wrappers over service.py / repository.py. Signatures are finalised
when the module is implemented; the names below are fixed by Folder Structure §6.3.10.
"""


async def create_review_rights(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.10 for its contract."""
    raise NotImplementedError("reviews.create_review_rights")


async def get_reputation(*args: object, **kwargs: object) -> object:
    """Not implemented yet. See Folder Structure §6.3.10 for its contract."""
    raise NotImplementedError("reviews.get_reputation")
