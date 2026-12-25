"""Speed sweeps from CSV tables (io/csv_table.py): the ways people's programs
write them, and what the errors point at."""

from __future__ import annotations

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.io.csv_table import parse_csv, write_csv
from app.io.reader import read_sweep
from app.io.sweep import SweepError

FREQUENCIES = [0.0, 1.25, 2.5, 3.75]
SPEEDS = [600.0, 650.5]
AMPLITUDES = [[0.1, 0.2, 3.5, 0.4], [0.5, 0.6, 7.25, 0.8]]


def _check(raw: bytes) -> None:
    sweep = read_sweep(raw)
    assert sweep.freq_axis == FREQUENCIES
    assert sweep.ref_speeds == SPEEDS
    assert sweep.y_matrix.tolist() == AMPLITUDES


@pytest.mark.parametrize(
    "raw",
    [
        pytest.param(
            b"rpm,0,1.25,2.5,3.75\n600,0.1,0.2,3.5,0.4\n650.5,0.5,0.6,7.25,0.8\n",
            id="commas",
        ),
        pytest.param(
            b"\xef\xbb\xbf;0;1,25;2,5;3,75\r\n600;0,1;0,2;3,5;0,4\r\n650,5;0,5;0,6;7,25;0,8\r\n",
            id="German Excel, CSV UTF-8",
        ),
        pytest.param(
            "1/min, größer als 0;0;1,25;2,5;3,75\n\n600;0,1;0,2;3,5;0,4;;\n650,5;0,5;0,6;7,25;0,8;;\n;;\n".encode(
                "cp1252"
            ),
            id="German Excel, plain CSV, empty cells and rows",
        ),
        pytest.param(
            "Hz\t600\t650,5\n0\t0,1\t0,5\n1,25\t0,2\t0,6\n2,5\t3,5\t7,25\n3,75\t0,4\t0,8\n".encode(
                "utf-16"
            ),
            id="Excel's Unicode text, one spectrum per column",
        ),
        pytest.param(
            b'"rpm","0","1.25","2.5","3.75"\n"600","1e-1","0.2","3.5","0.4"\n"650.5","0.5","0.6","7.25",".8"',
            id="quoted",
        ),
        pytest.param(
            b"rpm \\ Hz;0;1.25;2.5;3.75\n600;0.1;0.2;3.5;0.4\n650.5;0.5;0.6;7.25;0.8\n",
            id="semicolons with decimal points",
        ),
        pytest.param(
            b"Frequency / rpm,600,650.5\n0,0.1,0.5\n1.25,0.2,0.6\n2.5,3.5,7.25\n3.75,0.4,0.8\n",
            id="frequencies down",
        ),
    ],
)
def test_reads_what_people_have(raw: bytes) -> None:
    _check(raw)


@pytest.mark.parametrize("decimal_comma", [False, True])
def test_a_written_table_reads_back(decimal_comma: bool) -> None:
    table = write_csv(
        np.array(FREQUENCIES),
        np.array(SPEEDS),
        np.array(AMPLITUDES),
        decimal_comma=decimal_comma,
    )
    second_row = "650,5;0,5;0,6;7,25;0,8" if decimal_comma else "650.5,0.5,0.6,7.25,0.8"
    assert table.splitlines()[2] == second_row
    _check(table.encode())


def test_an_odx_is_told_apart_by_its_content(synthetic_odx_bytes: bytes) -> None:
    assert read_sweep(synthetic_odx_bytes).header_path == "test\\synthetic"


def test_a_rounded_frequency_axis_gets_its_even_steps_back() -> None:
    axis = np.arange(3201) * 0.3125
    header = ",".join(f"{f:.1f}" for f in axis)
    sweep = parse_csv(f"rpm,{header}\n600{',0.1' * 3201}\n".encode())
    assert np.allclose(sweep.freq_axis, axis)


@pytest.mark.parametrize(
    ("raw", "code", "params"),
    [
        (b"", "csv_no_table", {}),
        (b"just a sentence", "csv_no_table", {}),
        (b"rpm,0,1,2\n", "csv_no_table", {}),
        (b"rpm,50\n600,1\n", "csv_no_table", {}),
        (b'"never closed' + b",1" * 100_000, "csv_no_table", {}),
        (b"rpm,0,1\n600,1,2\n\n650,1\n", "csv_row_length", {"row": 4, "found": 2, "expected": 3}),
        (b"rpm,0,Hz\n600,1,2\n", "csv_not_a_number", {"row": 1, "column": 3, "value": "Hz"}),
        (b"rpm,0,1\n600,,2\n", "csv_not_a_number", {"row": 2, "column": 2, "value": ""}),
        (b"rpm,0,1\n600,1,nan\n", "csv_not_a_number", {"row": 2, "column": 3, "value": "nan"}),
        # A dot that groups thousands must not turn 1500 rpm into 1.5 rpm.
        (b"rpm;0;1\n1.500;0,1;2\n", "csv_not_a_number", {"row": 2, "column": 1, "value": "1.500"}),
        (b"rpm,0,1\n600,1,-40\n", "csv_negative", {"row": 2, "column": 3}),
        (b"rpm,0,1\n-600,1,2\n", "csv_speed", {"value": "-600"}),
        (b"rpm,0,1,2,4,5\n600,1,1,1,1,1\n", "csv_frequencies", {"value": "4"}),
        (b"rpm,2,1,0\n600,1,1,1\n", "csv_frequencies", {"value": "1"}),
        (b"rpm,-1,0,1\n600,1,1,1\n", "csv_frequencies", {"value": "0"}),
    ],
)
def test_errors_say_where_to_look(raw: bytes, code: str, params: dict) -> None:
    with pytest.raises(SweepError) as caught:
        parse_csv(raw)
    assert (caught.value.code, caught.value.params) == (code, params)


def test_a_table_is_a_measurement_like_any_other(client: TestClient) -> None:
    speeds, axis = range(600, 3001, 50), np.arange(0, 501, 1.25)
    rows = ["rpm," + ",".join(f"{f:g}" for f in axis)]
    for rpm in speeds:
        line = 0.01 + 4 * np.exp(-(((axis - rpm / 60) / 1.0) ** 2))  # 1x
        rows.append(f"{rpm}," + ",".join(f"{a:.4f}" for a in line))
    created = client.post(
        "/api/projects",
        files={"file": ("Pump 7 run-up.csv", "\n".join(rows).encode(), "text/csv")},
    )
    assert created.status_code == 201, created.text
    project = created.json()
    assert project["name"] == "Pump 7 run-up"
    assert (project["rpm_min"], project["rpm_max"]) == (600, 3000)
    assert (project["n_blocks"], project["bin_count"]) == (49, 401)

    (row,) = client.get("/api/projects").json()
    assert row["severity"]["zone"] == "good"
    (run,) = client.get(f"/api/projects/{project['id']}/analyses").json()
    first = run["results"]["order_lines"][0]
    assert first["members"][0]["order"] == 1
    assert first["peak_amp"] == pytest.approx(4, rel=0.05)
