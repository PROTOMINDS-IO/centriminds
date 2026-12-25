"""Tests for the /api/projects CRUD endpoints."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from .conftest import decanter_document


def _upload(
    client: TestClient,
    odx_bytes: bytes,
    name: str = "Run 001",
    **extra_form: str,
) -> dict:
    form = {
        "name": name,
        "notes_markdown": "",
        "unit": "mm/s",
        **extra_form,
    }
    resp = client.post(
        "/api/projects",
        data=form,
        files={"file": ("run001.odx", odx_bytes, "application/octet-stream")},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_create_project_parses_and_persists(client: TestClient, synthetic_odx_bytes: bytes) -> None:
    created = _upload(client, synthetic_odx_bytes)
    assert created["id"] >= 1
    assert created["name"] == "Run 001"
    assert created["machine_profile_id"] is None
    assert created["machine_parameters"] == {}
    assert created["status"] == "new"
    assert created["n_blocks"] == 3
    assert created["bin_count"] == 8
    assert created["freq_min_hz"] == 0.0
    assert created["freq_max_hz"] == 3.5
    assert created["freq_step_hz"] == 0.5
    assert created["rpm_min"] == 1000.0
    assert created["rpm_max"] == 1200.0
    assert len(created["odx_hash"]) == 64


def test_create_project_rejects_unknown_profile(
    client: TestClient, synthetic_odx_bytes: bytes
) -> None:
    resp = client.post(
        "/api/projects",
        data={"name": "bad", "machine_profile_id": "4242", "unit": "mm/s"},
        files={"file": ("x.odx", synthetic_odx_bytes, "application/octet-stream")},
    )
    assert resp.status_code == 404
    assert resp.json()["code"] == "profile_not_found"


def test_create_project_rejects_bad_direction(
    client: TestClient, synthetic_odx_bytes: bytes
) -> None:
    resp = client.post(
        "/api/projects",
        data={
            "name": "bad-dir",
            "unit": "mm/s",
            "sensor_direction": "sideways",
        },
        files={"file": ("x.odx", synthetic_odx_bytes, "application/octet-stream")},
    )
    assert resp.status_code == 400
    assert "sensor_direction" in resp.json()["detail"]


def test_create_project_rejects_malformed_odx(client: TestClient) -> None:
    resp = client.post(
        "/api/projects",
        data={"name": "bad", "unit": "mm/s"},
        files={"file": ("x.odx", b"#Path\nno spectra", "application/octet-stream")},
    )
    assert resp.status_code == 400
    assert ".odx parse failed" in resp.json()["detail"]


def test_create_project_writes_odx_to_data_dir(
    client: TestClient, synthetic_odx_bytes: bytes, tmp_path: Path
) -> None:
    created = _upload(client, synthetic_odx_bytes)
    odx_path = tmp_path / "data" / "odx" / f"{created['id']}.odx"
    assert odx_path.is_file()
    assert odx_path.read_bytes() == synthetic_odx_bytes


def test_list_projects_returns_created_rows(client: TestClient, synthetic_odx_bytes: bytes) -> None:
    _upload(client, synthetic_odx_bytes, name="Run A")
    _upload(client, synthetic_odx_bytes, name="Run B")
    resp = client.get("/api/projects")
    assert resp.status_code == 200
    names = [p["name"] for p in resp.json()]
    assert set(names) == {"Run A", "Run B"}


def test_get_project_detail_includes_metadata(
    client: TestClient, synthetic_odx_bytes: bytes
) -> None:
    created = _upload(
        client,
        synthetic_odx_bytes,
        sensor_location="Bowl bearing",
        sensor_direction="radial",
        operator="Alice",
        site="Plant 3",
    )
    resp = client.get(f"/api/projects/{created['id']}")
    assert resp.status_code == 200
    detail = resp.json()
    assert detail["measurement_metadata"]["sensor_location"] == "Bowl bearing"
    assert detail["measurement_metadata"]["sensor_direction"] == "radial"
    assert detail["measurement_metadata"]["operator"] == "Alice"
    assert len(detail["analysis_inputs_hash"]) == 16


def test_get_project_404(client: TestClient) -> None:
    resp = client.get("/api/projects/99999")
    assert resp.status_code == 404


def test_patch_project_updates_notes_and_status(
    client: TestClient, synthetic_odx_bytes: bytes
) -> None:
    created = _upload(client, synthetic_odx_bytes)
    resp = client.patch(
        f"/api/projects/{created['id']}",
        json={"notes_markdown": "# Findings\nAll good", "status": "reviewed"},
    )
    assert resp.status_code == 200, resp.text
    detail = resp.json()
    assert detail["notes_markdown"].startswith("# Findings")
    assert detail["status"] == "reviewed"


def test_patch_project_rejects_bad_status(client: TestClient, synthetic_odx_bytes: bytes) -> None:
    created = _upload(client, synthetic_odx_bytes)
    resp = client.patch(
        f"/api/projects/{created['id']}",
        json={"status": "pending_review"},
    )
    assert resp.status_code == 400


def test_patch_project_sets_profile_and_parameters(
    client: TestClient, synthetic_odx_bytes: bytes, decanter_profile: dict
) -> None:
    created = _upload(client, synthetic_odx_bytes)
    url = f"/api/projects/{created['id']}"
    before = client.get(url).json()["analysis_inputs_hash"]

    resp = client.patch(url, json={"machine_profile_id": decanter_profile["id"]})
    assert resp.status_code == 200, resp.text
    assert resp.json()["machine_name"] == "Test decanter"
    after_profile = resp.json()["analysis_inputs_hash"]
    assert after_profile != before

    resp = client.patch(url, json={"machine_parameters": {"d": 9.3}})
    assert resp.json()["machine_parameters"] == {"d": 9.3}
    assert resp.json()["analysis_inputs_hash"] != after_profile
    # Replaced as a whole: {} goes back to the profile's values.
    assert client.patch(url, json={"machine_parameters": {}}).json()["machine_parameters"] == {}

    resp = client.patch(url, json={"machine_profile_id": None})
    assert resp.json()["machine_profile_id"] is None
    assert resp.json()["machine_name"] == "Generic (rotor speed only)"

    assert client.patch(url, json={"machine_profile_id": 99999}).status_code == 404
    assert client.patch(url, json={"machine_parameters": {"d": "fast"}}).status_code == 422


def test_a_measurement_is_dated_by_its_file(client: TestClient, synthetic_odx_bytes: bytes) -> None:
    created = _upload(client, synthetic_odx_bytes)
    assert created["measured_at"] == "2023-11-14T22:13:20Z"
    [listed] = client.get("/api/projects").json()
    assert listed["measured_at"] == created["measured_at"]
    # A CSV table has no date.
    resp = client.post("/api/projects", files={"file": ("run.csv", b"rpm,0,1\n600,0.1,0.2\n")})
    assert resp.json()["measured_at"] is None


def test_patch_project_corrects_the_measuring_date(
    client: TestClient, synthetic_odx_bytes: bytes
) -> None:
    created = _upload(client, synthetic_odx_bytes)
    url = f"/api/projects/{created['id']}"
    resp = client.patch(url, json={"measured_at": "2026-03-03T09:30:00+01:00"})
    assert resp.json()["measured_at"] == "2026-03-03T08:30:00Z"
    # Left out, it stays; null clears it.
    assert client.patch(url, json={"name": "x"}).json()["measured_at"] == "2026-03-03T08:30:00Z"
    assert client.patch(url, json={"measured_at": None}).json()["measured_at"] is None
    for wrong in ("yesterday", "0001-01-01T00:00:00+14:00"):
        assert client.patch(url, json={"measured_at": wrong}).status_code == 422, wrong


def test_the_list_says_when_a_rating_is_out_of_date(
    client: TestClient, peaky_odx_bytes: bytes, decanter_profile: dict
) -> None:
    def listed() -> dict:
        [project] = client.get("/api/projects").json()
        return project

    created = _upload(
        client,
        peaky_odx_bytes,
        machine_profile_id=str(decanter_profile["id"]),
        sensor_location="Main bearing",
    )
    before = listed()
    assert before["measurement_metadata"]["sensor_location"] == "Main bearing"
    assert before["machine_name"] == "Test decanter"
    assert (before["severity"]["zone"], before["severity_current"]) == ("good", True)

    # The rating uses the limits in the profile.
    resp = client.put(
        f"/api/machines/profiles/{decanter_profile['id']}",
        json={"data": decanter_document(vibration_limits={"alarm_at": 12, "shutdown_at": 20})},
    )
    assert resp.status_code == 200, resp.text
    assert not listed()["severity_current"]
    client.get(f"/api/projects/{created['id']}/condition")
    assert listed()["severity_current"]


def test_patch_project_updates_metadata(client: TestClient, synthetic_odx_bytes: bytes) -> None:
    created = _upload(client, synthetic_odx_bytes)
    resp = client.patch(
        f"/api/projects/{created['id']}",
        json={"measurement_metadata": {"sensor_location": "Scroll end"}},
    )
    assert resp.status_code == 200
    assert resp.json()["measurement_metadata"]["sensor_location"] == "Scroll end"


def test_patch_project_keeps_a_unit(client: TestClient, synthetic_odx_bytes: bytes) -> None:
    created = _upload(client, synthetic_odx_bytes)
    url = f"/api/projects/{created['id']}"
    for cleared in (None, "  "):
        resp = client.patch(url, json={"measurement_metadata": {"unit": cleared}})
        assert resp.status_code == 422, resp.text
    resp = client.patch(url, json={"measurement_metadata": {"unit": " in/s "}})
    assert resp.status_code == 200, resp.text
    assert resp.json()["measurement_metadata"]["unit"] == "in/s"


def test_patch_project_404(client: TestClient) -> None:
    resp = client.patch("/api/projects/42", json={"name": "x"})
    assert resp.status_code == 404


def test_delete_project_removes_row_and_file(
    client: TestClient, synthetic_odx_bytes: bytes, tmp_path: Path
) -> None:
    created = _upload(client, synthetic_odx_bytes)
    odx_path = tmp_path / "data" / "odx" / f"{created['id']}.odx"
    assert odx_path.is_file()
    assert [p.name for p in odx_path.parent.iterdir()] == [odx_path.name]  # no temp files

    resp = client.delete(f"/api/projects/{created['id']}")
    assert resp.status_code == 200
    assert resp.json() == {"deleted": 1}

    assert not odx_path.is_file()
    follow = client.get(f"/api/projects/{created['id']}")
    assert follow.status_code == 404


def test_failed_file_write_leaves_no_project(
    client: TestClient, synthetic_odx_bytes: bytes, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.routers import projects

    def disk_full(path: Path, content: bytes) -> None:
        raise OSError("No space left on device")

    monkeypatch.setattr(projects, "_write_atomic", disk_full)
    with pytest.raises(OSError):
        client.post(
            "/api/projects",
            data={"name": "x"},
            files={"file": ("run.odx", synthetic_odx_bytes, "application/octet-stream")},
        )
    monkeypatch.undo()
    assert client.get("/api/projects").json() == []


def test_delete_missing_project_returns_zero(client: TestClient) -> None:
    resp = client.delete("/api/projects/9001")
    assert resp.status_code == 200
    assert resp.json() == {"deleted": 0}


def test_same_file_can_be_uploaded_twice(client, synthetic_odx_bytes):
    for name in ("First", "Second"):
        resp = client.post(
            "/api/projects",
            data={"name": name},
            files={"file": ("same.odx", synthetic_odx_bytes, "application/octet-stream")},
        )
        assert resp.status_code == 201, resp.text
    assert len(client.get("/api/projects").json()) == 2
