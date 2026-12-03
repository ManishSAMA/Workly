"""Reputation smoothing (ADR-025): prior 4.0, m = 5."""

import pytest

from app.modules.reviews.reputation import smoothed


def test_new_user_gets_prior() -> None:
    assert smoothed(0, None) == 4.0


def test_one_bad_review_does_not_sink_a_new_worker() -> None:
    assert smoothed(1, 1.0) == pytest.approx(3.5)


def test_many_reviews_approach_the_real_average() -> None:
    assert smoothed(95, 5.0) == pytest.approx(4.95)
