# Architecture

How CentriMinds is put together, below the overview in the
[README](../README.md#architecture).

## How a measurement flows through it

```mermaid
sequenceDiagram
    autonumber
    participant UI as Web app
    participant API as FastAPI
    participant FS as Uploads
    participant DB as SQLite

    UI->>API: POST /api/projects (.odx or .csv)
    API->>API: parse it, recognise the machine profile
    API->>FS: store it as <id>.odx (atomic write)
    API->>DB: Project row (shape, profile)
    API->>DB: AnalysisRun (results JSON) + auto annotations
    UI->>API: GET /projects/{id}/spectrogram/preview
    API-->>UI: down-sampled matrix (peaks kept)
    UI->>API: POST /projects/{id}/analyze (when the inputs changed since)
    UI->>API: GET /projects/{id}/analyses?limit=1
    API-->>UI: order lines, zones, rating, peaks
    Note over UI: Waterfall3D draws the surface<br/>and the analysis layers
```

In the code and the API a measurement is a *project*: the uploaded file with
its machine profile, analyses, annotations and notes.

The workspace asks for an analysis whenever the run's input fingerprint
(profile, the measurement's own parameters, pipeline version) differs from the
latest run's, so a profile edit shows up the next time the measurement opens.

A project also carries the rating of its newest run and that run's
fingerprint, so the list of measurements and a machine's history know which
ratings are out of date. They renew them one by one with
`GET /projects/{id}/condition`, which analyses first where it has to. What it
answers, the rating with its trend and every line at operating speed, is what
two measurements are compared by.


## A server or a program

One command line starts both (`backend/app/cli.py`):

- **`serve`**, which the Docker image runs: people sign in to accounts with
  passwords.
- **`open`**, which the download runs (`backend/app/desktop.py`): local mode,
  for the one person at that computer. It listens on 127.0.0.1, makes that
  person's account on the first start and opens the browser with a one-time
  ticket in the address (`backend/app/tickets.py`), which the web app
  exchanges for a normal session. A lock in the data folder keeps a second
  start from running a second instance: it opens another tab instead.
  PyInstaller packs the program with its own Python (`desktop/`).

The data folder is the same in both, so a backup of one restores into the
other.


## Data model

```mermaid
erDiagram
    USER ||--o{ PROJECT : owns
    USER ||--o{ MACHINE_PROFILE : "owns (NULL = built in)"
    MACHINE_PROFILE |o--o{ PROJECT : "analysed with"
    PROJECT ||--o| MEASUREMENT_METADATA : has
    PROJECT ||--o{ ANNOTATION : "user + auto"
    PROJECT ||--o{ ANALYSIS_RUN : "newest few kept"

    USER { int id string email json settings int token_version }
    PROJECT { int id string name string odx_hash datetime measured_at json machine_parameters json vibration_limits json severity }
    MACHINE_PROFILE { int id string name json data string builtin_key }
    ANALYSIS_RUN { int id string version text params_json text results_json }
    ANNOTATION { int id string annotation_type string author float freq_hz float rpm }
```

The schema belongs to the Alembic migrations in `backend/alembic/versions/`,
applied when the app starts, all of them or none; a copy of the database from
before stays in the data folder. A test checks that the migrated schema
matches the SQLAlchemy models.


## In the browser

```mermaid
flowchart LR
    subgraph routes["pages/ (React Router)"]
        login["Login · Register"]
        dash["Dashboard · Upload"]
        mach["Machines · MachineProfile · MachineHistory"]
        ws["Workspace<br/><i>lazy: carries three.js</i>"]
        rep["Report<br/><i>a page to print, no app around it</i>"]
        set["Settings"]
    end
    queries["hooks/queries.ts<br/>TanStack Query"] --> client["api/client.ts<br/>typed fetch, ApiError"]
    stores["store/ (zustand)<br/>auth · settings · view state"]
    routes --> queries
    routes --> stores
    ws --> cards["workspace/<br/>AnalysisDock (left) · ViewCard (right)"]
    ws --> scene["waterfall/Waterfall3D<br/>model.ts → surface.ts → mesh,<br/>AnalysisLayers, CameraRig, Axes,<br/>LabelLayer"]
    rep --> report["report/<br/>SpectrumChart, SpectrumMap"]
    mach & cards & rep --> charts["charts/<br/>velocity over speed and over time"]
    scene --> stores
    cards --> stores
```

`WaterfallModel` (`components/waterfall/model.ts`) is the one place that maps
frequency, speed and amplitude to scene coordinates; the surface, the
overlays, picking and the slice view all go through it. The surface has about
400 rows whatever the number of spectra: between two measured speeds it
follows the lines that move with the speed (`surface.ts`). Values are read
from the measured spectra, never from what is filled in.

What is written in the 3D view is on a flat canvas over it. The layers say
what to name and where (`<Label>`), and `sceneLabels.ts` finds each a place
that covers no other, for every frame; the report's charts use the same rules
(`lib/labelRows.ts`).

What the analysis found becomes sentences in `lib/findings.ts`, and what has
changed between two measurements in `lib/changes.ts`, for every page that
shows them.
