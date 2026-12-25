"""Build the download for the system this runs on: the app with its own Python,
to be unpacked and started without installing anything.

    (cd frontend && npm ci && npm run build)    # the web app that goes in
    uv run --project backend --no-default-groups --group desktop python desktop/build.py

Writes desktop/dist/centriminds-<system>-<processor>.zip (or .tar.gz). What
is built on one system does not start on an older one; for Linux the release
workflow therefore builds on an old one.
"""

from __future__ import annotations

import platform
import shutil
import sys
import tarfile
from pathlib import Path

import PyInstaller.__main__

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DIST = HERE / "dist"

sys.path.insert(0, str(ROOT / "backend"))
from app import __version__  # noqa: E402

SYSTEM = {"win32": "windows", "darwin": "macos", "linux": "linux"}[sys.platform]
PROCESSOR = {"amd64": "x64", "x86_64": "x64", "arm64": "arm64", "aarch64": "arm64"}[
    platform.machine().lower()
]


def _nobodys(entry: tarfile.TarInfo) -> tarfile.TarInfo:
    """Without the account that built it, which means nothing elsewhere."""
    entry.uid = entry.gid = 0
    entry.uname = entry.gname = ""
    return entry


def main() -> None:
    if not (ROOT / "frontend" / "dist" / "index.html").is_file():
        sys.exit("The web app is missing: run `npm ci && npm run build` in frontend/ first.")
    PyInstaller.__main__.run(
        [
            str(HERE / "centriminds.spec"),
            "--noconfirm",
            "--log-level=WARN",
            f"--distpath={DIST}",
            f"--workpath={HERE / 'build'}",
        ]
    )
    folder = DIST / "centriminds"
    readme = (HERE / "README.txt").read_text("utf-8").replace("{version}", __version__)
    # Notepad and an old Windows want a mark and their own line ends.
    encoding, newline = ("utf-8-sig", "\r\n") if SYSTEM == "windows" else ("utf-8", "\n")
    (folder / "README.txt").write_text(readme, encoding, newline=newline)
    shutil.copyfile(ROOT / "LICENSE", folder / "LICENSE.txt")

    archive = DIST / f"centriminds-{SYSTEM}-{PROCESSOR}"
    if SYSTEM == "windows":
        print(shutil.make_archive(str(archive), "zip", DIST, "centriminds"))
    else:
        with tarfile.open(f"{archive}.tar.gz", "w:gz") as tar:
            tar.add(folder, "centriminds", filter=_nobodys)
        print(f"{archive}.tar.gz")


if __name__ == "__main__":
    main()
