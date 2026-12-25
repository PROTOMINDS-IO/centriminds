"""Order lines, order tracking and resonance zones of a speed sweep.

An **order line** is where one order of one component lies at every speed of
the sweep: k × |speed| / 60 Hz. In a waterfall these are the rays from the
origin a vibration engineer draws by hand ("Bowl 1×", "Scroll 3×"). Lines
the measurement cannot tell apart — closer than a Hann window's main lobe
(4 frequency lines) at two speeds of the sweep — are drawn as one, e.g.
"Bowl + Scroll 1×" when the differential speed is small.

**Order tracking** reads the amplitude along each mechanical line, spectrum
by spectrum: the highest frequency line within the matching window. A line's
peak is the highest of these readings that is its own, and not that of a
stronger line which crosses it.

A **resonance zone** is a frequency range where tracked lines swell as they
pass through it: a natural frequency amplifying whatever crosses it. A bump
on one line can be chance; bumps on several independent lines at the same
frequency are the signature. Readings taken where a line crosses another,
or a speed-independent line (the mains), and those on the flank of a
stronger line are not the line's own and are left out. Each zone carries the
lines that support it.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field

import numpy as np
from scipy.ndimage import median_filter
from scipy.signal import find_peaks

from ..physics.kinematics import Machine
from .spectrogram import SpectrumArrays
from .stationary import StationaryLine

#: Lines closer than this many frequency lines are one line (Hann main lobe).
COINCIDENT_LINES = 4
#: Polyline samples across the sweep's speed range.
LINE_SAMPLES = 64
#: A resonance zone spans at most ±10 % around a bump (a damping ratio of
#: 5 % gives a half-power bandwidth of ±5 %; zones gather several orders).
ZONE_HALF_WIDTH = 0.1


@dataclass(frozen=True)
class LineMember:
    component: str
    order: int


@dataclass
class OrderLine:
    id: str
    #: The component orders drawn as this line (coincident ones merged).
    members: list[LineMember]
    #: "mechanical" or "electrical".
    kind: str
    rpm: list[float]
    freq_hz: list[float]
    #: Amplitude along the line at each measured speed (mechanical lines),
    #: for the zone search; a stored run keeps only its peak.
    track_rpm: list[float] = field(default_factory=list)
    track_amp: list[float] = field(default_factory=list)
    #: Whether each of those readings is a peak of the spectrum, and not the
    #: flank of a stronger line beside it.
    track_is_peak: list[bool] = field(default_factory=list)
    #: Whether a stronger line runs beside it all the way, so that none of these
    #: readings is its own.
    is_hidden: bool = False
    #: The highest reading that is its own.
    peak_amp: float = 0.0
    peak_rpm: float = 0.0
    peak_freq_hz: float = 0.0


@dataclass(frozen=True)
class ZoneEvidence:
    line_id: str
    freq_hz: float
    rpm: float
    amplitude: float
    #: Height of the bump over its surroundings (dB).
    prominence_db: float


@dataclass
class ResonanceZone:
    lo_hz: float
    hi_hz: float
    center_hz: float
    #: 0…1, how sure it is a resonance: grows with the number of
    #: independent lines and the height of their bumps.
    confidence: float
    peak_amplitude: float
    #: peak_amplitude / the strongest counted line's peak: how much it matters.
    relative_amplitude: float
    evidence: list[ZoneEvidence]
    #: Structural modes of the profile inside the zone.
    modes: list[str] = field(default_factory=list)


def _line_freqs(machine: Machine, rpms: np.ndarray) -> dict[str, np.ndarray]:
    """Signed order-1 frequency (Hz) of every component at each speed.

    The formulas are evaluated once per distinct speed: a sweep dwells at
    its top speed, and evaluating them is the slow part of the analysis.
    """
    unique, inverse = np.unique(np.asarray(rpms, dtype=float), return_inverse=True)
    out = {c.key: np.empty(len(unique)) for c in machine.components}
    for i, rpm in enumerate(unique):
        for key, speed in machine.speeds_rpm(float(rpm)).items():
            out[key][i] = speed / 60.0
    return {key: f[inverse] for key, f in out.items()}


def _sample_speeds(signed: dict[str, np.ndarray], grid: np.ndarray) -> np.ndarray:
    """The grid plus every speed where a component's direction flips, so the
    |frequency| polylines keep their V-shaped kinks."""
    extra: list[float] = []
    for f in signed.values():
        s = np.sign(f)
        for i in np.flatnonzero(s[:-1] * s[1:] < 0):
            a, b = f[i], f[i + 1]
            extra.append(float(grid[i] + (grid[i + 1] - grid[i]) * a / (a - b)))
    return np.unique(np.concatenate([grid, np.asarray(extra, dtype=float)]))


def component_lines(
    machine: Machine, rpm_min: float, rpm_max: float
) -> dict[str, list[float] | dict[str, list[float]]]:
    """Every component's order-1 frequency (Hz) on one speed grid: what a
    user's order line pinned to a component is drawn from, exactly, even
    where that component shares a merged order line with another."""
    lo = max(0.0, rpm_min)
    hi = max(lo + 1e-6, rpm_max)
    grid = np.linspace(lo, hi, LINE_SAMPLES)
    rpms = _sample_speeds(_line_freqs(machine, grid), grid)
    freqs = _line_freqs(machine, rpms)
    return {
        "rpm": [round(float(r), 2) for r in rpms],
        "freq_hz": {k: [round(float(abs(f)), 4) for f in v] for k, v in freqs.items()},
    }


def build_order_lines(
    machine: Machine,
    rpm_min: float,
    rpm_max: float,
    freq_max: float,
    freq_step: float,
) -> list[OrderLine]:
    """Every component order that reaches into the measured frequency range."""
    lo = max(0.0, rpm_min)
    hi = max(lo + 1e-6, rpm_max)
    grid = np.linspace(lo, hi, LINE_SAMPLES)
    rpms = _sample_speeds(_line_freqs(machine, grid), grid)
    signed = _line_freqs(machine, rpms)
    # Two speeds to compare lines at: the top of the sweep and its middle.
    probes = np.array([hi, (lo + hi) / 2])
    probe_f = {k: np.abs(v) for k, v in _line_freqs(machine, probes).items()}
    tol = COINCIDENT_LINES * max(freq_step, 1e-3)

    candidates: list[tuple[LineMember, str, np.ndarray, np.ndarray]] = []
    for comp in machine.components:
        kind = "mechanical" if machine.is_mechanical(comp.key) else "electrical"
        f1 = np.abs(signed[comp.key])
        for k in range(1, comp.max_order + 1):
            f = f1 * k
            if f.min() > freq_max or f.max() <= 0:
                continue
            candidates.append((LineMember(comp.key, k), kind, f, probe_f[comp.key] * k))

    lines: list[OrderLine] = []
    groups: list[tuple[list[int], np.ndarray]] = []  # member indices, probe freqs
    for i, (_, kind, _, probe) in enumerate(candidates):
        for members, ref in groups:
            if candidates[members[0]][1] == kind and np.all(np.abs(ref - probe) < tol):
                members.append(i)
                break
        else:
            groups.append(([i], probe))
    for members, _ in groups:
        first = candidates[members[0]]
        lines.append(
            OrderLine(
                id="+".join(
                    f"{candidates[m][0].component}@{candidates[m][0].order}" for m in members
                ),
                members=[candidates[m][0] for m in members],
                kind=first[1],
                rpm=[round(float(r), 2) for r in rpms],
                freq_hz=[round(float(f), 4) for f in first[2]],
            )
        )
    return lines


def search_width(freq: np.ndarray, window_hz: float) -> float:
    """How far from its frequency (Hz) a line is looked for: the matching
    window, or enough to hold a peak that falls between two spectrum lines."""
    step = float(freq[1] - freq[0]) if freq.size > 1 else 0.0
    return max(window_hz, 1.5 * step)


def track_lines(
    lines: list[OrderLine],
    machine: Machine,
    spec: SpectrumArrays,
    *,
    window_hz: float,
    stationary: Sequence[StationaryLine] = (),
) -> None:
    """Fill each mechanical line's amplitude track (in place): the highest
    line within ±window of where the line is, in each spectrum. And its peak,
    the highest reading that is its own: neither that of a speed-independent
    line (`stationary`) nor that of a stronger line which crosses it."""
    order = np.argsort(spec.ref_speeds, kind="stable")
    rpms = spec.ref_speeds[order]
    z = spec.z_matrix[order]
    freq = spec.freq_axis
    if freq.size < 2 or rpms.size == 0:
        return
    half = search_width(freq, window_hz)
    f1 = {k: np.abs(v) for k, v in _line_freqs(machine, rpms).items()}
    tracked = [line for line in lines if line.kind == "mechanical"]
    if not tracked:
        return
    # Which spectrum line each one reads at each speed, how far off that is, how
    # high if it is a peak, and whether there is nothing at all.
    read = np.zeros((len(tracked), rpms.size), dtype=np.int64)
    off = np.zeros(read.shape)
    height = np.zeros(read.shape)
    empty = np.zeros(read.shape, dtype=bool)
    for i, line in enumerate(tracked):
        lead = line.members[0]
        f = f1[lead.component] * lead.order
        lo = np.searchsorted(freq, f - half, side="left")
        hi = np.searchsorted(freq, f + half, side="right")
        inside = (f >= freq[0]) & (f <= freq[-1]) & (hi > lo)
        if not inside.any():
            continue
        rows = np.flatnonzero(inside)
        at = np.array([lo[b] + int(z[b, lo[b] : hi[b]].argmax()) for b in rows])
        amps = z[rows, at]
        below, above = z[rows, np.maximum(at - 1, 0)], z[rows, np.minimum(at + 1, freq.size - 1)]
        line.track_rpm = [round(float(r), 2) for r in rpms[inside]]
        line.track_amp = [round(float(a), 5) for a in amps]
        is_peak = (amps >= below) & (amps >= above)
        line.track_is_peak = is_peak.tolist()
        read[i, rows] = at
        off[i, rows] = np.abs(freq[at] - f[rows])
        height[i, rows] = np.where(is_peak, amps, 0.0)
        empty[i, rows] = amps <= 0

    for s in stationary:
        height[(np.abs(freq[read] - s.freq_hz) <= half) & (height <= 2 * s.median_amp)] = 0.0
    own = _own_readings(read, height, off.mean(axis=1))
    for i, line in enumerate(tracked):
        best = int(own[i].argmax())
        if own[i, best] > 0:
            lead = line.members[0]
            line.peak_amp = float(own[i, best])
            line.peak_rpm = float(rpms[best])
            line.peak_freq_hz = float(f1[lead.component][best] * lead.order)
        else:
            line.is_hidden = not empty[i].any()


def _own_readings(read: np.ndarray, height: np.ndarray, off: np.ndarray) -> np.ndarray:
    """The heights (line × speed) with 0 for what belongs to another line.
    Where lines cross they read the same peak of the spectrum: it belongs to
    the one that is higher where each is alone. If they never are, to the one
    whose readings are closer to where it is (`off`)."""
    n_lines, n_speeds = read.shape
    peak = (np.arange(n_speeds) * (int(read.max()) + 1) + read).ravel()
    peak = np.unique(peak, return_inverse=True)[1].reshape(read.shape)
    readers = np.bincount(peak[height > 0], minlength=n_lines * n_speeds)
    alone = np.where(readers[peak] == 1, height, 0.0).max(axis=1)
    rank = np.empty((n_lines, 1), dtype=np.int64)
    rank[np.lexsort((off, -alone)), 0] = np.arange(n_lines)
    best = np.full(n_lines * n_speeds, n_lines)
    np.minimum.at(best, peak, np.where(height > 0, rank, n_lines))
    return np.where(rank == best[peak], height, 0.0)


def _bumps(
    line: OrderLine,
    f: np.ndarray,
    usable: np.ndarray,
    *,
    min_prominence_db: float,
    floor: float,
    min_amp: float,
) -> list[tuple[float, float, ZoneEvidence]]:
    """Local maxima of a line's track that stand out from their surroundings:
    (lo_hz, hi_hz, evidence) per bump. The range is the bump's width at half
    its prominence, at most ±ZONE_HALF_WIDTH of its frequency."""
    amps = np.asarray(line.track_amp)[usable]
    rpms = np.asarray(line.track_rpm)[usable]
    f = f[usable]
    if amps.size < 7:
        return []
    # Light smoothing: a 3-point median drops single-spectrum spikes.
    smooth = median_filter(amps, size=3, mode="nearest")
    level = 20 * np.log10(np.maximum(smooth, floor))
    peaks, props = find_peaks(level, prominence=min_prominence_db, width=1, rel_height=0.5)
    out = []
    idx = np.arange(len(f))
    for j, p in enumerate(peaks):
        if smooth[p] < min_amp:
            continue
        a = float(np.interp(props["left_ips"][j], idx, f))
        b = float(np.interp(props["right_ips"][j], idx, f))
        fp = float(f[p])
        out.append(
            (
                max(min(a, b), fp * (1 - ZONE_HALF_WIDTH)),
                min(max(a, b), fp * (1 + ZONE_HALF_WIDTH)),
                ZoneEvidence(
                    line_id=line.id,
                    freq_hz=fp,
                    rpm=float(rpms[p]),
                    amplitude=float(amps[p]),
                    prominence_db=float(props["prominences"][j]),
                ),
            )
        )
    return out


_Bump = tuple[float, float, ZoneEvidence]


def _merge_overlapping(groups: list[list[_Bump]]) -> list[list[_Bump]]:
    """Join neighbouring groups whose ranges overlap by at least half the
    narrower one (two views of one resonance), but not mere neighbours."""
    out: list[list[_Bump]] = []
    for g in groups:
        if out:
            prev = out[-1]
            a = (min(b[0] for b in prev), max(b[1] for b in prev))
            c = (min(b[0] for b in g), max(b[1] for b in g))
            overlap = min(a[1], c[1]) - max(a[0], c[0])
            if overlap > 0 and overlap >= 0.5 * min(a[1] - a[0], c[1] - c[0]):
                prev.extend(g)
                continue
        out.append(list(g))
    return out


def find_resonance_zones(
    lines: list[OrderLine],
    machine: Machine,
    spec: SpectrumArrays,
    *,
    stationary_hz: list[float],
    window_hz: float,
    max_order: int = 3,
    min_prominence_db: float = 6.0,
    single_line_db: float = 12.0,
    min_freq_hz: float = 5.0,
) -> list[ResonanceZone]:
    """Frequency ranges where tracked lines swell together.

    Only the mechanical lines up to `max_order` count (a merged line by its
    lowest order): higher orders are weak and so dense that they cross
    everywhere. Where a line passes a
    speed-independent line or another counted line, its reading is not its
    own and is skipped. A zone needs bumps on two independent lines within
    ±ZONE_HALF_WIDTH of each other, or one bump of at least
    `single_line_db`; bumps must clear 3 × the sweep's noise floor and 2 %
    of the strongest counted line.
    """
    counted = [
        ln
        for ln in lines
        if ln.kind == "mechanical"
        and ln.track_amp
        and any(m.order <= max_order for m in ln.members)
    ]
    if not counted or spec.freq_axis.size < 2:
        return []
    noise = max(float(np.median(spec.z_matrix)), 1e-6)
    min_amp = max(3 * noise, 0.02 * max(ln.peak_amp for ln in counted))
    half = max(window_hz, 1.5 * float(spec.freq_axis[1] - spec.freq_axis[0]))
    lowest = max(min_freq_hz, 10 * float(spec.freq_axis[1] - spec.freq_axis[0]))

    # Each counted line's frequency at its tracked speeds. The lines share
    # their speeds, so the formulas are evaluated once for all of them.
    speeds = np.unique(np.concatenate([np.asarray(ln.track_rpm) for ln in counted]))
    f1_all = {k: np.abs(v) for k, v in _line_freqs(machine, speeds).items()}
    freqs: dict[str, np.ndarray] = {}
    for ln in counted:
        lead = ln.members[0]
        at = np.searchsorted(speeds, np.asarray(ln.track_rpm))
        freqs[ln.id] = f1_all[lead.component][at] * lead.order

    bumps: list[_Bump] = []
    for ln in counted:
        f = freqs[ln.id]
        # A part that keeps its own speed (a pump on a motor of its own) passes
        # no frequency: its line swells for other reasons.
        if np.ptp(f) < ZONE_HALF_WIDTH * f.max():
            continue
        usable = (f >= lowest) & np.asarray(ln.track_is_peak)
        for s in stationary_hz:
            usable &= np.abs(f - s) > 2 * half
        rpms = np.asarray(ln.track_rpm)
        for other in counted:
            if other is ln:
                continue
            g = np.interp(rpms, np.asarray(other.track_rpm), freqs[other.id])
            usable &= np.abs(f - g) > 2 * half
        bumps.extend(
            _bumps(
                ln,
                f,
                usable,
                min_prominence_db=min_prominence_db,
                floor=noise,
                min_amp=min_amp,
            )
        )

    # Group bumps whose frequencies lie within ±ZONE_HALF_WIDTH of the group's
    # weighted centre (no chaining from one neighbour to the next).
    bumps.sort(key=lambda b: b[2].freq_hz)
    groups: list[list[_Bump]] = []
    for bump in bumps:
        if groups:
            g = groups[-1]
            w = np.array([b[2].prominence_db for b in g])
            centre = float((w * np.array([b[2].freq_hz for b in g])).sum() / w.sum())
            if abs(bump[2].freq_hz - centre) <= ZONE_HALF_WIDTH * centre:
                g.append(bump)
                continue
        groups.append([bump])

    top = max(ln.peak_amp for ln in counted)
    zones: list[ResonanceZone] = []
    for group in _merge_overlapping(groups):
        best: dict[str, _Bump] = {}
        for bump in group:
            lid = bump[2].line_id
            if lid not in best or bump[2].prominence_db > best[lid][2].prominence_db:
                best[lid] = bump
        chosen = sorted(best.values(), key=lambda b: -b[2].prominence_db)
        strongest = chosen[0][2].prominence_db
        if len(chosen) < 2 and strongest < single_line_db:
            continue
        evidence = [b[2] for b in chosen]
        weights = np.array([e.prominence_db for e in evidence])
        centres = np.array([e.freq_hz for e in evidence])
        lo = round(min(b[0] for b in chosen), 2)
        hi = round(max(b[1] for b in chosen), 2)
        peak = max(e.amplitude for e in evidence)
        zones.append(
            ResonanceZone(
                lo_hz=lo,
                hi_hz=hi,
                center_hz=round(float((weights * centres).sum() / weights.sum()), 2),
                confidence=round(min(1.0, 0.3 * (len(chosen) - 1) + strongest / 30.0), 3),
                peak_amplitude=peak,
                relative_amplitude=round(peak / top, 4) if top > 0 else 0.0,
                evidence=evidence[:8],
                modes=[m.name for m in machine.profile.structural_modes if lo <= m.freq_hz <= hi],
            )
        )
    return sorted(zones, key=lambda z: z.center_hz)
