"""Speed sweeps as tables. Reading one is the way in for measurements that do
not come from a VIBXPERT, from any instrument or script that can write a CSV
file; writing one is the way out, to a spreadsheet or a script.

    rpm \\ Hz ;  0    ; 1.25  ; 2.5   …    frequencies in Hz, in even steps
    600       ;  0.01 ; 0.02  ; 0.31  …    a spectrum per row, at this speed,
    650       ;  0.01 ; 0.02  ; 0.35  …    in mm/s RMS

The table may stand the other way round, one spectrum per column: then its
first cell says so by starting with the frequency ("Hz", "Frequency \\ rpm").

Cells are separated by semicolons, tabs or commas. With one of the first two,
the numbers may have a decimal comma, as Excel writes them where that is the
custom. docs/measurement-files.md describes the format for its users.
"""

from __future__ import annotations

import csv
import hashlib
import io
import re
from collections.abc import Iterator

import numpy as np

from .sweep import Sweep, SweepError

_FREQUENCY = re.compile(r"hz|freq", re.IGNORECASE)
#: "rpm", "1/min", "min-1", "U/min", "Speed", "Drehzahl".
_SPEED = re.compile(r"rpm|min|speed|drehzahl", re.IGNORECASE)


def parse_csv(raw: bytes) -> Sweep:
    """Raises SweepError, which names the cell that is wrong where it can."""
    text = _decode(raw)
    delimiter = _delimiter(text)
    # A comma that does not separate cells is a decimal comma. The first cell
    # is words, and may have one of its own.
    decimal_comma = delimiter != "," and "," in text.partition(delimiter)[2]
    rows = _rows(text, delimiter)

    header_row, header = next(rows, (0, []))
    if len(header) < 2:
        raise _no_table()
    across = _numbers(header_row, header, decimal_comma, first_column=2)
    down, cells = [], []
    for row, line in rows:
        if len(line) != len(header):
            raise SweepError(
                "csv_row_length",
                f"Row {row} has {len(line)} cells, the first row {len(header)}",
                row=row,
                found=len(line),
                expected=len(header),
            )
        values = _numbers(row, line, decimal_comma)
        if (values[1:] < 0).any():
            column = int(np.argmax(values[1:] < 0)) + 2
            raise SweepError(
                "csv_negative",
                f"Row {row}, column {column} is negative; "
                "the table needs vibration velocity in mm/s, not decibels",
                row=row,
                column=column,
            )
        down.append(values[0])
        cells.append(values[1:])
    if not cells:
        raise _no_table()

    matrix, first_column = np.stack(cells), np.array(down)
    if _frequencies_down(header[0]):
        frequencies, speeds, matrix = first_column, across, np.ascontiguousarray(matrix.T)
    else:
        frequencies, speeds = across, first_column
    if (speeds < 0).any():
        value = f"{speeds.min():g}"
        raise SweepError("csv_speed", f"A speed cannot be negative: {value} rpm", value=value)
    n = len(speeds)
    return Sweep(
        content_sha256=hashlib.sha256(raw).hexdigest(),
        freq_axis=_even_axis(frequencies).tolist(),
        ref_speeds=speeds.tolist(),
        ref_loads=[0.0] * n,
        dates_unix=[0] * n,
        dates_human=[""] * n,
        y_matrix=matrix,
    )


def write_csv(
    frequencies: np.ndarray, speeds: np.ndarray, matrix: np.ndarray, *, decimal_comma: bool
) -> str:
    """The table with a spectrum per row, which `parse_csv` reads back. With
    decimal commas it has semicolons between its cells: a spreadsheet opens
    the kind that is the custom where it runs."""
    delimiter = ";" if decimal_comma else ","
    table = io.StringIO()
    np.savetxt(
        table,
        np.column_stack([speeds, matrix]),
        fmt="%.6g",
        delimiter=delimiter,
        header=delimiter.join(["rpm \\ Hz", *(f"{f:.9g}" for f in frequencies)]),
        comments="",
    )
    text = table.getvalue()
    return text.replace(".", ",") if decimal_comma else text


def _no_table() -> SweepError:
    return SweepError(
        "csv_no_table",
        "No table of spectra: the first row holds the frequencies in Hz, "
        "the first column the speeds in rpm",
    )


def _decode(raw: bytes) -> str:
    if raw.startswith((b"\xff\xfe", b"\xfe\xff")):  # "Unicode Text" from Excel
        return raw.decode("utf-16", errors="replace")
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:  # its plain CSV, in western Europe
        return raw.decode("cp1252", errors="replace")


def _delimiter(text: str) -> str:
    first_line = text.lstrip().partition("\n")[0]
    return next((d for d in "\t;" if d in first_line), ",")


def _rows(text: str, delimiter: str) -> Iterator[tuple[int, list[str]]]:
    """The rows that hold something, with their number in the file."""
    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    try:
        for line in reader:
            while line and not line[-1].strip():  # Excel fills rows up with empty cells
                line.pop()
            if line:
                yield reader.line_num, line
    except csv.Error as exc:  # an endless cell: not a table
        raise _no_table() from exc


def _numbers(
    row: int, line: list[str], decimal_comma: bool, *, first_column: int = 1
) -> np.ndarray:
    """The cells of a row from `first_column` (counted from 1) on."""
    line = cells = line[first_column - 1 :]
    if decimal_comma:
        # A dot groups thousands there: "1.500" must not become 1.5 rpm.
        cells = [cell.replace(",", ".") if "." not in cell else "" for cell in line]
    try:
        # numpy converts them all at once, which is most of the work.
        values = np.array(cells, dtype=np.float64)
        bad = int(np.argmin(np.isfinite(values))) if not np.isfinite(values).all() else None
    except ValueError:
        bad = next(i for i, cell in enumerate(cells) if not _is_number(cell))
    if bad is None:
        return values
    value = line[bad].strip()[:40]
    column = first_column + bad
    raise SweepError(
        "csv_not_a_number",
        f"Row {row}, column {column} is not a number: {value!r}",
        row=row,
        column=column,
        value=value,
    )


def _is_number(cell: str) -> bool:
    try:
        float(cell)
    except ValueError:
        return False
    return True


def _frequencies_down(first_cell: str) -> bool:
    """Whether the first column holds the frequencies: the first cell names
    them, and before the speeds if it names both."""
    frequency, speed = _FREQUENCY.search(first_cell), _SPEED.search(first_cell)
    return bool(frequency and (speed is None or frequency.start() < speed.start()))


def _even_axis(frequencies: np.ndarray) -> np.ndarray:
    """The axis as its lines were before they were rounded for the file."""
    n = len(frequencies)
    if n < 2:
        raise _no_table()
    axis = np.linspace(frequencies[0], frequencies[-1], n)
    step = (frequencies[-1] - frequencies[0]) / (n - 1)
    # Room for values rounded to one decimal at a step of 0.3125 Hz, not for a
    # line that is missing.
    if frequencies[0] < 0 or step <= 0 or (np.abs(frequencies - axis) >= step / 3).any():
        steps = np.diff(frequencies)
        odd = int(np.argmax(np.abs(steps - np.median(steps)))) + 1
        value = f"{frequencies[odd]:g}"
        raise SweepError(
            "csv_frequencies",
            f"The frequencies do not rise from 0 Hz or above in even steps; see {value} Hz",
            value=value,
        )
    return axis
