"""faster-whisper transcriber: model `small`, int8 on CPU.

faster-whisper is an optional dependency (pip install -e ".[voice]"), imported lazily
so the API image does not need it.
"""

from app.core.config import settings


class WhisperTranscriber:
    def __init__(self) -> None:
        from faster_whisper import WhisperModel  # lazy: heavy import

        self._model = WhisperModel(
            settings.whisper_model, compute_type=settings.whisper_compute_type, download_root=settings.whisper_model_dir
        )

    def transcribe(self, audio_path: str, language_hint: str | None = None) -> str:
        segments, _info = self._model.transcribe(audio_path, language=language_hint)
        return " ".join(s.text.strip() for s in segments)
