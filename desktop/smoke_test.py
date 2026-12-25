"""Start a download and use it, as its user would: sign in through the ticket,
analyse the sample data and a table, delete the table, make a backup, start the
program a second time, stop it, and find everything again, also in a copy made
from the backup. It needs nothing but Python's standard library, so it runs on a
system that has none of the program's parts.

    python3 desktop/smoke_test.py path/to/centriminds
"""

from __future__ import annotations

import json
import os
import re
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.request import ProxyHandler, Request, build_opener

WINDOWS = sys.platform == "win32"
open_url = build_opener(ProxyHandler({})).open  # never through a proxy


class Instance:
    """The program, started; `address` is where it says it runs."""

    def __init__(self, command: list[str], data_dir: Path) -> None:
        began = time.monotonic()
        self.process = subprocess.Popen(
            [*command, "open", "--no-browser"],
            env={**os.environ, "DATA_DIR": str(data_dir)},
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            # Its own group, so that Ctrl+Break reaches it and not this script.
            creationflags=subprocess.CREATE_NEW_PROCESS_GROUP if WINDOWS else 0,
        )
        self.output = ""
        try:
            for line in self.process.stdout:
                self.output += line
                if "/#ticket=" in line:
                    break
            else:
                raise SystemExit(f"It did not start:\n{self.output}")
            self.seconds = time.monotonic() - began
            self.address, ticket = line.strip().split("/#ticket=")
            self.token = ""
            self.token = self.call("/api/auth/ticket", {"ticket": ticket})["access_token"]
        except BaseException:
            self.process.kill()
            raise

    def get(
        self, path: str, body: bytes | None = None, kind: str = "", method: str | None = None
    ) -> str:
        headers = {"Content-Type": kind, "Authorization": f"Bearer {self.token}"}
        request = Request(self.address + path, data=body, headers=headers, method=method)
        with open_url(request, timeout=60) as answer:
            return answer.read().decode("utf-8")

    def call(self, path: str, body: dict | None = None):
        data = json.dumps(body).encode() if body else None
        return json.loads(self.get(path, data, "application/json"))

    def upload(self, name: str, content: str):
        """Send a measurement as the upload form does."""
        start = f'Content-Disposition: form-data; name="file"; filename="{name}"'
        form = f"--part\r\n{start}\r\n\r\n{content}\r\n--part--\r\n".encode()
        return json.loads(self.get("/api/projects", form, "multipart/form-data; boundary=part"))

    def stop(self) -> None:
        self.process.send_signal(signal.CTRL_BREAK_EVENT if WINDOWS else signal.SIGINT)
        self.output += self.process.communicate(timeout=30)[0]
        # Windows reports a program that Ctrl+Break ended as failed.
        check(WINDOWS or self.process.returncode == 0, f"it stops in good order\n{self.output}")
        check("Traceback" not in self.output, f"without an error\n{self.output}")


def run(command: list[str], data_dir: Path, *args: str) -> subprocess.CompletedProcess[str]:
    """One of the program's other commands, on the data in `data_dir`."""
    return subprocess.run(
        [*command, *args],
        env={**os.environ, "DATA_DIR": str(data_dir)},
        capture_output=True,
        encoding="utf-8",
        timeout=60,
    )


def run_up() -> str:
    """A table with the spectra of a rotor at eleven speeds."""
    frequencies = range(101)
    rows = [["rpm", *frequencies]]
    for rpm in range(600, 3001, 240):
        rows.append([rpm, *(2.5 if f == round(rpm / 60) else 0.01 for f in frequencies)])
    return "\n".join(";".join(map(str, row)) for row in rows)


def check(condition: bool, what: str) -> None:
    if not condition:
        raise SystemExit(f"FAILED: {what}")
    print("ok:", what.splitlines()[0], flush=True)


def main(command: list[str]) -> None:
    with tempfile.TemporaryDirectory(prefix="Müller & Söhne ", ignore_cleanup_errors=True) as tmp:
        data_dir = Path(tmp) / "data"
        first = Instance(command, data_dir)
        print(first.output)
        try:
            check(first.seconds < 60, f"it starts ({first.seconds:.1f} s)")
            check(first.call("/api/config")["local"], "it asks for no password")

            page = first.get("/")
            script = re.search(r'src="(/assets/[^"]+\.js)"', page)
            check(bool(script and first.get(script[1])), "the web app is there")
            licences = first.get("/licences.txt")
            check("\nnumpy " in licences and "\nthree " in licences, "and the licences")

            check(first.call("/api/samples", {"language": "de"})["added"] > 0, "samples are added")
            projects = first.call("/api/projects")
            check(all(p["severity"] for p in projects), "and rated")
            preview = f"/api/projects/{projects[0]['id']}/spectrogram/preview"
            check(len(first.get(preview)) > 10_000, "and can be drawn")

            table = first.upload("Zulauf Öl.csv", run_up())
            check(table["severity"]["zone"] == "good", "a table is rated")
            path = f"/api/projects/{table['id']}"
            check("\n3000,0.01,0.01," in first.get(f"{path}/spectra.csv"), "and comes out again")
            first.get(path, method="DELETE")
            check(first.call("/api/projects") == projects, "and can be deleted")

            backups = Path(tmp) / "backups"
            made = run(command, data_dir, "backup", "create", "--out", str(backups))
            check(made.returncode == 0, f"a backup is made while it runs\n{made.stderr}")
            [archive] = backups.iterdir()
            verified = run(command, data_dir, "backup", "verify", str(archive))
            check(verified.returncode == 0, f"and is complete\n{verified.stderr}")

            again = run(command, data_dir, "open", "--no-browser")
            check(
                again.returncode == 0 and f"already running at {first.address}" in again.stdout,
                f"a second start finds the first\n{again.stdout}{again.stderr}",
            )
        finally:
            if first.process.poll() is None:
                first.stop()

        later = Instance(command, data_dir)
        try:
            check(later.call("/api/projects") == projects, "the data is there after a restart")
        finally:
            later.stop()

        elsewhere = Path(tmp) / "elsewhere"
        restored = run(command, elsewhere, "backup", "restore", str(archive), "--force")
        check(restored.returncode == 0, f"the backup is restored elsewhere\n{restored.stderr}")
        copy = Instance(command, elsewhere)
        try:
            check(copy.call("/api/projects") == projects, "and has all of it")
        finally:
            copy.stop()


if __name__ == "__main__":
    main(sys.argv[1:])
