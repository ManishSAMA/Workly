"""Confidence-adjusted average: prior 4.0, confidence m = 5 (SAD §26.5, ADR-025).

    smoothed = (m × prior + n × average) / (m + n)

A new worker starts at 4.0 instead of 0 or 5, and each real review moves the score a little.
After 5 reviews the real average and the prior weigh the same.
"""

PRIOR = 4.0
M = 5


def smoothed(n: int, average: float | None) -> float:
    """Ranking score for `n` reviews with this `average` (1–5)."""
    if n == 0 or average is None:
        return PRIOR
    return (M * PRIOR + n * average) / (M + n)
