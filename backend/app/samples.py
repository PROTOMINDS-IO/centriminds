"""Sample data: a made-up decanter and three analysed run-ups of it, for
looking around before there is a measurement of one's own.

Everything here is synthetic: the machine is the Cyclo template with invented
numbers, and the sweeps are generated from its own order lines plus mains
lines, a structural resonance and noise. Nothing in it comes from a real
machine or a customer's measurement.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from textwrap import dedent

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from .analysis.pipeline import PIPELINE_VERSION, run_and_persist
from .config import Settings
from .io.odx_parser import parse_odx
from .models import AUTHOR_USER, Annotation, MachineProfile, MeasurementMetadata, Project, User
from .physics.kinematics import compile_machine
from .physics.profile import MachineProfileData
from .physics.templates import template
from .profiles import inputs_hash
from .routers.projects import project_from_upload, store_upload

#: Recognises the sample sweeps' header path (and nothing a real export carries).
MATCH_PATTERN = "sample decanter d-500"
RESONANCE_HZ = 38.5


@dataclass(frozen=True)
class Texts:
    """What the samples say, in one language: it is stored with the projects."""

    machine: str
    machine_description: str
    mode: str
    #: How that mode was found.
    mode_source: str
    sensor: str
    site: str
    #: Of each sweep, in the order of SWEEPS: its name, its notes, and what is
    #: pinned to the bowl's line.
    sweeps: tuple[tuple[str, str, str], ...]


TEXTS = {
    "en": Texts(
        machine="Sample decanter D-500",
        machine_description="A made-up decanter. All values are invented.",
        mode="Frame mode",
        mode_source="Impact test",
        sensor="Main bearing, feed side",
        site="Sample plant",
        sweeps=(
            (
                "Sample D-500 · commissioning",
                "Run-up after commissioning. The bowl is balanced; the frame mode at 38.5 Hz "
                "is crossed on the way up and stays clear of operating speed.",
                "Passes the frame mode",
            ),
            (
                "Sample D-500 · after six months",
                "The same machine six months later: the bowl's 1× line has grown (unbalance "
                "from solids build-up). Still usable; cleaning recommended.",
                "2.6 times as high as in March",
            ),
            (
                "Sample D-500 · loose frame",
                "Frame bolts loosened: the frame mode is weakly damped and amplifies every "
                "line that crosses it.",
                "Check the frame bolts",
            ),
        ),
    ),
    "de": Texts(
        machine="Beispiel-Dekanter D-500",
        machine_description="Ein erfundener Dekanter. Alle Werte sind ausgedacht.",
        mode="Rahmenschwingung",
        mode_source="Anschlagversuch",
        sensor="Hauptlager, Einlaufseite",
        site="Beispielanlage",
        sweeps=(
            (
                "Beispiel D-500 · Inbetriebnahme",
                "Hochlauf nach der Inbetriebnahme. Die Trommel ist gewuchtet; die "
                "Eigenfrequenz des Rahmens bei 38,5 Hz wird beim Hochfahren durchfahren und "
                "liegt weit unter der Betriebsdrehzahl.",
                "Durchfährt die Rahmenschwingung",
            ),
            (
                "Beispiel D-500 · nach sechs Monaten",
                "Dieselbe Maschine sechs Monate später: Die 1×-Linie der Trommel ist "
                "gewachsen (Unwucht durch Feststoffablagerungen). Noch zulässig; Reinigung "
                "empfohlen.",
                "2,6-mal so hoch wie im März",
            ),
            (
                "Beispiel D-500 · gelockerter Rahmen",
                "Rahmenschrauben gelockert: Die Eigenschwingung des Rahmens ist schwach "
                "gedämpft und verstärkt jede Linie, die sie kreuzt.",
                "Rahmenschrauben prüfen",
            ),
        ),
    ),
}


@dataclass(frozen=True)
class Sweep:
    filename: str
    measured: datetime
    #: Scales the bowl's 1× line (unbalance).
    unbalance: float
    #: Peak gain of the structural resonance on lines that cross it.
    resonance_gain: float
    #: The speed at which something is pinned to the bowl's line.
    pin_rpm: float
    seed: int


SWEEPS = (
    Sweep("sample-d500-1.odx", datetime(2026, 3, 3, 9, tzinfo=UTC), 1.0, 2.5, 2310.0, seed=1),
    Sweep("sample-d500-2.odx", datetime(2026, 9, 8, 9, tzinfo=UTC), 2.6, 2.5, 3200.0, seed=2),
    Sweep("sample-d500-3.odx", datetime(2026, 11, 17, 9, tzinfo=UTC), 1.1, 7.5, 2310.0, seed=3),
)


def sample_profile(texts: Texts) -> MachineProfileData:
    doc = template("decanter-cyclo").model_dump(mode="json")
    doc.update(
        name=texts.machine,
        description=texts.machine_description,
        match_patterns=[MATCH_PATTERN],
        structural_modes=[
            {"name": texts.mode, "freq_hz": RESONANCE_HZ, "source": texts.mode_source}
        ],
    )
    return MachineProfileData.model_validate(doc)


def synthetic_sweep(sweep: Sweep, profile: MachineProfileData) -> bytes:
    """An `.odx` run-up (RMS velocity, mm/s) built from the profile's own
    order lines, so the analysis finds what was put in."""
    rng = np.random.default_rng(sweep.seed)
    machine = compile_machine(profile)
    rpms = np.linspace(400.0, 3200.0, 120)
    increment = 0.125
    freqs = np.arange(3201) * increment  # 0-400 Hz, 3200 lines
    top = rpms[-1]

    def line(spectrum: np.ndarray, f: float, amp: float) -> None:
        if 0 < f < freqs[-1]:
            gain = 1 + (sweep.resonance_gain - 1) / (1 + ((f - RESONANCE_HZ) / 1.5) ** 2)
            spectrum += amp * gain * np.exp(-0.5 * ((freqs - f) / (1.2 * increment)) ** 2)

    blocks = []
    for rpm in rpms:
        load = (rpm / top) ** 2
        s = 0.01 + 0.006 * rng.random(freqs.size)
        hz = machine.frequencies_hz(float(rpm))
        line(s, hz["bowl"], 2.2 * sweep.unbalance * load)
        line(s, 2 * hz["bowl"], 0.5 * load)
        line(s, 3 * hz["bowl"], 0.15 * load)
        line(s, hz["main_motor"], 0.6 * load)
        line(s, 2 * hz["main_motor"], 0.2 * load)
        line(s, hz["secondary_motor"], 0.25)
        line(s, hz["belt"], 0.15 * load)
        line(s, 50.0, 0.25)
        line(s, 100.0, 0.55)
        line(s, 150.0, 0.1)
        blocks.append((rpm, s))

    header = dedent(
        f"""\
        #Condition Monitoring - Omnitrend Data Exchange
        250
        #Date of Export
        {sweep.measured:%a %b %d %H:%M:%S %Y}
        #Path
        Sample\\Sample decanter D-500\\Main bearing\\Run-up {sweep.seed}
        """
    )
    parts = [header]
    for b, (rpm, s) in enumerate(blocks):
        ys = " ".join(f"{y:.5f}" for y in s)
        when = sweep.measured + timedelta(seconds=10 * b)
        parts.append(
            dedent(
                f"""\
                #Date
                {when.timestamp():.0f}={when:%a %b %d %H:%M:%S %Y}
                #Channel
                0
                #X-Start,Increment,X-End
                0.000000 {increment:.6f} {freqs[-1]:.6f}
                #Y-Count
                {freqs.size}, 00000000
                #Y-Values
                {ys}
                #RefSpeed
                {rpm:.1f}
                #RefLoad
                {40 + 50 * (rpm / top):.1f}
                """
            )
        )
    return "".join(parts).encode("utf-8")


def _profile_row(session: Session, user: User, data: MachineProfileData) -> MachineProfile:
    """The account's sample machine: the one it has, edited or not, or a new one."""
    names = [t.machine for t in TEXTS.values()]
    row = session.scalars(
        select(MachineProfile)
        .where(MachineProfile.user_id == user.id, MachineProfile.name.in_(names))
        .limit(1)
    ).first()
    if row is None:
        row = MachineProfile(user_id=user.id, name=data.name, data=data.model_dump(mode="json"))
        session.add(row)
        session.commit()
    return row


