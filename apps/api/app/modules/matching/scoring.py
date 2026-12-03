"""Component score formulas (SAD §15.8, match configuration `mc-2026-12-v1`).

Pure functions, no I/O. Each component is on a 0–1 scale; the final score is
    Σ weightᵢ × componentᵢ × 100
computed from unrounded components and rounded to one decimal only for display.
The regression test (tests/test_report_table_5_1.py) pins the report's Table 5.1.
"""

import json
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path

CONFIG = json.loads((Path(__file__).parent / "default_config.json").read_text(encoding="utf-8"))
WEIGHTS: dict[str, float] = CONFIG["weights"]
IST = timezone(timedelta(hours=5, minutes=30))
DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


@dataclass(frozen=True)
class Candidate:
    """Raw inputs for one worker against one position (one row of the candidate query)."""

    distance_km: float
    is_primary: bool
    worker_skills: frozenset[str]
    experience_years: int
    smoothed_score: float  # reputation, already smoothed with prior 4.0 and m = 5
    available_now: bool = True
    available_soon: bool = False
    expected_paise: int | None = None  # in the position's pay unit; None = unknown
    wage_negotiable: bool = True


@dataclass(frozen=True)
class Request:
    """What the hirer asks for: one position of one job."""

    radius_km: float
    required_skills: frozenset[str] = field(default_factory=frozenset)
    instant: bool = True
    pay_paise: int = 0


def smoothed_reputation(n: int, average: float | None) -> float:
    """(m × prior + n × average) / (m + n), prior 4.0, m = 5 (ADR-025). New workers get 4.0."""
    prior, m = CONFIG["reputation"]["prior"], CONFIG["reputation"]["confidence_m"]
    if n == 0 or average is None:
        return float(prior)
    return (m * prior + n * average) / (m + n)


def components(c: Candidate, r: Request) -> dict[str, float]:
    """The six component values, each 0–1."""
    share = len(r.required_skills & c.worker_skills) / len(r.required_skills) if r.required_skills else 1.0
    trade_factor = 1.0 if c.is_primary else CONFIG["skill"]["secondary_trade_factor"]

    if r.instant:
        availability = CONFIG["availability"]["now"] if c.available_now else CONFIG["availability"]["soon"]
    else:
        # shortcut: scheduled work ignores unavailable date ranges (no UI for them in the MVP);
        # upgrade to `1 − overlap_fraction` (SAD §15.8) when the ranges endpoint ships.
        availability = 1.0

    if c.expected_paise is None or r.pay_paise <= 0:
        wage = CONFIG["wage"]["unknown_expectation_score"]
    elif c.expected_paise <= r.pay_paise:
        wage = 1.0
    else:
        p = (c.expected_paise - r.pay_paise) / r.pay_paise
        if c.wage_negotiable:
            p *= CONFIG["wage"]["negotiable_penalty_factor"]
        wage = max(0.0, 1 - p)

    return {
        "skill": trade_factor * share,
        "distance": max(0.0, 1 - c.distance_km / r.radius_km),
        "availability": availability,
        "experience": min(c.experience_years / CONFIG["experience"]["cap_years"], 1.0),
        "reputation": c.smoothed_score / 5,
        "wage": wage,
    }


def score(c: Candidate, r: Request) -> tuple[float, dict[str, float]]:
    """(score 0–100, per-component points). Points are weight × component × 100, for the UI bar."""
    comp = components(c, r)
    points = {k: WEIGHTS[k] * v * 100 for k, v in comp.items()}
    return sum(points.values()), points


def is_available_soon(weekly_schedule: dict | None, now: datetime) -> bool:
    """True when a weekly-schedule window for today (IST) is open now or opens within 2 hours [A-19]."""
    if not weekly_schedule:
        return False
    local = now.astimezone(IST)
    window = timedelta(minutes=CONFIG["availability"]["soon_window_minutes"])
    for start, end in weekly_schedule.get(DAYS[local.weekday()], []):
        sh, sm = map(int, start.split(":"))
        eh, em = map(int, end.split(":"))
        opens = local.replace(hour=sh, minute=sm, second=0, microsecond=0)
        closes = local.replace(hour=eh, minute=em, second=0, microsecond=0)
        if opens - window <= local < closes:
            return True
    return False


def explain(points: dict[str, float], c: Candidate, r: Request) -> list[str]:
    """Short reasons a hirer can read, strongest first (SAD §15.11, simplified)."""
    reasons = []
    if points["skill"] >= WEIGHTS["skill"] * 100 * 0.99:
        reasons.append("Has every required skill" if r.required_skills else "Primary trade matches")
    reasons.append(f"{c.distance_km:.1f} km away")
    if r.instant:
        reasons.append("Available now" if c.available_now else "Available soon")
    reasons.append(f"{c.experience_years} years experience")
    reasons.append(f"Rating {c.smoothed_score:.2f}")
    return reasons
