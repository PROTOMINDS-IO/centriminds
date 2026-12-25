"""The spectrum at operating speed, line by line: what comparing measurements
of one machine goes by, as the lines say which part of it has changed."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

from ..physics.kinematics import Machine
from .attribution import AttributedPeak
from .orders import OrderLine, search_width
from .spectrogram import SpectrumArrays


@dataclass(frozen=True)
class LineReading:
    #: The order line's (orders.py).
    id: str
    freq_hz: float
    #: None where a stronger line beside it hides it.
    amplitude: float | None


@dataclass(frozen=True)
class UnexplainedPeak:
    freq_hz: float
    amplitude: float


@dataclass(frozen=True)
class OperatingSpectrum:
    rpm: float
    lines: list[LineReading]
    #: Peaks that match no part of the machine, the highest first.
    unexplained: list[UnexplainedPeak]


def read_operating_spectrum(
    spec: SpectrumArrays,
    machine: Machine,
    lines: Sequence[OrderLine],
    peaks: Sequence[AttributedPeak],
    rpm: float,
    *,
    window_hz: float,
) -> OperatingSpectrum:
    """Every order line's amplitude at `rpm`, a speed of the sweep.

    A detected peak counts for the line it was matched to. Lines too low to be
    detected beside the strongest one are read off the spectrum, so that a line
    does not seem gone because another has grown.
    """
    freq = spec.freq_axis
    here = [p for p in peaks if p.rpm == rpm]
    # A sweep can dwell at its top speed: the highest value it reached there.
    spectrum = spec.z_matrix[spec.ref_speeds == rpm].max(axis=0)
    hz = machine.frequencies_hz(rpm)
    half = search_width(freq, window_hz)

    readings: list[LineReading] = []
    for line in lines:
        lead = line.members[0]
        f = hz[lead.component] * lead.order
        if not freq[0] <= f <= freq[-1]:
            continue
        orders = {(m.component, m.order) for m in line.members}
        own = [p.amplitude for p in here if (p.source_id, p.harmonic) in orders]
        amplitude = max(own) if own else _own_height(freq, spectrum, f, half, here)
        readings.append(LineReading(line.id, round(f, 4), amplitude))

    unexplained = sorted(
        (UnexplainedPeak(p.freq_hz, p.amplitude) for p in here if p.source_id is None),
        key=lambda p: -p.amplitude,
    )
    return OperatingSpectrum(rpm=rpm, lines=readings, unexplained=unexplained)


def _own_height(
    freq: np.ndarray,
    spectrum: np.ndarray,
    f: float,
    half: float,
    peaks: Sequence[AttributedPeak],
) -> float | None:
    """The highest value within ±half of a frequency; None if that is a peak
    of another line, or the flank of one."""
    lo = np.searchsorted(freq, f - half)
    hi = np.searchsorted(freq, f + half, side="right")
    at = int(lo + spectrum[lo:hi].argmax())
    height = float(spectrum[at])
    flank = height < max(spectrum[max(at - 1, 0)], spectrum[min(at + 1, freq.size - 1)])
    return None if flank or any(p.freq_hz == freq[at] for p in peaks) else height
