"""Match detected peaks to the orders of a machine profile's components.

For each peak, the expected frequency of every component order at that
block's speed is computed and the closest match within `tolerance_hz` wins.
Peaks beyond the tolerance window are returned as unattributed
(source_id=None) rather than dropped, so they stay visible to the user: the
web app's peak table lists them as "Unattributed".

Orders cross, and the closest one there may be one that carries nothing. So a
peak goes to the closest order that is ever about as high on its own
(`orders.track_lines`), and to the highest if none is. An order that runs
beside a stronger one all the way, as a scroll's does beside the bowl's, has
no height to go by and stays in.

The mains take a second look, as a bowl turning at 3000 rpm vibrates at their
50 Hz. Where both could be, a peak is the mains' if it is about as high as the
speed-independent line they draw through the sweep, and the rotating part's if
it stands well above that. Without such a line to go by, the closer one wins,
and the part where the spectra cannot tell the two apart.
"""

from __future__ import annotations

import math
from collections.abc import Iterable, Sequence
from dataclasses import dataclass

from ..physics.kinematics import Excitation, Machine
from .orders import OrderLine
from .peak_detection import PeakHit
from .stationary import KIND_ELECTRICAL, StationaryLine

#: A peak up to this many times as high as a line can still be that line's; one
#: that adds as much again to it would bring it there.
SWELL = 2.0


@dataclass(frozen=True)
class AttributedPeak:
    block_idx: int
    rpm: float
    freq_hz: float
    amplitude: float
    source_id: str | None  # a component key
    harmonic: int  # the order; 0 if unattributed
    expected_freq_hz: float | None
    delta_hz: float | None
    confidence: float  # 0..1; 1 means exact match, 0 means at/over tolerance


def _nearest(
    excitations: Iterable[Excitation], freq_hz: float, tolerance_hz: float
) -> Excitation | None:
    best = min(excitations, key=lambda e: abs(e.freq_hz - freq_hz), default=None)
    return best if best and abs(best.freq_hz - freq_hz) <= tolerance_hz else None


def attribute_peaks(
    peaks: list[PeakHit],
    machine: Machine,
    *,
    tolerance_hz: float = 0.5,
    max_harmonic: int = 10,
    resolution_hz: float = 0.0,
    stationary: Sequence[StationaryLine] = (),
    lines: Sequence[OrderLine] = (),
) -> list[AttributedPeak]:
    """Attribute each peak to its nearest excitation source within tolerance,
    of the tracked `lines` to one that can be as high.

    Confidence is `1 - delta_hz / tolerance_hz`, clamped to [0, 1]. Peaks
    further than `tolerance_hz` from any source are returned with
    `source_id=None`, `harmonic=0`, and `confidence=0.0`.
    """
    if tolerance_hz <= 0:
        raise ValueError("tolerance_hz must be positive")
    mains_lines = [s for s in stationary if s.kind == KIND_ELECTRICAL and s.source]
    height = {
        (m.component, m.order): math.inf if line.is_hidden else line.peak_amp
        for line in lines
        for m in line.members
    }
    at_speed: dict[float, tuple[list[Excitation], list[Excitation]]] = {}

    def part_of(peak: PeakHit, parts: list[Excitation]) -> Excitation | None:
        near = [e for e in parts if abs(e.freq_hz - peak.freq_hz) <= tolerance_hz]
        heights = {e: height.get((e.source_id, e.order), math.inf) for e in near}
        highest = max(heights.values(), default=0.0)
        enough = min(peak.amplitude / SWELL, highest)
        as_high = [e for e in near if heights[e] >= enough]
        return _nearest(as_high, peak.freq_hz, tolerance_hz)

    def source_of(peak: PeakHit) -> Excitation | None:
        if peak.rpm not in at_speed:
            parts: list[Excitation] = []
            supply: list[Excitation] = []
            for e in machine.excitations(peak.rpm, max_harmonic):
                (parts if machine.is_mechanical(e.source_id) else supply).append(e)
            at_speed[peak.rpm] = parts, supply
        parts, supply = at_speed[peak.rpm]
        part = part_of(peak, parts)
        line = min(mains_lines, key=lambda s: abs(s.freq_hz - peak.freq_hz), default=None)
        if line and abs(line.freq_hz - peak.freq_hz) <= max(tolerance_hz, line.width_hz / 2):
            if part and peak.amplitude > SWELL * line.median_amp:
                return part
            return Excitation(line.source or "", line.order or 1, line.freq_hz)
        mains = _nearest(supply, peak.freq_hz, tolerance_hz)
        if part and mains:
            closer = abs(part.freq_hz - peak.freq_hz) - abs(mains.freq_hz - peak.freq_hz)
            return mains if closer > resolution_hz else part
        return part or mains

    out: list[AttributedPeak] = []
    for peak in peaks:
        source = source_of(peak)
        delta = abs(source.freq_hz - peak.freq_hz) if source else None
        out.append(
            AttributedPeak(
                block_idx=peak.block_idx,
                rpm=peak.rpm,
                freq_hz=peak.freq_hz,
                amplitude=peak.amplitude,
                source_id=source.source_id if source else None,
                harmonic=source.order if source else 0,
                expected_freq_hz=source.freq_hz if source else None,
                delta_hz=delta,
                confidence=0.0 if delta is None else max(0.0, 1.0 - delta / tolerance_hz),
            )
        )
    return out
