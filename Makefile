SHELL := /bin/sh
TMPDIR ?= /tmp
UV_CACHE_DIR ?= $(TMPDIR)/wavetrace-uv-cache
PNPM_CACHE_DIR ?= $(TMPDIR)/wavetrace-pnpm-cache
CARGO_HOME ?= $(TMPDIR)/wavetrace-cargo-home
GOCACHE ?= $(TMPDIR)/wavetrace-go-cache
REVISION ?=
DATASET_REVISION ?= 04baf4a936fbae9934d047b77e1c715ed8a195c3

.PHONY: setup data-download data-validate data-process analysis warehouse dev test lint build benchmark docker-up

setup:
	XDG_CACHE_HOME=$(PNPM_CACHE_DIR) pnpm install --frozen-lockfile
	UV_CACHE_DIR=$(UV_CACHE_DIR) uv sync --frozen
	CARGO_HOME=$(CARGO_HOME) cargo build --workspace
	GOCACHE=$(GOCACHE) go -C services/api build ./...
	$(MAKE) data-download REVISION=$(DATASET_REVISION) CARGO_HOME=$(CARGO_HOME)
	$(MAKE) data-process UV_CACHE_DIR=$(UV_CACHE_DIR)
	$(MAKE) warehouse UV_CACHE_DIR=$(UV_CACHE_DIR)

data-download:
	CARGO_HOME=$(CARGO_HOME) cargo run -p wavetrace-data -- download $(REVISION)

data-validate:
	UV_CACHE_DIR=$(UV_CACHE_DIR) uv run python scripts/process_data.py

data-process: data-validate

analysis:
	CARGO_HOME=$(CARGO_HOME) UV_CACHE_DIR=$(UV_CACHE_DIR) uv run python -m unittest discover -s analysis -p 'test_*.py' -v

warehouse:
	UV_CACHE_DIR=$(UV_CACHE_DIR) uv run python scripts/build_warehouse.py

dev:
	@set -e; trap 'kill 0' INT TERM EXIT; \
	  GOCACHE=$(GOCACHE) go -C services/api run . & \
	  NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1 pnpm --dir apps/web dev --hostname 0.0.0.0 & \
	  wait

test:
	RUSTDOC="$$(rustup which rustdoc)" CARGO_HOME=$(CARGO_HOME) cargo test --workspace
	GOCACHE=$(GOCACHE) go -C services/api test ./...
	CARGO_HOME=$(CARGO_HOME) UV_CACHE_DIR=$(UV_CACHE_DIR) uv run python -m unittest discover -s analysis -p 'test_*.py' -v
	XDG_CACHE_HOME=$(PNPM_CACHE_DIR) pnpm --dir apps/web lint
	XDG_CACHE_HOME=$(PNPM_CACHE_DIR) pnpm --dir apps/web exec tsc --noEmit
	XDG_CACHE_HOME=$(PNPM_CACHE_DIR) GOCACHE=$(GOCACHE) PLAYWRIGHT_BROWSERS_PATH=$${PLAYWRIGHT_BROWSERS_PATH:-$${TMPDIR:-/tmp}/wavetrace-playwright-browsers} pnpm --dir apps/web test:e2e

lint:
	cargo fmt --all -- --check
	GOCACHE=$(GOCACHE) go -C services/api vet ./...
	XDG_CACHE_HOME=$(PNPM_CACHE_DIR) pnpm --dir apps/web lint
	UV_CACHE_DIR=$(UV_CACHE_DIR) uv run python -m compileall -q analysis scripts

build:
	CARGO_HOME=$(CARGO_HOME) cargo build --workspace --release
	GOCACHE=$(GOCACHE) go -C services/api build ./...
	XDG_CACHE_HOME=$(PNPM_CACHE_DIR) pnpm --dir apps/web build

benchmark:
	UV_CACHE_DIR=$(UV_CACHE_DIR) uv run python scripts/benchmark_pipeline.py

docker-up:
	docker compose up --build
