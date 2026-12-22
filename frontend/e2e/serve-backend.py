"""The backend for the browser tests: a fresh database in a temporary folder with some months of runs and a plan.

One local user (AUTH_MODE=none), no sources and no automatic sync, so nothing here reaches the internet.
"""

import os
import sys
import tempfile
from datetime import date, datetime, timedelta
from pathlib import Path

tmp = tempfile.TemporaryDirectory()
os.environ.update(
    DATABASE_PATH=str(Path(tmp.name) / "e2e.db"),
    AUTH_MODE="none",
    SYNC_INTERVAL_MINUTES="0",
    APP_BASE_URL="http://localhost:4173",
)
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))

import uvicorn  # noqa: E402

from app import db  # noqa: E402

# A short loop in Denmark, encoded the way the sources send it.
ROUTE = "_ypsIqstjAo@wBYcDJoDf@yCv@gBhAa@jATv@fAb@nBJxCQbDg@rCy@`B"


def seed() -> None:
    db.init_db()
    conn = db.get_conn()
    today = date.today()
    # Two or three runs a week for half a year, the last one yesterday.
    for n, days_ago in enumerate(range(1, 180, 3)):
        start = datetime.combine(today - timedelta(days=days_ago), datetime.min.time()).replace(hour=17, minute=30)
        km = 5 + n % 4 * 1.5
        conn.execute(
            """
            INSERT INTO activities (id, name, sport_type, start_date, start_date_local, distance_m, moving_time_s,
                elapsed_time_s, total_elevation_gain, average_heartrate, route_polyline, raw_json, source)
            VALUES (?, ?, 'Run', ?, ?, ?, ?, ?, 24, 148, ?, '{}', 'garmin')
            """,
            (
                1000 + n, f"Aftenløb {n + 1}", start.strftime("%Y-%m-%dT%H:%M:%SZ"), start.strftime("%Y-%m-%dT%H:%M:%SZ"),
                km * 1000, int(km * 345), int(km * 350), ROUTE,
            ),
        )
    for ahead, kind, minutes in ((1, "easy", 35), (3, "tempo", 45), (6, "long", 80)):
        conn.execute(
            "INSERT INTO planned_runs (planned_date, session_type, target_type, target_value) VALUES (?, ?, 'time', ?)",
            ((today + timedelta(days=ahead)).isoformat(), kind, minutes),
        )
    conn.commit()
    conn.close()


if __name__ == "__main__":
    seed()
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, log_level="warning")
