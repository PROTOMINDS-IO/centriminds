"""Rating a speed sweep: its overall vibration velocity against limits.

The limits are RMS velocities in mm/s, measured on the housings of the main
bearings, and split the scale into four zones:

    good        below `good_below`: what a machine in good order shows
    usable      below `alarm_at`: fine for running without a time limit
    alarm       below `shutdown_at`: only until the cause can be removed
    shutdown    from there on: enough to damage the machine

Whoever knows the machine enters what its manual says (`VibrationLimits`, in
its profile or for one measurement). Until then GENERAL_LIMITS count.

The overall velocity of one spectrum is computed from its lines (Parseval):
``v_rms = sqrt(sum(A_i^2))`` for RMS-scaled lines, ``sqrt(sum(A_i^2) / 2)``
for peak-scaled lines, over the evaluation band.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

import numpy as np

from ..physics.profile import VibrationLimits

ZONE_GOOD = "good"
ZONE_USABLE = "usable"
ZONE_ALARM = "alarm"
ZONE_SHUTDOWN = "shutdown"

AMPLITUDE_RMS = "rms"
AMPLITUDE_PEAK = "peak"
ALLOWED_AMPLITUDE_SCALES = {AMPLITUDE_RMS, AMPLITUDE_PEAK}


#: For a machine whose own limits nobody has entered. ISO 20816-3 has zone
#: boundaries for many machines, but not for decanters. For those left out,
#: ISO 20816-1 (annex C) names the range each boundary usually lies in: A/B
#: 0.71 to 4.5 mm/s, B/C 1.8 to 9.3, C/D 4.5 to 14.7. Small machines are at the
#: lower end, large ones on flexible supports, as decanters are, at the upper.
GENERAL_LIMITS = VibrationLimits(good_below=4.5, alarm_at=9.3, shutdown_at=14.7)

#: Whose limits a rating used.
LimitsFrom = Literal["general", "machine", "measurement"]


def zone_for(velocity_mm_s: float, limits: VibrationLimits) -> str:
    if velocity_mm_s < limits.good_limit:
        return ZONE_GOOD
    if velocity_mm_s < limits.alarm_at:
        return ZONE_USABLE
    if velocity_mm_s < limits.shutdown_at:
        return ZONE_ALARM
    return ZONE_SHUTDOWN


class NotRatableError(ValueError):
    """The measurement does not cover the rating band (no rating possible)."""

    def __init__(self, band_lo_hz: float, band_hi_hz: float) -> None:
        super().__init__(
            f"The spectra have no lines between {band_lo_hz:g} and {band_hi_hz:g} Hz, "
            "so this measurement cannot be rated against vibration limits."
        )
        #: The requested band, for clients that word the message themselves.
        self.band_lo_hz = band_lo_hz
        self.band_hi_hz = band_hi_hz


def overall_velocity(
    freq_axis: np.ndarray,
    z_matrix: np.ndarray,
    *,
    band_lo_hz: float,
    band_hi_hz: float,
    amplitude_scale: str = AMPLITUDE_RMS,
) -> np.ndarray:
    """Overall RMS velocity (mm/s) of every block within the band."""
    if amplitude_scale not in ALLOWED_AMPLITUDE_SCALES:
        raise ValueError(f"amplitude_scale must be one of {sorted(ALLOWED_AMPLITUDE_SCALES)}")
    mask = (freq_axis >= band_lo_hz) & (freq_axis <= band_hi_hz)
    if not mask.any():
        raise NotRatableError(band_lo_hz, band_hi_hz)
    energy = (z_matrix[:, mask] ** 2).sum(axis=1)
    if amplitude_scale == AMPLITUDE_PEAK:
        energy = energy / 2.0
    return np.sqrt(energy)


@dataclass(frozen=True)
class DecanterSeverity:
    zone: str
    #: Highest overall velocity at operating speed; this is what gets rated.
    velocity_mm_s: float
    operating_rpm: float
    #: Highest overall velocity anywhere in the speed sweep (incl. transients).
    sweep_max_mm_s: float
    sweep_max_rpm: float
    sweep_max_zone: str
    good_below: float
    alarm_at: float
    shutdown_at: float
    limits_from: LimitsFrom
    band_lo_hz: float
    band_hi_hz: float
    amplitude_scale: str
    #: Per-block overall velocity against RPM, for the trend chart.
    trend_rpm: list[float] = field(default_factory=list)
    trend_mm_s: list[float] = field(default_factory=list)


def compute_decanter_severity(
    freq_axis: np.ndarray,
    ref_speeds: np.ndarray,
    z_matrix: np.ndarray,
    *,
    limits: VibrationLimits = GENERAL_LIMITS,
    limits_from: LimitsFrom = "general",
    band_lo_hz: float = 10.0,
    band_hi_hz: float = 1000.0,
    amplitude_scale: str = AMPLITUDE_RMS,
    operating_speed_fraction: float = 0.9,
) -> DecanterSeverity:
    """Rate a speed sweep against vibration limits.

    The rating uses the blocks at operating speed (RPM at or above
    ``operating_speed_fraction`` × the sweep maximum), because limits describe
    steady operation. The sweep maximum is reported alongside so resonance
    crossings during run-up / coast-down stay visible.
    """
    # Reported band: what the export actually covers (e.g. 10-400 Hz).
    hi = min(band_hi_hz, float(freq_axis.max())) if freq_axis.size else band_hi_hz
    v = overall_velocity(
        freq_axis,
        z_matrix,
        band_lo_hz=band_lo_hz,
        band_hi_hz=band_hi_hz,
        amplitude_scale=amplitude_scale,
    )
    top_rpm = float(ref_speeds.max())
    operating = ref_speeds >= operating_speed_fraction * top_rpm
    op_idx = np.flatnonzero(operating)
    op_best = int(op_idx[v[op_idx].argmax()])
    sweep_best = int(v.argmax())

    order = np.argsort(ref_speeds, kind="stable")
    return DecanterSeverity(
        zone=zone_for(float(v[op_best]), limits),
        velocity_mm_s=float(v[op_best]),
        operating_rpm=float(ref_speeds[op_best]),
        sweep_max_mm_s=float(v[sweep_best]),
        sweep_max_rpm=float(ref_speeds[sweep_best]),
        sweep_max_zone=zone_for(float(v[sweep_best]), limits),
        good_below=limits.good_limit,
        alarm_at=limits.alarm_at,
        shutdown_at=limits.shutdown_at,
        limits_from=limits_from,
        band_lo_hz=band_lo_hz,
        band_hi_hz=hi,
        amplitude_scale=amplitude_scale,
        trend_rpm=[round(float(x), 1) for x in ref_speeds[order]],
        trend_mm_s=[round(float(x), 3) for x in v[order]],
    )
