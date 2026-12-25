"""The licences of the Python side of a download, in one text: of Python
itself, of PyInstaller's start program, and of every package whose code the
bundle contains. Most of them ask for that wherever a copy goes."""

from __future__ import annotations

import re
import sys
import sysconfig
from importlib.metadata import distribution, packages_distributions
from pathlib import Path

LICENCE_FILE = re.compile(r"(licen[cs]e|copying|notice)", re.IGNORECASE)
RULE = "─" * 72


def _of_python() -> str:
    # Beside the standard library, or on Windows beside python.exe.
    folders = [sysconfig.get_path("stdlib"), sys.base_prefix]
    files = [Path(folder) / "LICENSE.txt" for folder in folders]
    return next(f for f in files if f.is_file()).read_text("utf-8")


def _of_package(name: str) -> str:
    package = distribution(name)
    texts = [
        file.read_text("utf-8").strip()
        for file in package.files or []
        if ".dist-info" in file.parts[0]
        and (LICENCE_FILE.match(file.name) or "licenses" in file.parts[1:-1])
    ]
    if not texts:
        raise SystemExit(f"{name}: no licence found")
    return "\n\n".join(texts)


def licences(modules: set[str]) -> str:
    """The text for a bundle with these top-level modules."""
    owners = packages_distributions()
    names = {name for module in modules for name in owners.get(module, [])} | {"pyinstaller"}
    parts = [("Python " + sys.version.split()[0], _of_python())]
    for name in sorted(names, key=str.lower):
        parts.append((f"{name} {distribution(name).version}", _of_package(name)))
    return "\n".join(f"{RULE}\n{title}\n{RULE}\n\n{text.strip()}\n" for title, text in parts)
