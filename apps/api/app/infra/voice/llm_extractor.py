"""Optional LLM extractor (off by default; VOICE_EXTRACTOR=llm). Not implemented in the starter."""


class LlmExtractor:
    def extract(self, transcript: str) -> dict:
        raise NotImplementedError("LLM extractor is optional and not implemented yet")
