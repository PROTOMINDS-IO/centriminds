# The program of the downloads, for PyInstaller: one folder with everything it
# needs, Python included. desktop/build.py runs it.
import sys
from pathlib import Path

ROOT = Path(SPECPATH).parent
BACKEND = ROOT / "backend"
WEB = ROOT / "frontend" / "dist"

sys.path.insert(0, SPECPATH)
from licences import licences

analysis = Analysis(
    [str(ROOT / "desktop" / "centriminds.py")],
    pathex=[str(BACKEND)],
    # Beside the app package, where config.BACKEND_DIR looks for them.
    datas=[
        (str(BACKEND / "alembic.ini"), "."),
        (str(BACKEND / "alembic" / "env.py"), "alembic"),
        (str(BACKEND / "alembic" / "versions" / "*.py"), "alembic/versions"),
        (str(WEB), "web"),
    ],
    # What only text names: the server's import string, and the imports of
    # alembic/env.py.
    hiddenimports=["app.main", "logging.config"],
    # Extras of uvicorn that one person on one computer has no use for, and
    # what comes along with the build tools.
    excludes=["uvloop", "watchfiles", "websockets", "yaml", "setuptools", "tkinter"],
)

# The About dialog links to the web app's list of licences: add the rest to it.
notices = Path(workpath) / "licences.txt"
modules = {name.split(".")[0] for name, *_ in analysis.pure}
notices.write_text(
    (WEB / "licences.txt").read_text("utf-8")
    + "\n\nThe program around the web app contains Python and these packages.\n\n"
    + licences(modules),
    "utf-8",
)
listed = str(Path("web") / "licences.txt")
analysis.datas = [entry for entry in analysis.datas if entry[0] != listed]
analysis.datas.append((listed, str(notices), "DATA"))

windows = sys.platform == "win32"
program = EXE(
    PYZ(analysis.pure),
    analysis.scripts,
    # UTF-8 on Windows too, for files and for output that is not a console's.
    [("X utf8=1", None, "OPTION")],
    exclude_binaries=True,
    name="CentriMinds" if windows else "centriminds",
    console=True,
    icon=str(ROOT / "desktop" / "centriminds.ico") if windows else None,
)
COLLECT(program, analysis.binaries, analysis.datas, name="centriminds")
