# the-epube dev-stack Makefile — follows the house pattern
# (~/Projects/house-patterns/templates/Makefile).
#
# Contract: every compose-stack project exposes at least
#   help env dev up down logs ps shell build test clean
# and `make` with no arguments prints the help.
#
# Deviations from the house template, deliberate:
# - compose variables live in `.env` (template: `.env-dist`), the name this
#   project has always used — compose.dev.yaml reads it via env_file too.
# - the frontend asset build (`node build.js`, formerly `npm run build`) is
#   `make assets`, not `make build`; `build` stays the image build.

-include config.mk  # optional, per-machine, gitignored: set DC = ... to skip detection

ifeq ($(origin DC), undefined)
# Driver detection, evaluated once per make run. Prefer `docker compose` when
# a daemon is actually reachable (docker CLI present AND socket readable —
# presence alone is not enough), else fall back to podman-compose.
# Escape hatches, in precedence order:
#   make DC="podman-compose -f compose.dev.yaml" dev   (one-off)
#   config.mk with a DC line                           (per-machine, permanent)
# Both drivers take -p/-f/--env-file as GLOBAL flags, before the subcommand.
DC := $(shell if docker compose version >/dev/null 2>&1 && { test -r /var/run/docker.sock || test -n "$$DOCKER_HOST" || test -r "$$XDG_RUNTIME_DIR/docker.sock"; }; then echo "docker compose"; else echo "podman-compose"; fi) -p $(notdir $(CURDIR)) -f compose.dev.yaml --env-file .env
endif

# Fresh clones need node_modules before any node/npx target runs; the stamp
# keeps `npm ci` from re-running on every make invocation.
NODE_STAMP := .node-modules.stamp

$(NODE_STAMP): package.json package-lock.json
	npm ci
	touch $(NODE_STAMP)

.PHONY: help env dev up down logs ps shell build assets watch tsc phpstan test test-integration autoload clean

.DEFAULT_GOAL := help

help:  ## Show available commands
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-18s %s\n", $$1, $$2}'

env:  ## Guard: .env exists (cp .env-dist .env)
	@test -f .env || { echo "missing .env — cp .env-dist .env"; exit 1; }

dev: env  ## Build + start the stack, follow app logs
	$(DC) up --build -d
	$(DC) logs -f app

up: env  ## Build + start the stack, detached
	$(DC) up --build -d

down: env  ## Stop the stack; dev volumes are KEPT
	$(DC) down

logs: env  ## Follow app logs
	$(DC) logs -f app

ps: env  ## Show stack state (plain `ps`: podman-compose rejects `ps -a`)
	$(DC) ps

shell: env  ## Interactive shell in the app container
	$(DC) exec $(shell [ -t 0 ] || echo -T) app sh  # -T when stdin is a pipe: podman-compose would otherwise hang allocating a tty

build: env  ## (Re)build the images
	$(DC) build

# ── npm scripts, transplanted from package.json ─────────────────────────────

assets: $(NODE_STAMP)  ## Build frontend assets (js/, dist/, worker.js) — was `npm run build`
	node build.js

watch: $(NODE_STAMP)  ## Rebuild frontend assets on change — was `npm run watch`
	node build.js --watch

tsc: $(NODE_STAMP)  ## TypeScript check — was `npx tsc` per AGENTS.md
	npx tsc

phpstan:  ## Static analysis — was `npm run phpstan`
	./vendor/bin/phpstan --memory-limit=2G --error-format=raw analyze .

test:  ## Unit tests with coverage — was `npm run phpunit`
	XDEBUG_MODE=coverage ./vendor/bin/phpunit tests/

test-integration:  ## Integration tests — was `npm run phpunit:integration`
	./tests_integration/run.sh

autoload:  ## Regenerate the composer autoloader — was `npm run autoload`
	composer dump-autoload --optimize

clean: env  ## Stop the stack AND DESTROY dev volumes (down -v)
	$(DC) down -v