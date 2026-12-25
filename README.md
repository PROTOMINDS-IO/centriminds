# CentriMinds

[![CI](https://github.com/protominds-io/centriminds/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/protominds-io/centriminds/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/protominds-io/centriminds)](https://github.com/protominds-io/centriminds/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Vibration analysis for decanter centrifuges, in 3D.** Open a speed sweep, a
VIBXPERT / Omnitrend `.odx` export or a CSV table from any other instrument,
and CentriMinds draws it as an interactive waterfall with the machine's order
lines on it. It rates the vibration against your machine's limits, suggests
resonance zones, tells mains-related lines from the machine's own, says in
plain sentences what stands out and what has changed since the last
measurement, and puts it all in a report to print.

Free and open source. It runs on your own computer, in English and German, and
your measurements stay there.

![The workspace: on the left the rating and what stands out, on the right the 3D waterfall with the names of its strongest lines, a structural mode, a possible resonance and a note](docs/images/workspace.webp)

<sub>Screenshots show a synthetic sweep with made-up numbers.</sub>

[Get started](#get-started) · [Why it matters](#why-it-matters) ·
[Features](#features) · [For developers](#for-developers) ·
[Documentation](#documentation) · [License](#license)

## Get started

There is nothing to install: unpack CentriMinds and start it. It opens in your
browser and works without an internet connection. No measurement at hand? *Load
sample data* adds a made-up decanter with three analysed run-ups.

### Windows

1. Download
   [centriminds-windows-x64.zip](https://github.com/protominds-io/centriminds/releases/latest/download/centriminds-windows-x64.zip)
   and extract it (right-click, *Extract All*).
2. Double-click `CentriMinds.exe`. Windows does not know the program yet:
   choose *More info*, then *Run anyway*.

### macOS

In the Terminal, on a Mac with an Apple chip (`macos-x64` with an Intel one):

```bash
curl -L https://github.com/protominds-io/centriminds/releases/latest/download/centriminds-macos-arm64.tar.gz | tar xz
centriminds/centriminds
```

### Linux

```bash
curl -L https://github.com/protominds-io/centriminds/releases/latest/download/centriminds-linux-x64.tar.gz | tar xz
centriminds/centriminds
```

(`linux-arm64` on ARM.)

### Docker

For a server and several people, or wherever you prefer a container. With
Docker and Compose v2:

```bash
git clone https://github.com/protominds-io/centriminds
cd centriminds
docker compose up -d --build --wait
```

Then open http://localhost:3000 and create your account: the first one, after
which sign-up is closed. Without Git, get the files with *Code*, *Download ZIP*
at the top of this page.

Where your data is, updates, backups and the warnings of Windows and macOS:
[docs/desktop.md](docs/desktop.md). Other computers, HTTPS and accounts:
[docs/self-hosting.md](docs/self-hosting.md).

> [!NOTE]
> CentriMinds supports the judgement of the people responsible for a machine.
> It replaces neither the manufacturer's limits nor the machine's own
> protection.

## Why it matters

- **The whole sweep at a glance.** A run-up is hundreds of spectra. Instead
  of reading them one by one to find where an order line crosses a natural
  frequency, CentriMinds shows the sweep as one surface and names the
  crossings ("Bowl 1× crosses it at 2,280 rpm").
- **The machine's knowledge stays with the machine.** Gear ratios, pulleys,
  belt lengths and known modes live in a profile, not in an engineer's head
  or a spreadsheet. Every later measurement of that machine reuses it, and
  uploads pick their profile automatically.
- **A rise shows before an alarm does.** Each measurement is compared with the
  machine's last one, so that a level that has doubled is noticed while it is
  still a good one.
- **A rating by your machine's own limits.** ISO 20816-3 has vibration zones
  for many machines, but not for decanters. Enter the limits from the machine's
  manual once, in its profile, and all of its measurements are rated against
  them. Until then general limits count, and the rating says so.
- **Private by design.** It runs where you start it. Measurement files stay
  on your own disk, and the browser makes no third-party requests.

## Features

| | |
| --- | --- |
| **Measurements** | VIBXPERT / Omnitrend `.odx` exports and CSV tables, one or many at a time. Each is analysed as it comes in, and the list shows every rating. A file that cannot be read is refused with the row and column to look at. Formats: [docs/measurement-files.md](docs/measurement-files.md). |
| **Condition rating** | Overall RMS velocity (10–1000 Hz, Parseval sum of the spectrum lines) for every spectrum, rated at operating speed (≥ 90 % of the sweep's top speed): good, usable, alarm, shutdown. The limits are the machine's own, from its profile or entered for one measurement. Until there are any, they are 4.5, 9.3 and 14.7 mm/s: the upper ends of the typical ranges in ISO 20816-1, where large machines on flexible supports lie. The *vibration over speed* chart shows the whole sweep against the zones. |
| **What stands out** | The findings in sentences, the urgent ones first: a level that is reached, speeds the machine should not stay at, the strongest line at operating speed with its usual cause and what to check, lines that ignore the speed. Rules of thumb that say where to look first. |
| **A machine over time** | Any two measurements of a machine side by side: what has changed, in sentences; the vibration over speed; every line at operating speed. Below them, the vibration of all measurements since the first. A change counts as significant from a quarter of the alarm level, as ISO 20816 counts a quarter of its zone boundary B/C. Only measurements at the same sensor position and in the same direction are compared, and where the two were taken at different speeds, it says so. |
| **Report and export** | A report of two or three pages, to print or to save as PDF: the rating, what stands out and what has changed, the vibration over speed, the spectrum at operating speed, a map of all spectra, the strongest lines, your annotations and notes. The spectra as a CSV table at full resolution, and the 3D view as an image. |
| **3D waterfall** | Frequency × speed × amplitude, on a linear or log scale, in perspective or from above (a spectrogram), full screen. It opens with the frequencies where there is something to see, and one click shows the rest. The strongest lines carry their names. Point at the surface to read a value; the hovered speed's spectrum opens as a 2D slice; a frequency or speed window zooms in, in finer lines. Overlays: order lines, resonance zones, speed-independent lines, structural modes, source peaks, alarm/shutdown planes and annotations. Where a browser cannot draw in 3D (no WebGL, as on some remote desktops), a flat map of the same spectra takes its place. |
| **Colour schemes** | Viridis, Magma, Ocean, Teal and Graphite, each in a dark and a light version. The colours start where a line stands out of the noise, so weak lines show beside strong ones while the heights stay true; they can also show the noise, or follow the height. |
| **Machine profiles** | A machine's drive train as parameters (gear ratios, pulleys, belt lengths, differential speed, mains frequency) and components whose speeds are formulas of the bowl speed, plus its vibration limits, operating points, structural modes, known resonance zones and the text that identifies the machine in an export's path. Started from a template or imported from a profile file (`.json`), edited with live formula checks. Uploads pick their profile automatically. Format: [docs/machine-profiles.md](docs/machine-profiles.md). |
| **Order analysis** | Every component order drawn across the sweep, lines the resolution cannot separate merged, the amplitude tracked along each; *possible resonance zones* where several lines swell at one frequency, ranked; speed-independent lines classified as mains, a known structural mode or unexplained; peaks matched to component orders. |
| **Annotations** | Frequency and speed lines, frequency zones, notes pinned to a point on the surface and order lines, saved with the measurement; a suggested zone is kept with one click. |
| **Accounts** | Email/password sign-in; measurements are private to their owner. Per-account settings: theme (dark, light, device), language, 3D view defaults, name, password. A password change or *Sign out everywhere* ends the other sessions. |
| **English and German** | The whole interface, including numbers, dates and units (decimal comma, U/min). |

![The view from above: order lines fan out with the speed, the mains' lines are upright, a possible resonance is a band across them, and the panel on the left lists what was found](docs/images/waterfall-top.webp)

## For developers

Working on the code (`make dev`, `make check`, …) is described in
[CONTRIBUTING.md](CONTRIBUTING.md). Every claim below points at the code that
backs it.

| | |
| --- | --- |
| **Automated checks on every push and PR** | Backend: ruff (lint and format) and pytest. Frontend: TypeScript, ESLint, knip (no unused code or dependencies), Prettier, Vitest, production build. Workflows and container files: actionlint, shellcheck, hadolint. The Docker image built, started and smoke-tested. ([ci.yml](.github/workflows/ci.yml)) |
| **Tried in real browsers** | The same run uses that image the way people do, in Chrome, Firefox and Safari's engine, on a computer and on a phone: set it up, upload, read the 3D view, compare, print the report, change the password. Every page is checked for people who use a screen reader or a keyboard ([axe](https://github.com/dequelabs/axe-core)), and an error in the browser's console fails the test. ([frontend/e2e](frontend/e2e)) |
| **Releases that were tried** | A release builds the downloads for five systems and starts each on a machine that did not build it: open, analyse, back up, restore, stop, find everything again. Only then is it published, with checksums and a signed statement of where it was built. ([release.yml](.github/workflows/release.yml), [smoke_test.py](desktop/smoke_test.py)) |
| **The same commands as CI** | `make check` and `make check-browsers` run the same checks in Docker, so a contributor needs nothing but Docker. ([Makefile](Makefile)) |
| **Tests without customer data** | The tests generate synthetic `.odx` files; checks against the data of real machines run separately, with that data mounted read-only (`make check-reference`). ([conftest.py](backend/tests/conftest.py)) |
| **Schema under control** | Alembic migrations applied at startup; a test fails if the models and the migrated schema ever drift apart. ([test_migrations.py](backend/tests/test_migrations.py)) |
| **Secret scanning** | gitleaks scans the whole history in CI, and fails loudly if it could not read all of it instead of reporting "no leaks". ([Makefile](Makefile), [.gitleaks.toml](.gitleaks.toml)) |
| **Supply chain** | GitHub Actions pinned to commit SHAs, the gitleaks image pinned by digest, lockfiles for npm and uv, CI with read-only permissions, weekly Dependabot updates. ([ci.yml](.github/workflows/ci.yml), [dependabot.yml](.github/dependabot.yml)) |
| **Typed end to end** | Pydantic schemas are the API contract, mirrored by TypeScript types; SQLAlchemy's typed ORM; German translations typed against the English source. |
| **Backups that are checked** | One command writes a consistent snapshot of the database and the uploads while the app keeps running; every archive carries checksums, and a restore verifies them before it touches the data and keeps what it replaces. ([backup.py](backend/app/backup.py), [docs/self-hosting.md](docs/self-hosting.md#backups)) |

### Security

To report a vulnerability, see [SECURITY.md](SECURITY.md), which also has
advice for running your own instance.

- Safe without any settings: only the computer it runs on can reach it, it
  signs sessions with a random secret of its own, and sign-up closes once the
  first account exists. The download has no sign-in: the program opens the
  browser with a key that works once ([tickets.py](backend/app/tickets.py)).
- Passwords hashed with bcrypt; JWT sessions, which a password change ends on
  every other device; measurements scoped to their owner.
- Sign-in and sign-up are rate limited per client IP; a proxy is believed
  about that address only when it is named
  ([docs/self-hosting.md](docs/self-hosting.md#on-a-server)).
- Content-Security-Policy, `nosniff`, referrer and permissions policies on
  every response ([web.py](backend/app/web.py)).
- The container runs as a non-root user without capabilities on a read-only
  file system; it writes only to its data volume and `/tmp`.
- No third-party requests from the browser (the 3D labels' font is
  self-hosted).
- CI scans every commit for committed secrets (gitleaks, `.gitleaks.toml`).

### Architecture

One process and a data directory. A FastAPI app answers `/api`, serves the
single-page app, and keeps everything in one SQLite database plus the
uploaded files. The download is that process with its own Python, and the
Docker image has it in a container; on a server, a reverse proxy goes in front
for HTTPS.

```mermaid
flowchart LR
    browser(["Browser<br/>React SPA + three.js"])

    subgraph host["Your computer or server"]
        subgraph app["centriminds (program or container)"]
            web["web.py<br/>the built web app<br/>security headers · compression"]
            api["FastAPI routers<br/>auth · projects · spectrograms<br/>analyses · machines"]
            parser["io/<br/>.odx and .csv readers"]
            cache["spectrogram cache<br/>LRU of parsed arrays"]
            pipeline["analysis/<br/>pipeline"]
            physics["physics/ + profiles.py<br/>machine profiles, formulas"]
        end
        subgraph data["data folder or volume"]
            db[("SQLite<br/>WAL")]
            files[("uploads<br/>*.odx")]
        end
    end

    browser -- "http://localhost:3000" --> web
    browser -- "/api" --> api
    api --> parser --> files
    api --> cache --> parser
    api --> pipeline
    pipeline --> cache
    pipeline --> physics
    api --> db
```

#### The analysis pipeline

`analysis/pipeline.py` runs one sweep against one machine profile, in about
0.1–0.2 s for a typical sweep (234 spectra × 3200 lines):

```mermaid
flowchart TD
    odx["spectra<br/>(spectrogram cache)"] --> peaks["peak_detection<br/>peaks per spectrum"]
    profile["machine profile"] --> machine["physics/kinematics<br/>compile component speed formulas"]
    peaks --> stationary["stationary<br/>speed-independent lines:<br/>mains · structural · unexplained"]
    peaks --> attribution["attribution<br/>peaks matched to component orders"]
    orders --> attribution
    stationary --> attribution
    machine --> orders["orders<br/>order lines across the sweep,<br/>amplitude tracked along each"]
    odx & stationary --> orders
    orders --> zones["orders<br/>possible resonance zones"]
    orders & attribution --> operating["operating<br/>every line at operating speed,<br/>to compare measurements by"]
    odx --> severity["decanter_severity<br/>overall velocity, rating at<br/>operating speed"]
    profile --> modes["structural modes<br/>checked against the sweep"]
    attribution & orders & zones & stationary & severity & operating & modes --> run[("AnalysisRun<br/>results JSON")]
```

More diagrams (request flow, data model, frontend structure) are in
[docs/architecture.md](docs/architecture.md).

### Tech stack

| Layer | |
| --- | --- |
| Frontend | React 19, React Router 8, TanStack Query 5, zustand 5, three.js with react-three-fiber 9 / drei 10, Tailwind CSS 4, Vite 8, TypeScript 6 |
| Backend | Python 3.14, FastAPI, Pydantic 2, SQLAlchemy 2 (typed ORM), Alembic, NumPy, SciPy |
| Storage | SQLite (WAL, foreign keys enforced) and the uploaded measurement files |
| Serving | uvicorn, packed with PyInstaller for the downloads and in one container for Docker |
| Quality | Playwright + axe, Vitest + Testing Library, pytest, ESLint 10, ruff, Prettier, knip, actionlint, shellcheck, hadolint, gitleaks, GitHub Actions, Dependabot |

TypeScript stays on 6.0 until `typescript-eslint` supports the TypeScript 7
native compiler.

## Documentation

- [docs/desktop.md](docs/desktop.md): the download: starting it, your data,
  updates and backups.
- [docs/self-hosting.md](docs/self-hosting.md): Docker: settings, a server,
  accounts, backups and updates.
- [docs/measurement-files.md](docs/measurement-files.md): what can be
  uploaded: VIBXPERT exports, and CSV tables from anything else.
- [docs/machine-profiles.md](docs/machine-profiles.md): the machine profile
  format.
- [CHANGELOG.md](CHANGELOG.md): what is new in each version.
- [CONTRIBUTING.md](CONTRIBUTING.md): development workflow, project layout,
  conventions, checks, releases.
- [docs/architecture.md](docs/architecture.md): request flow, data model,
  frontend structure.
- [SECURITY.md](SECURITY.md): reporting a vulnerability, running your own
  instance safely.

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). Issues and pull requests use the
templates in `.github/`.

## License

[MIT](LICENSE) © 2026 Protominds – Maximilian Hummel und Abdullah Shams GbR.
