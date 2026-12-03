"""Always fails; used by tests and the failure demo (VOICE_EXTRACTOR=failing)."""


class FailingExtractor:
    def extract(self, transcript: str) -> dict:
        raise RuntimeError("EXTRACTION_FAILED")
