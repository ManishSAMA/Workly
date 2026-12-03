"""OtpSender protocol."""

from typing import Protocol


class OtpSender(Protocol):
    async def send(self, phone_e164: str, code: str, locale: str) -> None:
        """Deliver the code. Raise DependencyUnavailable on provider failure."""
        ...
