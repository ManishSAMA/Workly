"""Workly backend: a FastAPI modular monolith.

One deployable, run as two processes from the same image (SAD ADR-001, §10.7):
    api     -> uvicorn app.main:app      (HTTP)
    worker  -> python -m app.worker      (background jobs + scheduler)

Layout (Folder Structure §5):
    core/     request-level cross-cutting code (config, errors, middleware, ...)
    infra/    adapters to PostgreSQL, MongoDB, MinIO, OTP, Whisper
    modules/  the 17 business modules + health
"""
