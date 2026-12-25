"""Reads a measurement as it was uploaded: a VIBXPERT export (odx_parser.py) or
a table in a CSV file (csv_table.py)."""

from __future__ import annotations

from pathlib import Path

from .csv_table import parse_csv
from .odx_parser import parse_odx
from .sweep import Sweep


def read_sweep(source: Path | bytes) -> Sweep:
    """The measurement in a file, or in a file's content; raises SweepError.

    The content tells which it is, not the name: an .odx is a list of
    sections, each under a title that starts with #.
    """
    raw = source.read_bytes() if isinstance(source, Path) else source
    return parse_odx(raw) if raw.lstrip()[:1] == b"#" else parse_csv(raw)
