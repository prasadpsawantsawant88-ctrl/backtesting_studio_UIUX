"""One private demo workspace per OS account. Imported prices never enter this store."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import sqlite3
import uuid

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict

router = APIRouter(prefix="/local-data")
FORMAT = "backtesting-studio/demo/1"
KEYS = {"preview." + k for k in (
    "portfolio.v2", "tracked.v1", "watch", "strategies", "runs", "batches",
    "universes", "comparisons"
)} | {"library.favourites.v1"}


def database():
    base = Path(os.environ.get("LOCALAPPDATA") or Path.home() / ".local/share")
    return base / "BacktestingStudio" / "studio.sqlite3"


@contextmanager
def connect():
    path = database()
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=5)
    try:
        with db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("CREATE TABLE IF NOT EXISTS demo (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
            db.execute("CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), version TEXT NOT NULL)")
            db.execute("INSERT OR IGNORE INTO workspace VALUES(1,?)", (uuid.uuid4().hex,))
            db.execute("""CREATE TABLE IF NOT EXISTS recovery (
                version TEXT PRIMARY KEY, saved TEXT DEFAULT CURRENT_TIMESTAMP, payload TEXT NOT NULL)""")
            yield db
    finally:
        db.close()


class Change(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: str
    values: dict[str, str]
    replace: bool = False


def validate(values):
    for key, raw in values.items():
        if key not in KEYS and key.split(".unreadable")[0] not in KEYS:
            raise HTTPException(422, "Unknown workspace key")
        if ".unreadable" in key:
            continue
        try:
            value = json.loads(raw)
        except ValueError:
            raise HTTPException(422, "Invalid record") from None
        if key == "preview.portfolio.v2":
            if not isinstance(value, dict) or any(not isinstance(value.get(k), list) for k in ("rows","closed")):
                raise HTTPException(422, "Invalid portfolio")
        elif not isinstance(value, list):
            raise HTTPException(422, "Expected a list")


def snapshot(db):
    return {"format": FORMAT, "version": db.execute("SELECT version FROM workspace").fetchone()[0],
            "values": dict(db.execute("SELECT key,value FROM demo"))}


@router.get("")
def read(request: Request):
    if request.headers.get("x-studio") != "local":
        raise HTTPException(403)
    with connect() as db:
        return JSONResponse(snapshot(db), headers={"Cache-Control": "no-store"})


@router.put("")
def write(change: Change, request: Request):
    if (request.headers.get("x-studio") != "local" or
            request.headers.get("origin") != str(request.base_url).rstrip("/")):
        raise HTTPException(403)
    validate(change.values)
    with connect() as db:
        version = db.execute("SELECT version FROM workspace").fetchone()[0]
        if version != change.version:
            raise HTTPException(409, "Another window saved changes. Reload before editing.")
        if change.replace:
            db.execute("INSERT INTO recovery(version,payload) VALUES(?,?)",
                       (version, json.dumps(snapshot(db))))
            db.execute("DELETE FROM demo")
        db.executemany("INSERT OR REPLACE INTO demo VALUES(?,?)", change.values.items())
        new = uuid.uuid4().hex
        db.execute("UPDATE workspace SET version=?", (new,))
        return {"version": new}


@router.get("/previous")
def previous(request: Request):
    if request.headers.get("x-studio") != "local":
        raise HTTPException(403)
    with connect() as db:
        row = db.execute("SELECT payload FROM recovery ORDER BY rowid DESC LIMIT 1").fetchone()
        return JSONResponse(json.loads(row[0]) if row else None, headers={"Cache-Control":"no-store"})
