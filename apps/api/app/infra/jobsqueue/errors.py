"""Errors a job handler raises to tell the consumer what to do next."""


class RetryableError(Exception):
    """Temporary failure (e.g. MongoDB down). The job is retried with backoff."""

    def __init__(self, code: str = "RETRYABLE"):
        super().__init__(code)
        self.code = code


class PermanentError(Exception):
    """The job can never succeed (bad payload). It goes straight to DEAD."""

    def __init__(self, code: str = "PERMANENT"):
        super().__init__(code)
        self.code = code
