import tomllib

from app import __version__
from app.config import BACKEND_DIR


def test_the_package_metadata_names_the_same_version():
    with (BACKEND_DIR / "pyproject.toml").open("rb") as fh:
        assert tomllib.load(fh)["project"]["version"] == __version__
