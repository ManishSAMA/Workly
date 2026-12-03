"""Enums used by more than one module (API §8.8). Members are UPPER_SNAKE string codes."""

from enum import StrEnum


class Locale(StrEnum):
    EN = "en"  # English
    HI = "hi"  # Hindi


class Currency(StrEnum):
    INR = "INR"  # the only currency in the MVP


class DemandType(StrEnum):
    INSTANT = "INSTANT"  # one worker, now; dispatched to the top five (ADR-018)
    PROJECT = "PROJECT"  # one or more positions for a fixed piece of work
    EMPLOYMENT = "EMPLOYMENT"  # ongoing role
