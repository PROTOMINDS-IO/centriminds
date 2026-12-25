# Everyday commands. Everything runs in Docker, so the host needs nothing
# but Docker (no local Python or Node toolchains).
.PHONY: help up down logs dev check check-backend check-frontend check-browsers check-reference check-samples check-infra format secrets
.DEFAULT_GOAL := help

# One-off containers on the mounted source tree. The backend venv is built
# inside the container (/tmp/venv), so no Linux venv lands in backend/.venv
# on the host. Keep the uv pin in step with the Dockerfile.
PY  = docker run --rm -v "$(CURDIR):/repo" -w /repo/backend -e UV_PROJECT_ENVIRONMENT=/tmp/venv python:3.14-slim sh -c
UV  = pip install -q --root-user-action=ignore uv==0.12.22 && uv sync --frozen -q
NODE = docker run --rm -v "$(CURDIR)/frontend:/app" -w /app node:24-alpine sh -c
# Pinned by digest; CI runs these targets too. Update them by hand (Dependabot
# does not see them), and keep SCAN in step with the log format of gitleaks.
# The actionlint image brings shellcheck for the `run:` scripts.
ACTIONLINT = rhysd/actionlint:1.7.12@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667
HADOLINT = hadolint/hadolint:v2.17.0@sha256:fcfb13bca1f605f3eb57d6afe57feb3451d1d4cbdfee1d3bdeeb3e7275b0f569
GITLEAKS = ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f
# The browsers come in Playwright's image, which has to be of the version that
# the lock file has of @playwright/test.
BROWSERS = PLAYWRIGHT_VERSION=$(shell sed -n '/"node_modules\/@playwright\/test"/,/"version"/s/.*"version": "\(.*\)".*/\1/p' frontend/package-lock.json) \
	docker compose -f frontend/e2e/compose.yml
# gitleaks only logs git's errors: it stops reading the history at the first
# one, yet still reports "no leaks found" and exits 0 (a worktree once passed
# like that after reading 0 commits). So the scan also fails when git
# complained ("[git]" in the log) or no commit was read.
SCAN = set -o pipefail; \
  gitleaks git . --config .gitleaks.toml --redact --no-banner --verbose 2>&1 | tee /tmp/scan.log || exit; \
  if grep -q '\[git\]' /tmp/scan.log || ! grep -Eq '(^|[^0-9])[1-9][0-9]* commits scanned' /tmp/scan.log; then \
    echo 'make secrets: gitleaks did not read the whole history (see above); failing instead of reporting no leaks' >&2; exit 1; \
  fi

help:          ## list the targets (this text)
	@awk 'BEGIN { FS = ":.*## " } /^[a-z-]+:.*## / { printf "  %-16s %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

up:            ## build and start the app on http://localhost:3000
	docker compose up -d --build --wait --remove-orphans

down:          ## stop the app (data stays in the named volume)
	docker compose down

logs:          ## follow the app's log
	docker compose logs -f

dev:           ## hot-reloading UI on http://localhost:5173 (Vite, with the app's API)
	docker compose --profile dev up vite

check: check-backend check-frontend   ## the code checks CI runs, locally

check-backend: ## ruff and pytest (in Docker)
	$(PY) "$(UV) && uv run ruff check . ../desktop && uv run ruff format --check . ../desktop && uv run pytest"

check-frontend: ## tsc, ESLint, knip, Prettier, Vitest and the build (in Docker)
	$(NODE) "npm ci --no-audit --no-fund && npm run check && npm run build"

# The app on an empty volume of its own, and the browsers in a container beside
# it (frontend/e2e/compose.yml); both are removed afterwards.
check-browsers: ## the app in Chrome, Firefox and Safari's engine (in Docker): [ARGS="upload --project=Chrome"]
	$(BROWSERS) build --quiet
	$(BROWSERS) run --rm tests $(ARGS); result=$$?; \
		[ $$result = 0 ] || $(BROWSERS) logs --tail 100 centriminds; \
		$(BROWSERS) down --volumes --remove-orphans; exit $$result

# Checks against the data of real machines, which stays outside the repository:
# REFERENCE_DIR holds their profiles (.json) and their .odx sweeps
# (tests/test_reference_data.py). Mounted read-only.
check-reference: ## analysis checks on real data: REFERENCE_DIR=/path/to/data
	@test -n "$(REFERENCE_DIR)" || { echo "usage: make check-reference REFERENCE_DIR=/path/to/data" >&2; exit 2; }
	docker run --rm -v "$(CURDIR)/backend:/app" -v "$(abspath $(REFERENCE_DIR)):/reference:ro" \
		-e REFERENCE_DIR=/reference -w /app -e UV_PROJECT_ENVIRONMENT=/tmp/venv python:3.14-slim \
		sh -c "$(UV) && uv run pytest -q tests/test_reference_data.py"

# The parser tests for real .odx exports (tests/test_odx_parser.py), which
# are skipped without them: ODX_SAMPLE_DIR is a folder holding the sample
# files those tests name. Mounted read-only, like REFERENCE_DIR.
check-samples: ## parser tests on real .odx exports: ODX_SAMPLE_DIR=/path/to/samples
	@test -n "$(ODX_SAMPLE_DIR)" || { echo "usage: make check-samples ODX_SAMPLE_DIR=/path/to/samples" >&2; exit 2; }
	docker run --rm -v "$(CURDIR)/backend:/app" -v "$(abspath $(ODX_SAMPLE_DIR)):/samples:ro" \
		-e ODX_SAMPLE_DIR=/samples -w /app -e UV_PROJECT_ENVIRONMENT=/tmp/venv python:3.14-slim \
		sh -c "$(UV) && uv run pytest -q -rs tests/test_odx_parser.py"

check-infra:   ## the GitHub workflows, the Dockerfile and the Compose file (in Docker)
	docker run --rm -v "$(CURDIR):/repo:ro" -w /repo $(ACTIONLINT) -color
	docker run --rm -i $(HADOLINT) hadolint - < Dockerfile
	docker compose --profile dev config --quiet

format:        ## apply ruff and prettier formatting
	$(PY) "$(UV) && uv run ruff check --fix . ../desktop && uv run ruff format . ../desktop"
	$(NODE) "npm ci --no-audit --no-fund && npx prettier --write ."

# In a linked worktree (git worktree) .git is a file pointing into the main
# checkout's .git, outside the mounted directory, so git on the host finds
# that repository directory and it is mounted as well. Both keep their host
# paths, so the pointer resolves in the container as it does outside. A
# plain checkout has its .git inside the first mount already.
secrets:       ## scan every commit for secrets (gitleaks, .gitleaks.toml)
	@git_dir="$$(git rev-parse --path-format=absolute --git-common-dir)" || exit; \
	case "$$git_dir" in "$(CURDIR)"/*) set -- ;; *) set -- -v "$$git_dir:$$git_dir:ro" ;; esac; \
	docker run --rm -v "$(CURDIR):$(CURDIR):ro" "$$@" -w "$(CURDIR)" \
		--entrypoint sh $(GITLEAKS) -c "$(SCAN)"
