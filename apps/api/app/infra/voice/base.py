"""Transcriber and VoiceExtractor protocols. Voice output is always unconfirmed input (ADR-009)."""

from typing import Protocol


class Transcriber(Protocol):
    def transcribe(self, audio_path: str, language_hint: str | None = None) -> str:
        """Return the transcript of an audio file."""
        ...


class VoiceExtractor(Protocol):
    def extract(self, transcript: str) -> dict:
        """Return proposed profile fields with confidences; never writes the profile itself."""
        ...
