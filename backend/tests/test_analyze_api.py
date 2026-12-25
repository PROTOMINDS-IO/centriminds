"""Tests for /api/projects/{id}/analyze, /analyses, /annotations."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from tests.conftest import decanter_document

LIMITS = {"good_below": 3, "alarm_at": 7, "shutdown_at": 11}


@pytest.fixture(autouse=True)
def _profile(decanter_profile: dict) -> None:
    """Every upload here is a "Test decanter" run (recognised from its name)."""


def _upload(client: TestClient, odx_bytes: bytes, name: str = "Run 001") -> dict:
    resp = client.post(
        "/api/projects",
        data={"name": name, "unit": "mm/s"},
        files={"file": ("Test Decanter run.odx", odx_bytes, "application/octet-stream")},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _analyse(client: TestClient, project_id: int, **body: object) -> dict:
    """Run the analysis; the stored run it created."""
    resp = client.post(f"/api/projects/{project_id}/analyze", json=body or None)
    assert resp.status_code == 201, resp.text
    run = client.get(f"/api/projects/{project_id}/analyses/{resp.json()['run_id']}")
    assert run.status_code == 200, run.text
    return run.json()


def test_analyze_runs_full_pipeline_and_persists(
    client: TestClient, peaky_odx_bytes: bytes
) -> None:
    created = _upload(client, peaky_odx_bytes)
    resp = client.post(f"/api/projects/{created['id']}/analyze")
    assert resp.status_code == 201, resp.text
    body = resp.json()

    assert set(body) == {"project_id", "run_id", "version", "created_at", "annotations_created"}
    assert body["project_id"] == created["id"]
    run = client.get(f"/api/projects/{created['id']}/analyses/{body['run_id']}").json()
    assert (run["type"], run["version"], run["created_at"]) == (
        "physics",
        body["version"],
        body["created_at"],
    )
    physics = run["results"]
    assert physics["peaks"]
    sev = physics["severity"]
    assert sev["zone"] in {"good", "usable", "alarm", "shutdown"}
    assert sev["limits_from"] == "general"  # nobody has entered the machine's
    assert len(sev["trend_rpm"]) == len(sev["trend_mm_s"]) > 0
    modes = physics["structural_modes"]
    assert modes and modes[0]["freq_hz"] == pytest.approx(9.2)
    assert modes[0]["crossing_component"] == "bowl"
    machine = physics["machine"]
    assert machine["name"] == "Test decanter"
    assert [c["key"] for c in machine["components"]][:2] == ["bowl", "scroll"]
    assert physics["order_lines"]
    # The amplitude tracks stay internal: a run keeps each line's peak.
    assert not {"track_rpm", "track_amp"} & set(physics["order_lines"][0])
    assert "peak_amp" in physics["order_lines"][0]
    comp = physics["component_lines"]
    assert set(comp["freq_hz"]) >= {"bowl", "scroll", "mains"}
    assert len(comp["freq_hz"]["scroll"]) == len(comp["rpm"])
    # The peaky fixture's 73.5 Hz peak is in every spectrum.
    [line] = physics["stationary_lines"]
    assert (line["freq_hz"], line["kind"]) == (73.5, "unexplained")
    assert body["annotations_created"] >= 1
    detail = client.get(f"/api/projects/{created['id']}").json()
    assert run["params"]["inputs_hash"] == detail["analysis_inputs_hash"]

    # Project status flips new → annotated.
    assert detail["status"] == "annotated"


def test_analyze_attributes_bowl_peak_at_3000_rpm(
    client: TestClient, peaky_odx_bytes: bytes
) -> None:
    created = _upload(client, peaky_odx_bytes)
    physics = _analyse(client, created["id"])["results"]
    bowl_peaks = [p for p in physics["peaks"] if p["source_id"] == "bowl"]
    assert bowl_peaks
    # The 3000 RPM block should hit bowl 1× exactly at 50.0 Hz.
    perfect = [p for p in bowl_peaks if p["rpm"] == 3000.0 and p["harmonic"] == 1]
    assert perfect
    assert perfect[0]["confidence"] >= 0.95


def test_analyze_404_for_missing_project(client: TestClient) -> None:
    resp = client.post("/api/projects/12345/analyze")
    assert resp.status_code == 404


def test_condition_is_the_newest_run_in_brief(client: TestClient, peaky_odx_bytes: bytes) -> None:
    project_id = _upload(client, peaky_odx_bytes)["id"]
    condition = client.get(f"/api/projects/{project_id}/condition").json()
    [run] = client.get(f"/api/projects/{project_id}/analyses").json()  # no second one
    assert condition == {
        "project_id": project_id,
        "components": run["results"]["machine"]["components"],
        "severity": run["results"]["severity"],
        "operating": run["results"]["operating"],
    }
    lines = {line["id"]: line["amplitude"] for line in condition["operating"]["lines"]}
    assert condition["operating"]["rpm"] == 3000
    assert next(height for id_, height in lines.items() if "bowl@1" in id_) == 1.0


def test_condition_follows_what_the_analysis_depends_on(
    client: TestClient, peaky_odx_bytes: bytes
) -> None:
    project_id = _upload(client, peaky_odx_bytes)["id"]
    client.patch(f"/api/projects/{project_id}", json={"vibration_limits": LIMITS})
    condition = client.get(f"/api/projects/{project_id}/condition").json()
    assert condition["severity"]["alarm_at"] == LIMITS["alarm_at"]
    assert len(client.get(f"/api/projects/{project_id}/analyses").json()) == 2


def test_condition_says_why_there_is_none(client: TestClient, synthetic_odx_bytes: bytes) -> None:
    # Its spectra end below the rating band.
    project_id = _upload(client, synthetic_odx_bytes)["id"]
    resp = client.get(f"/api/projects/{project_id}/condition")
    assert (resp.status_code, resp.json()["code"]) == (422, "not_ratable")
    assert client.get("/api/projects/12345/condition").status_code == 404


def test_analyze_replaces_prior_auto_annotations(
    client: TestClient, peaky_odx_bytes: bytes
) -> None:
    created = _upload(client, peaky_odx_bytes)
    client.post(f"/api/projects/{created['id']}/analyze")
    first = client.get(
        f"/api/projects/{created['id']}/annotations",
        params={"author": "auto_physics"},
    ).json()
    assert first
    # Re-running should not duplicate them.
    client.post(f"/api/projects/{created['id']}/analyze")
    second = client.get(
        f"/api/projects/{created['id']}/annotations",
        params={"author": "auto_physics"},
    ).json()
    assert len(second) == len(first)


def test_list_analyses_returns_runs_latest_first(
    client: TestClient, peaky_odx_bytes: bytes
) -> None:
    created = _upload(client, peaky_odx_bytes)
    client.post(f"/api/projects/{created['id']}/analyze")
    client.post(f"/api/projects/{created['id']}/analyze")
    resp = client.get(f"/api/projects/{created['id']}/analyses")
    assert resp.status_code == 200
    runs = resp.json()
    # One per invocation, after the upload's own.
    assert len(runs) == 3
    timestamps = [r["created_at"] for r in runs]
    assert timestamps == sorted(timestamps, reverse=True)


def test_list_analyses_filter_by_type(client: TestClient, peaky_odx_bytes: bytes) -> None:
    created = _upload(client, peaky_odx_bytes)
    client.post(f"/api/projects/{created['id']}/analyze")
    resp = client.get(
        f"/api/projects/{created['id']}/analyses",
        params={"type": "physics"},
    )
    runs = resp.json()
    assert {r["type"] for r in runs} == {"physics"}


def test_list_analyses_rejects_bad_type(client: TestClient, peaky_odx_bytes: bytes) -> None:
    created = _upload(client, peaky_odx_bytes)
    resp = client.get(
        f"/api/projects/{created['id']}/analyses",
        params={"type": "banana"},
    )
    assert resp.status_code == 400


def test_get_analysis_by_id(client: TestClient, peaky_odx_bytes: bytes) -> None:
    created = _upload(client, peaky_odx_bytes)
    run_id = client.post(f"/api/projects/{created['id']}/analyze").json()["run_id"]
    resp = client.get(f"/api/projects/{created['id']}/analyses/{run_id}")
    assert resp.status_code == 200
    fetched = resp.json()
    assert fetched["id"] == run_id
    assert fetched["results"]["peaks"]


def test_get_analysis_404_for_wrong_project(client: TestClient, peaky_odx_bytes: bytes) -> None:
    a = _upload(client, peaky_odx_bytes, name="A")
    b = _upload(client, peaky_odx_bytes, name="B")
    run_id = client.post(f"/api/projects/{a['id']}/analyze").json()["run_id"]
    resp = client.get(f"/api/projects/{b['id']}/analyses/{run_id}")
    assert resp.status_code == 404


def test_list_annotations_filters_by_author(client: TestClient, peaky_odx_bytes: bytes) -> None:
    created = _upload(client, peaky_odx_bytes)
    client.post(f"/api/projects/{created['id']}/analyze")
    resp = client.get(
        f"/api/projects/{created['id']}/annotations",
        params={"author": "auto_physics"},
    )
    assert resp.status_code == 200
    anns = resp.json()
    assert anns
    assert all(a["author"] == "auto_physics" for a in anns)


def test_list_annotations_filters_by_type(client: TestClient, peaky_odx_bytes: bytes) -> None:
    created = _upload(client, peaky_odx_bytes)
    client.post(f"/api/projects/{created['id']}/analyze")
    resp = client.get(
        f"/api/projects/{created['id']}/annotations",
        params={"annotation_type": "stationary_line"},
    )
    assert resp.status_code == 200
    anns = resp.json()
    assert anns
    assert all(a["annotation_type"] == "stationary_line" for a in anns)


def test_list_annotations_rejects_bad_filter(client: TestClient, peaky_odx_bytes: bytes) -> None:
    created = _upload(client, peaky_odx_bytes)
    resp = client.get(
        f"/api/projects/{created['id']}/annotations",
        params={"author": "ghost"},
    )
    assert resp.status_code == 400


def test_the_nearest_limits_count(
    client: TestClient, peaky_odx_bytes: bytes, decanter_profile: dict
) -> None:
    def rated_with() -> tuple[str, float, float, float]:
        s = client.get(f"{url}/condition").json()["severity"]
        return s["limits_from"], s["good_below"], s["alarm_at"], s["shutdown_at"]

    created = _upload(client, peaky_odx_bytes)
    url = f"/api/projects/{created['id']}"
    assert rated_with() == ("general", 4.5, 9.3, 14.7)

    machine = decanter_document(vibration_limits={"alarm_at": 12, "shutdown_at": 20})
    resp = client.put(f"/api/machines/profiles/{decanter_profile['id']}", json={"data": machine})
    assert resp.status_code == 200, resp.text
    assert rated_with() == ("machine", 6, 12, 20)

    resp = client.patch(url, json={"vibration_limits": LIMITS})
    assert resp.json()["vibration_limits"] == LIMITS
    assert rated_with() == ("measurement", 3, 7, 11)

    # Explicit null clears them again.
    resp = client.patch(url, json={"vibration_limits": None})
    assert resp.json()["vibration_limits"] is None
    assert rated_with()[0] == "machine"


@pytest.mark.parametrize(
    "limits",
    [
        {"alarm_at": 12},  # one is not enough
        {"alarm_at": 12, "shutdown_at": 12},
        {"good_below": 12, "alarm_at": 12, "shutdown_at": 20},
        {"good_below": -1, "alarm_at": 12, "shutdown_at": 20},
        {"good_below": 0, "alarm_at": 12, "shutdown_at": 20},
    ],
)
def test_limits_that_cannot_be_are_refused(
    client: TestClient, peaky_odx_bytes: bytes, limits: dict
) -> None:
    created = _upload(client, peaky_odx_bytes)
    resp = client.patch(f"/api/projects/{created['id']}", json={"vibration_limits": limits})
    assert resp.status_code == 422


@pytest.mark.parametrize(
    "params",
    [
        {"spectrum_amplitude": "dB"},
        {"max_harmonic": 100_000_000},  # would allocate millions of harmonics
        {"prominence_ratio": 0},
        {"no_such_param": 1},
        {"severity_band_lo_hz": 400, "severity_band_hi_hz": 400},
    ],
)
def test_analyze_rejects_bad_params(
    client: TestClient, peaky_odx_bytes: bytes, params: dict
) -> None:
    created = _upload(client, peaky_odx_bytes)
    resp = client.post(f"/api/projects/{created['id']}/analyze", json={"params": params})
    assert resp.status_code == 422


def test_analyze_applies_param_overrides(client: TestClient, peaky_odx_bytes: bytes) -> None:
    created = _upload(client, peaky_odx_bytes)
    run = _analyse(client, created["id"], params={"max_harmonic": 3})
    assert run["params"]["max_harmonic"] == 3
    assert run["params"]["prominence_ratio"] == 0.05  # defaults kept


def test_analyze_refuses_spectra_without_rating_band(
    client: TestClient, synthetic_odx_bytes: bytes
) -> None:
    # The synthetic export spans 0-3.5 Hz: nothing in 10-1000 Hz to rate.
    created = _upload(client, synthetic_odx_bytes)
    resp = client.post(f"/api/projects/{created['id']}/analyze")
    assert resp.status_code == 422
    assert "between 10 and 1000 Hz" in resp.json()["detail"]
    assert "cannot be rated" in resp.json()["detail"]


def test_an_upload_is_analysed_at_once(client: TestClient, peaky_odx_bytes: bytes) -> None:
    created = _upload(client, peaky_odx_bytes)
    (run,) = client.get(f"/api/projects/{created['id']}/analyses").json()
    # Current, so the workspace has nothing left to do when it opens.
    assert run["params"]["inputs_hash"] == created["analysis_inputs_hash"]
    assert created["status"] == "annotated"


def test_an_upload_that_cannot_be_rated_is_kept(
    client: TestClient, synthetic_odx_bytes: bytes
) -> None:
    created = _upload(client, synthetic_odx_bytes)  # 0-3.5 Hz
    assert client.get(f"/api/projects/{created['id']}/analyses").json() == []
    assert (created["severity"], created["severity_current"]) == (None, False)


def test_a_project_carries_its_latest_rating(client: TestClient, peaky_odx_bytes: bytes) -> None:
    created = _upload(client, peaky_odx_bytes)
    client.patch(f"/api/projects/{created['id']}", json={"vibration_limits": LIMITS})
    severity = _analyse(client, created["id"])["results"]["severity"]
    assert severity.pop("trend_rpm") and severity.pop("trend_mm_s")
    [listed] = client.get("/api/projects").json()
    assert listed["severity"] == severity
    assert listed == client.get(f"/api/projects/{created['id']}").json()


def test_list_analyses_limit_returns_newest_only(
    client: TestClient, peaky_odx_bytes: bytes
) -> None:
    created = _upload(client, peaky_odx_bytes)
    client.post(f"/api/projects/{created['id']}/analyze")
    newest = client.post(f"/api/projects/{created['id']}/analyze").json()["run_id"]
    runs = client.get(
        f"/api/projects/{created['id']}/analyses", params={"type": "physics", "limit": 1}
    ).json()
    assert [r["id"] for r in runs] == [newest]


def test_analysis_uses_the_projects_parameters(client: TestClient, peaky_odx_bytes: bytes) -> None:
    created = _upload(client, peaky_odx_bytes)
    client.patch(f"/api/projects/{created['id']}", json={"machine_parameters": {"d": 300}})
    physics = _analyse(client, created["id"])["results"]
    assert physics["machine"]["parameters"]["d"] == 300
    # The scroll at n + 300 rpm (5 Hz above the bowl) is its own line now.
    leads = [ln["members"][0] for ln in physics["order_lines"]]
    assert {"component": "bowl", "order": 1} in leads
    assert {"component": "scroll", "order": 1} in leads


def test_analysis_reports_a_formula_that_fails(client: TestClient, peaky_odx_bytes: bytes) -> None:
    from tests.conftest import decanter_document

    doc = decanter_document(name="Broken", match_patterns=["broken"])
    doc["components"][1]["speed_rpm"] = "n / (n - 2000)"
    profile = client.post("/api/machines/profiles", json={"data": doc}).json()
    created = _upload(client, peaky_odx_bytes)
    client.patch(f"/api/projects/{created['id']}", json={"machine_profile_id": profile["id"]})
    resp = client.post(f"/api/projects/{created['id']}/analyze")
    assert resp.status_code == 422
    assert resp.json()["code"] == "profile_formula_error"
    assert "division by zero" in resp.json()["detail"]


def test_user_annotations_crud(client: TestClient, peaky_odx_bytes: bytes) -> None:
    created = _upload(client, peaky_odx_bytes)
    base = f"/api/projects/{created['id']}/annotations"
    zone = {
        "annotation_type": "band",
        "freq_hz": 62,
        "freq_hz_end": 78,
        "label": "Possible resonance",
        "color": "slot:2",
    }
    resp = client.post(base, json=zone)
    assert resp.status_code == 201, resp.text
    ann = resp.json()
    assert (ann["author"], ann["freq_hz"], ann["freq_hz_end"]) == ("user", 62, 78)

    note = {"annotation_type": "note", "freq_hz": 50, "rpm": 1500, "text": "Mains, not the bowl"}
    note_id = client.post(base, json=note).json()["id"]
    order = {"annotation_type": "order_line", "order": 0.5, "label": "Half-speed whirl"}
    assert client.post(base, json=order).json()["payload"] == {"order": 0.5}

    resp = client.put(f"{base}/{ann['id']}", json={**zone, "freq_hz": 60, "label": "Zone"})
    assert resp.status_code == 200
    assert (resp.json()["freq_hz"], resp.json()["label"]) == (60, "Zone")

    # Analyses keep them.
    client.post(f"/api/projects/{created['id']}/analyze")
    users = client.get(base, params={"author": "user"}).json()
    assert len(users) == 3
    assert next(a for a in users if a["id"] == note_id)["payload"]["text"] == "Mains, not the bowl"

    assert client.delete(f"{base}/{note_id}").json() == {"deleted": 1}
    assert client.delete(f"{base}/{note_id}").json() == {"deleted": 0}


@pytest.mark.parametrize(
    "body",
    [
        {"annotation_type": "band", "freq_hz": 70, "freq_hz_end": 60},
        {"annotation_type": "band", "freq_hz": 60},
        {"annotation_type": "note", "freq_hz": 60},
        {"annotation_type": "order_line"},
        {"annotation_type": "frequency_line", "freq_hz": 50, "color": "red"},
        {"annotation_type": "peak", "freq_hz": 50},
        {"annotation_type": "speed_line", "rpm": 1000, "rpm_end": 900},
    ],
)
def test_user_annotations_are_validated(
    client: TestClient, peaky_odx_bytes: bytes, body: dict
) -> None:
    created = _upload(client, peaky_odx_bytes)
    resp = client.post(f"/api/projects/{created['id']}/annotations", json=body)
    assert resp.status_code == 422, resp.text


def test_the_analysis_annotations_are_read_only(client: TestClient, peaky_odx_bytes: bytes) -> None:
    created = _upload(client, peaky_odx_bytes)
    client.post(f"/api/projects/{created['id']}/analyze")
    base = f"/api/projects/{created['id']}/annotations"
    auto = client.get(base, params={"author": "auto_physics"}).json()[0]
    resp = client.put(
        f"{base}/{auto['id']}", json={"annotation_type": "frequency_line", "freq_hz": 1}
    )
    assert (resp.status_code, resp.json()["code"]) == (403, "annotation_read_only")
    assert client.delete(f"{base}/{auto['id']}").status_code == 403
    assert (
        client.put(f"{base}/99999", json={"annotation_type": "speed_line", "rpm": 1}).status_code
        == 404
    )


def test_only_the_newest_runs_are_kept(client: TestClient, peaky_odx_bytes: bytes) -> None:
    from app.analysis.pipeline import KEPT_RUNS

    created = _upload(client, peaky_odx_bytes)
    ids = [
        client.post(f"/api/projects/{created['id']}/analyze").json()["run_id"]
        for _ in range(KEPT_RUNS + 2)
    ]
    runs = client.get(f"/api/projects/{created['id']}/analyses").json()
    assert [r["id"] for r in runs] == ids[::-1][:KEPT_RUNS]
