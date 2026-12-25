# syntax=docker/dockerfile:1
#
# CentriMinds in one image: the web app is built first, and the API process
# serves it (backend/app/web.py). Everything it keeps is in /data.

# The bundle is the same for every platform: build it on the builder's own.
FROM --platform=$BUILDPLATFORM node:24-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund
COPY frontend ./
RUN npm run build

FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/srv \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    PATH="/opt/venv/bin:$PATH" \
    DATA_DIR=/data

WORKDIR /srv

# The app writes only to /data (the database, the uploads, its own secret).
# Code and venv stay root-owned, so the process that serves requests cannot
# change them.
RUN useradd --system --uid 1000 --create-home appuser \
    && mkdir -p /data \
    && chown appuser:appuser /data

# Dependencies first (cached layer), exactly as locked in uv.lock. uv is
# mounted for this step only, so it is not shipped in the image (keep the
# pin in step with the Makefile and CI); its download cache persists
# between builds as a BuildKit cache mount.
COPY backend/pyproject.toml backend/uv.lock ./
RUN --mount=from=ghcr.io/astral-sh/uv:0.12.22,source=/uv,target=/bin/uv \
    --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-install-project

COPY backend/alembic.ini ./
COPY backend/alembic ./alembic
COPY backend/app ./app
COPY --from=web /web/dist ./web

# `docker exec centriminds centriminds backup …` (backend/app/cli.py).
RUN printf '#!/bin/sh\nexec python -m app "$@"\n' > /usr/local/bin/centriminds \
    && chmod 755 /usr/local/bin/centriminds

LABEL org.opencontainers.image.title="CentriMinds" \
      org.opencontainers.image.description="Vibration analysis for decanter centrifuges, in 3D" \
      org.opencontainers.image.source="https://github.com/PROTOMINDS-IO/centriminds" \
      org.opencontainers.image.licenses="MIT"

USER 1000
VOLUME /data
EXPOSE 3000

# Migrations run before the app answers, which takes a while on a small
# machine: hence the start period, probed every 2 s so `docker compose up
# --wait` returns soon after. Python asks: the slim image has no curl.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=2s --retries=3 \
    CMD ["python", "-c", "from urllib.request import urlopen; urlopen('http://127.0.0.1:3000/api/health', timeout=4)"]

ENTRYPOINT ["centriminds"]
CMD ["serve", "--host", "0.0.0.0", "--port", "3000"]
