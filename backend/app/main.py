"""FastAPI application entry point: the API, and the web app if it is built in.

Run with `python -m app serve` (cli.py), or with `uvicorn app.main:app
--reload` while working on it. Startup (`lifespan`) applies pending database
migrations before the first request is served.
"""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from . import __version__
from .config import get_settings
from .db import get_engine, run_migrations
from .errors import AppError, app_error_handler
from .routers import analyses, auth, instance, machines, projects, samples, spectrograms
from .web import add_headers_and_compression

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger(__name__)

#: Room for the form fields and boundaries around an uploaded file.
FORM_OVERHEAD_BYTES = 1024 * 1024


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    get_engine()  # creates the data directory; Alembic creates the database
    run_migrations()
    yield
    # Once its last connection is closed, SQLite has everything in app.db and
    # no log beside it: a copy of that one file is complete.
    get_engine().dispose()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="CentriMinds API",
        version=__version__,
        lifespan=lifespan,
        docs_url="/docs" if settings.api_docs else None,
        redoc_url=None,
        openapi_url="/openapi.json" if settings.api_docs else None,
        # Cuts off a body that can only be too large while it arrives; the
        # upload itself checks the file's exact size (routers/projects.py).
        max_body_size=settings.max_upload_bytes + FORM_OVERHEAD_BYTES,
    )
    add_headers_and_compression(app)
    app.add_exception_handler(AppError, app_error_handler)
    for module in (instance, auth, projects, spectrograms, analyses, machines, samples):
        app.include_router(module.router)

    if settings.web_dir.is_dir():
        # After every route above: only what none of them answers is looked
        # up as a file, and index.html opens for page addresses.
        app.frontend("/", directory=settings.web_dir, fallback="index.html")
    else:
        log.info("No web app in %s: serving the API only", settings.web_dir)
    return app


app = create_app()
