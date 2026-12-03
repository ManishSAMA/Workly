# One image for api, worker and migrate (Folder Structure §5.1).
# Multi-stage: dependencies are installed in a builder stage; the runtime runs as a non-root user.
FROM python:3.12-slim AS builder
WORKDIR /build
ENV PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
COPY pyproject.toml ./
COPY app ./app
COPY seeds ./seeds
RUN pip install --prefix=/install .

FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN useradd --create-home --uid 10001 workly
WORKDIR /app
COPY --from=builder /install /usr/local
COPY --chown=workly:workly . .
USER workly
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
