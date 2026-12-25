"""Pure rules for notifications: which kinds a user may switch off.

Messages about a live hire, an offer with a deadline, safety or the account are never optional:
missing one costs somebody a job or money. The rest is grouped the way the settings screen shows it.
"""

OPTIONAL_GROUPS: dict[str, tuple[str, ...]] = {
    "APPLICATIONS": ("APPLICATION_RECEIVED", "APPLICATION_REJECTED", "APPLICATION_EXPIRED"),
    "REVIEWS": ("REVIEW_RECEIVED", "REVIEW_REQUESTED", "REVIEW_RESPONSE"),
    "JOB_CLOSING": ("JOB_EXPIRED", "OFFER_FILLED"),
}


def group_of(kind: str) -> str | None:
    """The optional group a notification kind belongs to, or None when it is always sent."""
    return next((group for group, kinds in OPTIONAL_GROUPS.items() if kind in kinds), None)
