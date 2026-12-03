"""Rule-based extractor (default): matches trade synonyms and numbers from vocab/*.yaml."""

from pathlib import Path

import yaml

VOCAB_DIR = Path(__file__).parent / "vocab"


class RulesExtractor:
    def __init__(self) -> None:
        self._trades: dict[str, list[str]] = yaml.safe_load((VOCAB_DIR / "trades.yaml").read_text()) or {}

    def extract(self, transcript: str) -> dict:
        """Find the first trade whose synonym appears in the transcript."""
        text = transcript.lower()
        for code, words in self._trades.items():
            if any(w in text for w in words):
                return {"trade_code": {"value": code, "confidence": 0.8, "heard_as": None}}
        return {"trade_code": {"value": None, "confidence": None}}
