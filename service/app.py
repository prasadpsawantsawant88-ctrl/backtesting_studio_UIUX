"""Loopback-only historical review. No connection to the preview ledger."""
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo
import hashlib
import math

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, ConfigDict, Field, field_validator
import pandas as pd

from .engine.strategy_compiler import Compiler

app = FastAPI(title="Daily review", version="1.0", docs_url=None, redoc_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])
IST = ZoneInfo("Asia/Kolkata")


class Review(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    symbol: str = Field(pattern=r"^[A-Za-z0-9.&_-]{1,32}$")
    source: str = Field(min_length=1, max_length=120)
    as_of: date
    left: int = Field(ge=2, le=500, strict=True)
    right: int = Field(ge=2, le=500, strict=True)
    csv: str = Field(min_length=1, max_length=500000)

    @field_validator("as_of", mode="before")
    @classmethod
    def iso_date(cls, value):
        if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
            raise ValueError("Use YYYY-MM-DD.")
        return value


def review(q: Review, today: date):
    if q.as_of >= today:
        raise ValueError("Use a past date. Same-day data needs a confirmed exchange close.")
    if q.left == q.right:
        raise ValueError("Choose two different SMA periods.")
    lines = q.csv.lstrip("\ufeff").splitlines()
    if not lines or lines[0].strip() != "Date,Close" or len(lines) > 10001:
        raise ValueError("Use Date,Close as the header and up to 10,000 daily rows.")
    days, prices = [], []
    for n, line in enumerate(lines[1:], 2):
        try:
            label, raw = line.split(",")
            day, price = date.fromisoformat(label), float(raw)
            if day.year < 1900 or day.isoformat() != label or not math.isfinite(price) or not 0 < price <= 1e10:
                raise ValueError
        except ValueError:
            raise ValueError(f"Row {n} needs YYYY-MM-DD and a positive finite close.") from None
        if days and day <= days[-1]:
            raise ValueError(f"Row {n} is duplicated or out of order.")
        days.append(day)
        prices.append(price)
    if not days or days[-1] != q.as_of:
        raise ValueError("The last row must match the review date. Check missing or later rows.")
    start = max(q.left, q.right)
    if len(days) <= start:
        raise ValueError(f"Need at least {start + 1} closes for both sessions.")
    frame = pd.DataFrame({"Close": prices}, index=pd.DatetimeIndex(days))
    # Compiler expects OHLC columns even for close-only rules. Never fabricate intraday prices.
    frame[["Open", "High", "Low", "Volume"]] = float("nan")
    engine = Compiler(frame)
    left, right = ({"ind": "sma", "params": {"period": p}} for p in (q.left, q.right))
    a, b = engine.series(left), engine.series(right)
    def cross(op):
        return engine.condition({"left": left, "right": right, "operator": op}).static
    up, down = cross("crosses_above"), cross("crosses_below")
    def values(i):
        return dict(day=days[i], left=float(a[i]), right=float(b[i]))
    events = []
    for i in range(start, len(days)):
        if up[i] or down[i]:
            events.append(dict(event="Entry" if up[i] else "Exit",
                               previous=values(i-1), latest=values(i)))
    return dict(symbol=q.symbol.upper(), source=q.source, as_of=q.as_of,
                basis="as supplied", observations=len(days), periods=[q.left, q.right],
                fingerprint=hashlib.sha256(q.csv.encode()).hexdigest(),
                previous=values(-2), latest=values(-1),
                relationship="above" if a[-1] > b[-1] else "below" if a[-1] < b[-1] else "equal",
                event=events[-1]["event"] if events and events[-1]["latest"]["day"] == days[-1] else None,
                history=events[::-1])


@app.get("/")
def home():
    return FileResponse(Path(__file__).with_name("review.html"))


@app.get("/v1/health")
def health():
    return {"mode": "historical-file", "engine": "fb5ed09"}


@app.post("/v1/review")
def evaluate(q: Review, request: Request):
    if request.headers.get("origin") not in (None, str(request.base_url).rstrip("/")):
        raise HTTPException(403, "Local requests only.")
    try:
        return review(q, datetime.now(IST).date())
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
