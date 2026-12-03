"""Regression test for the report's Table 5.1 (SAD §15.10). No database needed."""

from datetime import UTC, datetime

import pytest

from app.modules.matching.scoring import Candidate, Request, is_available_soon, score, smoothed_reputation

REQ = Request(radius_km=10, required_skills=frozenset({"pipe_repair", "leak_fixing"}), instant=True, pay_paise=80000)
BOTH = frozenset({"pipe_repair", "leak_fixing"})

WORKERS = {
    "Rakesh": (Candidate(1.4, True, BOTH, 8, 4.75, expected_paise=75000), 89.0),
    "Suresh": (Candidate(2.1, True, BOTH, 5, 4.49, expected_paise=80000), 83.7),
    "Amit": (
        Candidate(
            3.2,
            True,
            BOTH,
            12,
            4.85,
            available_now=False,
            available_soon=True,
            expected_paise=89600,
            wage_negotiable=False,
        ),
        82.1,
    ),
    "Vikas": (Candidate(0.8, True, frozenset(), 3, smoothed_reputation(2, 5.0), expected_paise=70000), 54.6),
}


@pytest.mark.parametrize("name", list(WORKERS))
def test_scores_match_report(name: str) -> None:
    candidate, expected = WORKERS[name]
    total, _ = score(candidate, REQ)
    assert total == pytest.approx(expected, abs=0.15)


def test_rank_order() -> None:
    ranked = sorted(WORKERS, key=lambda n: -score(WORKERS[n][0], REQ)[0])
    assert ranked == ["Rakesh", "Suresh", "Amit", "Vikas"]


def test_new_worker_gets_prior_not_zero() -> None:
    assert smoothed_reputation(0, None) == 4.0
    assert smoothed_reputation(2, 5.0) == pytest.approx(4.2857, abs=1e-3)


def test_available_soon_window() -> None:
    # 2026-12-03 is a Thursday; 08:00 IST = 02:30 UTC. A 09:00 window opens within 2 hours.
    now = datetime(2026, 12, 3, 2, 30, tzinfo=UTC)
    assert is_available_soon({"thu": [["09:00", "18:00"]]}, now)
    assert not is_available_soon({"thu": [["12:00", "18:00"]]}, now)
    assert not is_available_soon({"fri": [["09:00", "18:00"]]}, now)
