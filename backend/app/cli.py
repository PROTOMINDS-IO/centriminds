"""The command line, `python -m app <command>` (`centriminds` in the image and
in the download): `open` runs the app for this computer's user and opens the
browser (desktop.py; the same as no command), `serve` runs it as a server,
`backup` creates, verifies and restores data backups (backup.py), `users` lists
and adds accounts and sets new passwords (users.py).
"""

from __future__ import annotations

import argparse
import logging
import sys

from . import __version__
from .config import ConfigError, get_settings

DEFAULT_PORT = 3000


def serve(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(prog="centriminds serve", description="Run the server.")
    parser.add_argument("--host", default="127.0.0.1", help="address to listen on (%(default)s)")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="(%(default)s)")
    args = parser.parse_args(argv)

    from .db import check_database

    # What is wrong with the data is said before anything starts.
    get_settings().ensure_dirs()
    check_database()

    import uvicorn

    logging.getLogger("uvicorn.access").addFilter(_not_a_health_check)
    # log_config=None: the app's own log format for uvicorn's lines too. A
    # proxy in front is believed about client addresses only when
    # FORWARDED_ALLOW_IPS names it (uvicorn reads that itself).
    uvicorn.run(
        "app.main:app", host=args.host, port=args.port, log_config=None, server_header=False
    )
    return 0


def _not_a_health_check(record: logging.LogRecord) -> bool:
    """Leaves the container's health check, every ten seconds, out of the log."""
    return "/api/health" not in record.getMessage()


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    parser = argparse.ArgumentParser(prog="centriminds", description="CentriMinds")
    parser.add_argument("--version", action="version", version=__version__)
    parser.add_argument("command", nargs="?", choices=["open", "serve", "backup", "users"])
    # Only the first word is this parser's: each command has options of its own.
    args = parser.parse_args(argv[:1])
    rest = argv[1:]
    try:
        match args.command:
            case None | "open":
                from .desktop import main as desktop

                return desktop(rest)
            case "serve":
                return serve(rest)
            case "backup":
                from .backup import main as backup

                return backup(rest)
            case _:
                from .users import main as users

                return users(rest)
    except ConfigError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
