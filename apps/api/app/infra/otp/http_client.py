"""Shared HTTP client for OTP providers."""

import httpx

_shared_client: httpx.AsyncClient | None = None


def get_shared_client(timeout: float) -> httpx.AsyncClient:
    """Reuse connections across OTP requests instead of opening a TCP/TLS session per code."""
    global _shared_client
    if _shared_client is None or _shared_client.is_closed:
        _shared_client = httpx.AsyncClient(
            timeout=timeout,
            limits=httpx.Limits(max_connections=20, max_keepalive_connections=10),
        )
    return _shared_client


async def close_shared_client() -> None:
    """Close the shared HTTP client during application shutdown."""
    global _shared_client
    if _shared_client is not None and not _shared_client.is_closed:
        await _shared_client.aclose()
    _shared_client = None
