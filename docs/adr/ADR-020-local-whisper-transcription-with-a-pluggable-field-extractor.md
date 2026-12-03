# ADR-020: Local Whisper transcription with a pluggable field extractor

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed (pending A-04)  
**Context:** Voice onboarding must work in Hindi/Hinglish, cost nothing to demo, and never auto-publish (ADR-009).  
**Decision:** `faster-whisper` `small` int8 in the worker's `voice` queue; `RuleBasedExtractor` by default; optional `LlmExtractor` behind `VoiceExtractor`; strict output schema; audio deleted after processing.  
**Consequences:** Free and private by default; slower on CPU; rule-based extraction covers common phrasing only, so the review screen is essential.  
**Alternatives:** Hosted STT + LLM from day one; browser Web Speech API (inconsistent Hindi support, sends audio to the browser vendor).
