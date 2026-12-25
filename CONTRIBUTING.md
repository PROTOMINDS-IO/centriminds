# Contributing

## Running it

Docker with Compose v2 is all you need. Clone
https://github.com/protominds-io/centriminds and, from the repository root:

```bash
make up        # build and start → http://localhost:3000
make down      # stop (data stays in the centriminds_data volume)
make logs      # follow the logs
make           # list every target
```

`make up` rebuilds the image, so run it again after a change. For hot
reload while working on the UI, run `make dev`: the Vite dev server in a
container on http://localhost:5173, forwarding `/api` to the app (Compose
starts that too if it is not running). `make dev` keeps its own
`node_modules` in a volume; the one in `frontend/` belongs to whichever side
installed it last (the Docker checks install the Linux build), so run
`npm ci` before switching to the host's Node.

Without Docker, start the API in `backend/` (Python 3.14 and uv) and Vite in
`frontend/` (Node 24), then open http://localhost:5173:

```bash
API_DOCS=true uv run uvicorn app.main:app --reload --port 3000   # in backend/
npm ci && npm run dev                                            # in frontend/
```

The API's interactive documentation is then at http://localhost:3000/docs.

Measurement files and machine data are customer data and not part of the
repository — no machine's numbers belong in the code either: they live in
machine profiles, in the database. The backend tests generate synthetic
`.odx` files with made-up numbers (`backend/tests/conftest.py`). Two targets
run the tests that need real data, each with its folder mounted read-only:

```bash
make check-samples ODX_SAMPLE_DIR=/path/to/samples
make check-reference REFERENCE_DIR=/path/to/data
```

The first runs the parser tests for real exports
(`backend/tests/test_odx_parser.py`; the folder holds the sample `.odx`
files they name), which are skipped otherwise. The second checks the
analysis against the data of real machines: a folder with their profiles, as
*Machines* exports them (`.json`), and their `.odx` sweeps
(`backend/tests/test_reference_data.py`).

## Checks

```bash
make check     # the code checks CI runs: ruff, pytest, tsc, ESLint, knip, Prettier, Vitest, build
make check-browsers  # the app as people use it, in Chrome, Firefox and Safari's engine (Playwright)
make format    # apply ruff and Prettier formatting
make check-infra  # the workflows, the Dockerfile and the Compose file (actionlint, shellcheck, hadolint)
make secrets   # scan every commit for secrets, as CI does (gitleaks)
```

`make secrets` also works from a linked worktree, and it fails when gitleaks
could not read the whole history instead of reporting no leaks.

The browser tests are in `frontend/e2e/`. They start the app from its image on
an empty volume and need nothing that is running. `ARGS` goes to Playwright:
`make check-browsers ARGS="view3d --project=Chrome"` runs a part of them. What
a failed test saw is in `frontend/test-results/`. While writing one, let it use
an app that is running already, in a browser window you can watch:

```bash
cd frontend && npm ci && npx playwright install
BASE_URL=http://localhost:5173 npx playwright test -c e2e --no-deps --project=Chrome --ui
```

That app needs `ALLOW_REGISTRATION=true`, because the tests sign up accounts of
their own, and `AUTH_ATTEMPTS_PER_MINUTE=1000`.

CI (`.github/workflows/ci.yml`) runs all of these and smoke-tests the Docker
image. It must be green before a pull request is merged. Nothing is
deployed from this repository: a merge changes `main` and nothing else.

The Release workflow (`.github/workflows/release.yml`) also runs for a pull
request that touches `desktop/`, the backend or the Dockerfile: it builds the
downloads for every system and tries each of them, and publishes nothing.

## Releases

1. In a pull request: raise the version in `backend/app/__init__.py` and
   `backend/pyproject.toml`, run `uv lock` in `backend/`, and give the version
   its section in `CHANGELOG.md`, written for the people who use CentriMinds.
