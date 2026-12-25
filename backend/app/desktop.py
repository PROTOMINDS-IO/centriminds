"""The app for one person on their own computer, `centriminds` without a
command: what a double click on the downloaded program runs.

It serves on an address only this computer can reach and opens the browser
there, signed in by a ticket instead of a password (tickets.py). Started again
while it runs, it opens another browser tab and leaves the rest to the first.
"""

from __future__ import annotations

import argparse
import ctypes
import getpass
import logging
import os
import secrets
import socket
import sys
import threading
import time
import traceback
import webbrowser
from collections.abc import Callable
from pathlib import Path

import uvicorn
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import __version__
from .auth import get_user_by_email, hash_password
from .config import ConfigError, Settings, get_settings
from .db import check_database, open_session
from .models import User
from .tickets import create_ticket

HOST = "127.0.0.1"
DEFAULT_PORT = 3000
#: Not an address mail could go to: it only names the account.
LOCAL_EMAIL = "me@localhost"

#: In the data directory. The first is locked for as long as an instance uses
#: the directory, the second says where to find that instance.
LOCK_FILE = "desktop.lock"
ADDRESS_FILE = "desktop.address"
#: How long a second start waits for the first to be ready.
START_SECONDS = 60


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(
        prog="centriminds open",
        description="Run CentriMinds on this computer and open it in the browser.",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=DEFAULT_PORT,
        help="another one is used if this one is taken (%(default)s)",
    )
    parser.add_argument(
        "--no-browser", action="store_true", help="print the address instead of opening it"
    )
    args = parser.parse_args(argv)
    try:
        return _run(args.port, _print_address if args.no_browser else _open_browser)
    except KeyboardInterrupt:  # Ctrl+C: the server has stopped in good order
        return 0
    except (ConfigError, OSError, OverflowError) as exc:
        print(f"error: {exc}", file=sys.stderr)
    except SystemExit:
        pass  # the server did not start, and has logged why
    except Exception:
        traceback.print_exc()
    _keep_window()
    return 1


def _run(port: int, show: Callable[[str], None]) -> int:
    # Before the settings are read: what the web app and its sessions go by.
    os.environ["LOCAL_MODE"] = "true"
    os.environ.setdefault("JWT_EXPIRE_DAYS", "90")
    get_settings.cache_clear()
    settings = get_settings()
    settings.ensure_dirs()
    check_database()
    address_file = settings.data_dir / ADDRESS_FILE

    lock = _lock(settings.data_dir / LOCK_FILE)
    if lock is None:
        address = _address_of_the_other(address_file)
        print(f"CentriMinds is already running at {address}")
        show(_with_ticket(address, settings))
        return 0

    address_file.unlink(missing_ok=True)  # left over from a crash
    sock = _listen(port)
    address = f"http://{HOST}:{sock.getsockname()[1]}"

    def ready() -> None:
        print(
            f"CentriMinds {__version__} is running at {address}\n"
            f"Your data is in {settings.data_dir}\n\n"
            "Keep this window open while you use it. To stop, close the window or press Ctrl+C.\n",
            flush=True,
        )
        ticket = _with_ticket(address, settings)
        address_file.write_text(f"{address}\n")
        # A thread, as some browsers do not return the call at once.
        threading.Thread(target=show, args=(ticket,), daemon=True).start()

    # The window is for the person who opened it: it shows problems only.
    logging.basicConfig(level=logging.WARNING, format="%(levelname)s: %(message)s")
    from .main import app

    try:
        _Server(uvicorn.Config(app, log_config=None, access_log=False), ready).run([sock])
    finally:
        address_file.unlink(missing_ok=True)
        os.close(lock)
    return 0


class _Server(uvicorn.Server):
    """Says when it is ready to be visited."""

    def __init__(self, config: uvicorn.Config, ready: Callable[[], None]) -> None:
        super().__init__(config)
        self._ready = ready

    async def startup(self, sockets: list[socket.socket] | None = None) -> None:
        await super().startup(sockets)
        self._ready()


def _lock(path: Path) -> int | None:
    """Lock a file until this process ends, however it ends. None if another
    process has it."""
    fd = os.open(path, os.O_RDWR | os.O_CREAT, 0o600)
    try:
        if sys.platform == "win32":
            import msvcrt

            msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
        else:
            import fcntl

            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError, PermissionError:
        os.close(fd)
        return None
    return fd


def _address_of_the_other(address_file: Path) -> str:
    """Where the running instance is; waits while it is still starting, as
    after two double clicks."""
    deadline = time.monotonic() + START_SECONDS
    while time.monotonic() < deadline:
        try:
            address = address_file.read_text()
        except OSError:
            address = ""
        if address.endswith("\n"):  # written to its end
            return address.strip()
        time.sleep(0.2)
    raise ConfigError(
        f"another CentriMinds uses {address_file.parent} and does not answer; "
        "close it, or restart the computer"
    )


def _listen(port: int) -> socket.socket:
    """A socket on `port`, or on any free one if something else is there."""
    if _answers(port):
        port = 0
    sock = socket.socket()
    if sys.platform == "win32":
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
    else:  # free again at once after a stop
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        sock.bind((HOST, port))
    except OSError:
        if port == 0:
            raise
        sock.bind((HOST, 0))
    return sock


def _answers(port: int) -> bool:
    """Whether a program listens there already. Binding alone does not tell
    everywhere: macOS allows it next to one that listens on every address."""
    with socket.socket() as probe:
        probe.settimeout(0.5)
        return probe.connect_ex((HOST, port)) == 0


def _with_ticket(address: str, settings: Settings) -> str:
    with open_session() as session:
        return f"{address}/#ticket={create_ticket(local_account(session), settings)}"


def local_account(session: Session) -> User:
    """The account of this computer's user, made on first use. Data restored
    from a server's backup has none: then it is the oldest one in there."""
    user = (
        get_user_by_email(session, LOCAL_EMAIL)
        or session.scalars(select(User).where(User.is_active).order_by(User.id)).first()
    )
    if user is None:
        try:
            name = getpass.getuser()
        except OSError:
            name = ""
        # A password nobody knows; `centriminds users password` sets another,
        # for data that moves to a server.
        password_hash = hash_password(secrets.token_urlsafe(32))
        user = User(email=LOCAL_EMAIL, name=name, password_hash=password_hash)
        session.add(user)
        session.commit()
    return user


def _keep_window() -> None:
    """The window a double click opens on Windows closes with the program, and
    whatever it said would be gone: wait for a key if it is that window."""
    if sys.platform == "win32":
        processes = (ctypes.c_uint * 1)()
        if ctypes.windll.kernel32.GetConsoleProcessList(processes, 1) == 1:
            input("Press Enter to close this window.")


def _print_address(address: str) -> None:
    print(f"Open this address in your browser within ten minutes:\n{address}\n", flush=True)


def _open_browser(address: str) -> None:
    if sys.platform.startswith("linux"):
        if not (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
            _print_address(address)  # else a text browser might open in this window
            return
        if getattr(sys, "frozen", False):
            # The program's own libraries are not for the browser (PyInstaller
            # keeps what the variable was).
            original = os.environ.pop("LD_LIBRARY_PATH_ORIG", None)
            os.environ.pop("LD_LIBRARY_PATH", None)
            if original is not None:
                os.environ["LD_LIBRARY_PATH"] = original
    if not webbrowser.open(address):
        _print_address(address)
