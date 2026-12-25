"""What the readers of measurement files return: the spectra of one speed
sweep, or the error that says why there are none."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import numpy as np

#: The first second a date cannot name any more (year 10000).
_END_OF_DATES = 253_402_300_800


class SweepError(ValueError):
    """The file cannot be read as a measurement. `code` and `params` are those
    of the API error it becomes (errors.py)."""

    def __init__(self, code: str, message: str, **params: Any) -> None:
        super().__init__(message)
        self.code = code
        self.params = params


@dataclass(frozen=True)
class Sweep:
    """`y_matrix` is the stack of spectra, shape (N, len(freq_axis)), in mm/s
    RMS; all of them share `freq_axis` in Hz.

    The `header_*` fields are what an `.odx` says about itself above the
    spectra (Omnitrend tree path, export date, format version), each only if
    it does.
    """

    content_sha256: str
    freq_axis: list[float]
    ref_speeds: list[float]
    ref_loads: list[float]
    dates_unix: list[int]
    dates_human: list[str]
    y_matrix: np.ndarray
    header_path: str | None = None
    header_export_human: str | None = None
    header_format_version: str | None = None

    @property
    def measured_at(self) -> datetime | None:
        """When the recording began, if the file dates its spectra."""
        known = [seconds for seconds in self.dates_unix if 0 < seconds < _END_OF_DATES]
        return datetime.fromtimestamp(min(known), UTC) if known else None

    def as_numpy(self) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """Return numpy arrays suitable for analysis; `y_matrix` is the
        parsed array itself, not a copy.

        Returns (freq_axis[bins], ref_speeds[N], y_matrix[N, bins], ref_loads[N]).
        """
        return (
            np.asarray(self.freq_axis, dtype=np.float64),
            np.asarray(self.ref_speeds, dtype=np.float64),
            self.y_matrix,
            np.asarray(self.ref_loads, dtype=np.float64),
        )
