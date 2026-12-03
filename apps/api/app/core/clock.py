"""Injectable clock, so tests can freeze time instead of patching datetime."""

from datetime import UTC, datetime


class Clock:
    """Returns the current UTC time. Replace with FrozenClock in tests."""

    def now(self) -> datetime:
        return datetime.now(UTC)


class FrozenClock(Clock):
    """A clock that always returns the same instant (tests only)."""

    def __init__(self, at: datetime):
        self._at = at

    def now(self) -> datetime:
        return self._at


clock = Clock()
