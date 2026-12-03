# Short aliases for common commands (Folder Structure §4).
# Each target only calls a documented command; no logic lives here.
# Run `make help` to list them.

.PHONY: help up down logs infra migrate seed demo-reset api web test-api test-web e2e lint fmt openapi types

help: ## List all targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-12s %s\n", $$1, $$2}'

up: ## Build and start the whole stack (https://workly.localhost)
	docker compose up --build -d

down: ## Stop the stack (data volumes are kept)
	docker compose down

logs: ## Follow logs of every service
	docker compose logs -f

infra: ## Start only the data services, for hot-reload development on the host
	docker compose up -d db mongo minio minio-init

migrate: ## Apply PostgreSQL (Alembic) and MongoDB migrations from the host
	cd apps/api && alembic upgrade head && python -m app.infra.mongo.migrate

seed: ## Load catalog + demo seed data
	cd apps/api && python -m seeds all

demo-reset: ## Drop and reseed demo data (non-production only)
	./infra/scripts/demo_reset.sh

api: ## Run the API on the host with auto-reload
	cd apps/api && uvicorn app.main:app --reload --port 8000

web: ## Run the web app on the host with hot reload
	cd apps/web && npm run dev

test-api: ## Backend tests
	cd apps/api && pytest

test-web: ## Frontend unit tests
	cd apps/web && npm test

e2e: ## Playwright end-to-end tests
	cd apps/web && npm run e2e

lint: ## Lint backend and frontend
	cd apps/api && ruff check . && ruff format --check .
	cd apps/web && npm run lint && npm run typecheck

fmt: ## Format backend and frontend
	cd apps/api && ruff check --fix . && ruff format .
	cd apps/web && npx prettier --write src

openapi: ## Export docs/api/openapi.json from the FastAPI app
	cd apps/api && python ../../scripts/export_openapi.py

types: ## Regenerate frontend API types from openapi.json
	./scripts/gen_api_types.sh
