"""The sample data (app/samples.py): analysed projects, once, in two languages."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app import samples


def _load(client: TestClient, language: str = "en") -> int:
    resp = client.post("/api/samples", json={"language": language})
    assert resp.status_code == 201, resp.text
    return resp.json()["added"]


def test_samples_arrive_analysed_and_tell_a_story(client: TestClient) -> None:
    assert _load(client) == 3
    projects = {p["odx_filename"]: p for p in client.get("/api/projects").json()}
    ratings = [projects[s.filename]["severity"] for s in samples.SWEEPS]
    # A good machine, the same one with a growing unbalance, and then one that
    # is only good at operating speed.
    assert [r["zone"] for r in ratings] == ["good", "usable", "good"]
    assert ratings[0]["sweep_max_zone"] == "good"
    assert ratings[2]["sweep_max_zone"] == "alarm"
    assert {p["machine_name"] for p in projects.values()} == {"Sample decanter D-500"}
    # Each has a note on the bowl's line, where the story is.
    notes = [
        client.get(f"/api/projects/{projects[s.filename]['id']}/annotations?author=user").json()
        for s in samples.SWEEPS
    ]
    assert [[(n["annotation_type"], n["rpm"]) for n in of_one] for of_one in notes] == [
        [("note", 2310)],
        [("note", 3200)],
        [("note", 2310)],
    ]
    assert all(n["freq_hz"] == pytest.approx(n["rpm"] / 60) for (n,) in notes)


def test_the_loose_frame_shows_a_resonance_zone(client: TestClient) -> None:
    _load(client)
    loose = next(
        p for p in client.get("/api/projects").json() if p["odx_filename"] == "sample-d500-3.odx"
    )
    run = client.get(f"/api/projects/{loose['id']}/analyses?type=physics&limit=1").json()[0]
    zones = run["results"]["resonance_zones"]
    assert any(z["lo_hz"] < samples.RESONANCE_HZ < z["hi_hz"] for z in zones)


def test_asking_twice_adds_only_what_is_missing(client: TestClient) -> None:
    _load(client)
    assert _load(client, "de") == 0
    first = client.get("/api/projects").json()[0]
    client.delete(f"/api/projects/{first['id']}")
    assert _load(client) == 1
    machines = [m for m in client.get("/api/machines/profiles").json() if not m["builtin"]]
    assert len(machines) == 1


def test_samples_speak_the_users_language(client: TestClient) -> None:
    _load(client, "de")
    names = [p["name"] for p in client.get("/api/projects").json()]
    assert all(name.startswith("Beispiel D-500") for name in names)


def test_samples_need_a_sign_in(unauthed_client: TestClient) -> None:
    assert unauthed_client.post("/api/samples", json={}).status_code == 401


@pytest.mark.parametrize("language", list(samples.TEXTS))
def test_nothing_in_a_sample_points_at_a_real_machine(language: str) -> None:
    profile = samples.sample_profile(samples.TEXTS[language])
    text = samples.synthetic_sweep(samples.SWEEPS[0], profile).decode()
    header = text.split("#Date\n", 1)[0]
    assert "Tue Mar 03 09:00:00 2026\n#Path\nSample\\Sample decanter D-500\\" in header
    assert samples.MATCH_PATTERN in header.lower()