def add_samples(session: Session, settings: Settings, user: User, language: str) -> int:
    """Add the sample machine and its analysed sweeps to an account; returns
    how many sweeps were added. Those it still has are left alone, so asking twice
    adds nothing."""
    texts = TEXTS[language]
    original = sample_profile(texts)
    row = _profile_row(session, user, original)
    profile = MachineProfileData.model_validate(row.data)
    present = set(session.scalars(select(Project.odx_filename).where(Project.user_id == user.id)))

    added = 0
    for sweep, (name, notes, pin) in zip(SWEEPS, texts.sweeps, strict=True):
        if sweep.filename in present:
            continue
        content = synthetic_sweep(sweep, original)
        parsed = parse_odx(content)
        project = project_from_upload(
            user,
            parsed,
            name=name,
            filename=sweep.filename,
            profile_id=row.id,
            profile_chosen=True,
            detected_id=row.id,
            notes_markdown=notes,
        )
        project.measurement_metadata = MeasurementMetadata(
            sensor_location=texts.sensor,
            sensor_direction="horizontal",
            unit="mm/s",
            site=texts.site,
        )
        store_upload(session, settings, project, content, parsed)
        run_and_persist(
            session, settings, project, profile, inputs_hash(PIPELINE_VERSION, project, profile)
        )
        session.add(
            Annotation(
                project_id=project.id,
                author=AUTHOR_USER,
                annotation_type="note",
                freq_hz=sweep.pin_rpm / 60,
                rpm=sweep.pin_rpm,
                label=pin,
                color="slot:3",
            )
        )
        session.commit()
        added += 1
    return added
