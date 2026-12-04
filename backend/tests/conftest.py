import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

from twin import Engine  # noqa: E402


@pytest.fixture
def engine():
    return Engine()


def run_shift(eng, until=480):
    eng.tick(until - eng.minute)
    return eng
