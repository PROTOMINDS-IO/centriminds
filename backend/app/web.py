"""Serving the web app: its files, how long browsers keep them, and the
headers every response carries.

One process answers everything. FastAPI's routes have /api; the built
single-page app (`Settings.web_dir`) has the rest, and any page address it
does not know as a file opens index.html, where the client-side router takes
over (FastAPI's `app.frontend`).
"""

from __future__ import annotations

import mimetypes

from fastapi import FastAPI
from starlette.datastructures import MutableHeaders
from starlette.middleware.gzip import GZipMiddleware
from starlette.types import ASGIApp, Message, Receive, Scope, Send

#: Scripts only from the app itself. Styles need 'unsafe-inline' for React's
#: style attributes; the 3D text library runs in blob: workers and loads its
#: code with importScripts.
CONTENT_SECURITY_POLICY = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self' blob:",
        "worker-src 'self' blob:",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)

#: HSTS is not among them: it belongs to the proxy that terminates TLS.
SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin",
}

# Python asks the Windows registry for these types, where other programs
# change them, and a script served as text/plain does not run.
for _suffix, _type in {
    ".js": "text/javascript",
    ".css": "text/css",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
}.items():
    mimetypes.add_type(_type, _suffix)


def _cache_control(path: str, status: int) -> str:
    """How long a browser may keep a file of the web app."""
    if status in (200, 206, 304):
        # Vite puts a hash of the content in these names.
        if path.startswith("/assets/"):
            return "public, max-age=31536000, immutable"
        # Fonts and pictures keep their names: a day.
        kind, _ = mimetypes.guess_type(path)
        if kind and kind.startswith(("font/", "image/")):
            return "public, max-age=86400"
    # The page itself is checked on every load, so an update shows at once.
    return "no-cache"


class HeadersMiddleware:
    """Security headers on every response, and Cache-Control on the web app's."""

    def __init__(self, app: ASGIApp, *, docs_path: str | None = None) -> None:
        self.app = app
        #: The API documentation page, which loads its scripts from a CDN.
        self.docs_path = docs_path

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        path: str = scope["path"]

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for name, value in SECURITY_HEADERS.items():
                    headers[name] = value
                if path != self.docs_path:
                    headers["Content-Security-Policy"] = CONTENT_SECURITY_POLICY
                if not path.startswith("/api/"):
                    headers.setdefault("Cache-Control", _cache_control(path, message["status"]))
            await send(message)

        await self.app(scope, receive, send_with_headers)


def add_headers_and_compression(app: FastAPI) -> None:
    # Level 5, not the default 9: on a spectrogram 9 takes 25 times as long
    # (half a second) to save another 12 %.
    app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=5)
    app.add_middleware(HeadersMiddleware, docs_path=app.docs_url)
