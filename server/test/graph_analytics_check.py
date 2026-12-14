"""Check Neo4j-style analytics on a tiny in-memory fixture. Prints one JSON object."""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "graph"))
from links import analytics, fixture_snapshot  # noqa: E402

print(json.dumps(analytics(fixture_snapshot())))