2. Once it is merged, start the
   [Release workflow](https://github.com/protominds-io/centriminds/actions/workflows/release.yml)
   on `main` with *Run workflow*.

It builds the downloads, tries each on a machine that did not build it, and
creates the tag and the release with that section as its notes. The Docker
image follows in a job of its own. If a build or a trial fails, nothing is
published: fix it, and start the workflow again.

To build the download for your own system (Node 24 and uv):

```bash
(cd frontend && npm ci && npm run build)
uv run --project backend --no-default-groups --group desktop python desktop/build.py
python3 desktop/smoke_test.py desktop/dist/centriminds/centriminds
```

## Branches, commits and pull requests

- Branch from `main` (`feature/…`, `fix/…`, `chore/…`, `docs/…`).
- Write commit subjects as conventional commits, with a scope where it
  helps: `feat(frontend): …`, `fix(backend): …`, `docs: …`; mark breaking
  changes with `!`. Explain the why in the body.
- Pull requests are rebased onto `main`, which keeps the history linear.
  The pull request template asks for the what, the why and a short
  checklist; bugs and feature ideas start from the issue forms.

## Project layout

```
backend/app/
  main.py              app factory: routers, the built web app
  cli.py               the command line: open, serve, backup, users
  desktop.py           `centriminds` on one's own computer: opens the browser
  tickets.py           how that browser gets in without a password
  web.py               security headers, caching, compression
  config.py            settings from the environment (pydantic-settings)
  db.py                engine (SQLite pragmas), sessions, startup migrations
  models.py            database tables (SQLAlchemy typed ORM)
  schemas.py           API request/response shapes (Pydantic): the public contract
  auth.py, ratelimit.py  sign-in, JWT sessions, per-IP limits on auth endpoints
  errors.py            AppError: HTTP errors with a code the UI translates
  routers/             one module per resource; thin HTTP layer
  analysis/            the pipeline above, one module per stage
  physics/             machine profile format, formula language, speeds, templates
  profiles.py          profiles in the database: built-ins, recognition
  io/                  readers: .odx, CSV tables
  backup.py            `centriminds backup create|verify|restore`
  users.py             `centriminds users list|add|password|disable|enable`
  samples.py           the sample data: a made-up decanter and its run-ups
backend/alembic/versions/   schema migrations (applied at startup)
backend/tests/              pytest; synthetic .odx files

frontend/src/
  api/                 typed fetch client + DTO types (mirror schemas.py)
  i18n/                useI18n (t, fmt); en/ is the source, de/ is typed against it
  hooks/               React Query hooks, presence (exit animations), …
  lib/                 theme, colour schemes, severity zones, ticks, motion
  store/               zustand stores (auth, settings, workspace view state)
  components/ui/       shared primitives: icons, controls, Panel, Reveal, …
  components/waterfall/  the 3D view: model, surface, scene parts, overlays,
                       camera, axes, display settings, slice, legend
  components/workspace/  the floating cards around the 3D view
  components/charts/   vibration velocity against its limits, over speed and time
  components/history/  a machine's measurements compared
  components/report/   the charts of the printed report
  components/machines/ the machine profile editor
  components/          app components (ConditionPanel, MachineInfoCard, …)
  pages/               routes
frontend/e2e/          the browser tests (Playwright)

desktop/               the download: PyInstaller build, its readme, smoke test
docs/                  the download, self-hosting, machine profiles,
                       architecture, screenshots
```

## Conventions

These keep changes safe:

- **API changes**: add fields to `schemas.py` and `api/types.ts`; keep old
  fields until the frontend no longer reads them. New tables or columns get
  a new Alembic migration.
- **UI**: build from `components/ui/` (Panel, controls, icons, CommitInput)
  instead of one-off styling.
- **Colours**: only the tokens in `src/index.css`, defined by role and
  flipped with the theme (`<html data-theme>`): `ink-*` neutrals (50 =
  strongest text … 950 = page), `accent-*`, `edge/NN` for hairlines and
  overlays (never `white/…`), `zone-*`, `primary`. No hex in components; the
  WebGL scene picks its palette with `useResolvedTheme()`. Colours handed to
  WebGL as numbers (vertex and instance colours) must be linear light
  (`colormap(…, 'linear')` or `setRGB(…, SRGBColorSpace)`), or they render
  paler than CSS draws them.
- **Text**: no user-visible string in components. Add a key to
  `src/i18n/en/<area>.ts` and its translation to `src/i18n/de/<area>.ts`,
  then `t('area.key')`; numbers, units and dates go through `fmt`. German
  uses the formal "Sie".
- **Errors**: the backend raises `AppError(status, code, message, params)`;
  give each new code a message in `src/i18n/*/errors.ts`.
- **3D view**: position everything through `WaterfallModel`; never map
  coordinates by hand.
- **Tests**: backend in `backend/tests/` (pytest), frontend next to the code
  as `*.test.ts(x)` (Vitest). `make check` stays green.

In addition:

- **Comments** explain why and give the context a reader needs, not what
  the next line does. Each module starts with a short header saying what it
  is for. Prose is British English (colour, behaviour); identifiers follow
  the libraries (`color`).
- **Database changes** go into a new migration. The schema starts from one
  migration, `0001_initial_schema.py`; the next change becomes `0002`: run
  `uv run alembic revision --rev-id 0002 -m "what changes"` in `backend/`,
  write both `upgrade()` and `downgrade()`, change `app/models.py` to
  match, then `make format`. Migrations run when the API starts.
  `backend/tests/test_migrations.py` upgrades a fresh database to head
  (update the revision it expects) and compares the migrated schema with
  the models (Alembic's `compare_metadata`), so a model change without its
  migration, or the other way round, fails the tests. A migration that
  changes data gets a test of its own there.
- **Settings** a user can change live in `user.settings`: add the field to
  `UserSettings` and `UserSettingsUpdate` (`backend/app/schemas.py`) and to
  `api/types.ts`, then its default to `DEFAULT_SETTINGS`
  (`frontend/src/store/settingsStore.ts`); stored accounts pick up the
  default without a migration.
- **German texts** are typed against the English ones and use the formal
  "Sie"; have a native speaker read new or changed wording.
- **Unused code** is deleted, not commented out; knip fails the frontend
  check on unused files, exports and dependencies.
- **Dependencies** are updated by Dependabot every week (`.github/dependabot.yml`).
  Node and Python are upgraded by hand, in all places at once:
  - Node: the `Dockerfile`, the `vite` service in `docker-compose.yml`,
    `node-version` in both workflows, `NODE` in the `Makefile`, and
    `@types/node` and `engines` in `frontend/package.json`;
  - Python: the `Dockerfile`, `python-version` in both workflows, every
    `python:` image in the `Makefile`,
    and `requires-python` and ruff's `target-version` in
    `backend/pyproject.toml`;
  - then the versions this file and the README (tech stack) name.

  uv is pinned the same way, in the `Dockerfile`, the `Makefile` and both
  workflows. `required-version` in `backend/pyproject.toml`
  names only the oldest uv that works, because Dependabot brings its own.
- **Secrets** never go into the repository: `.env` files are ignored and CI
  runs gitleaks on every commit. Fake credentials in tests that gitleaks
  flags should follow the allowlisted patterns in `.gitleaks.toml`.

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).
Security problems are reported privately; see [SECURITY.md](SECURITY.md).
