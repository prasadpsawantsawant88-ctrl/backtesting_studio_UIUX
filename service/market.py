"""Local historical research. Never mix Yahoo bars with synthetic portfolio records."""
from datetime import date, datetime, timedelta
import math
import re
from threading import Lock

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from .app import IST, Review, review
from .storage import connect

router = APIRouter(prefix="/market")
refresh_lock = Lock()


class Query(BaseModel):
    model_config = ConfigDict(extra="forbid")
    symbol: str = Field(max_length=32)
    left: int = Field(default=50, ge=2, le=500)
    right: int = Field(default=20, ge=2, le=500)
    update: bool = False
    full: bool = False


def ticker(raw):
    name = raw.strip().upper().removesuffix(".NS")
    if not re.fullmatch(r"[A-Z0-9][A-Z0-9&-]{0,24}", name):
        raise ValueError("Enter an NSE symbol such as RELIANCE or M&M.")
    return name + ".NS"


def download(symbol, start, end):
    import yfinance as yf
    return yf.Ticker(symbol).history(start=start.isoformat(), end=end.isoformat(),
                                     interval="1d", actions=True, auto_adjust=False,
                                     timeout=15, keepna=True)


def dates(frame, start, end):
    if frame.empty:
        raise ValueError("No prices returned. Check the symbol or retry later.")
    index = frame.index
    if index.tz is not None:
        index = index.tz_convert(IST)
    days = list(index.date)
    if len(set(days)) != len(days) or days != sorted(days):
        raise ValueError("Duplicate or unsorted dates from provider.")
    if days[0] < start or days[-1] >= end:
        raise ValueError("Unexpected dates from provider.")
    return days


def bars(frame, start, end):
    days = dates(frame, start, end)
    output = {}
    for day, row in zip(days, frame.to_dict("records")):
        values = tuple(float(row[k]) for k in ("Open","High","Low","Close","Adj Close","Volume","Dividends","Stock Splits"))
        o,h,l,c,adj,v,div,split = values
        if (not all(map(math.isfinite, values)) or min(o,h,l,c,adj) <= 0
                or h < max(o,l,c) or l > min(o,c) or min(v,div,split) < 0 or not v.is_integer()):
            raise ValueError(f"Invalid prices, volume or corporate actions on {day}.")
        output[day.isoformat()] = values
    return output


def schema(db):
    db.execute("""CREATE TABLE IF NOT EXISTS yahoo_daily(
        symbol TEXT, day TEXT, open REAL, high REAL, low REAL, close REAL, adjusted REAL,
        volume INTEGER, dividend REAL, split REAL, PRIMARY KEY(symbol,day))""")
    db.execute("CREATE TABLE IF NOT EXISTS yahoo_sessions(day TEXT PRIMARY KEY)")
    db.execute("CREATE TABLE IF NOT EXISTS yahoo_updates(symbol TEXT PRIMARY KEY, fetched TEXT)")


def load(symbol):
    with connect() as db:
        schema(db)
        series = {row[0]:row[1:] for row in db.execute(
            "SELECT day,open,high,low,close,adjusted,volume,dividend,split FROM yahoo_daily WHERE symbol=? ORDER BY day",(symbol,))}
        sessions = [r[0] for r in db.execute("SELECT day FROM yahoo_sessions ORDER BY day")]
        meta = db.execute("SELECT fetched FROM yahoo_updates WHERE symbol=?", (symbol,)).fetchone()
    return series, sessions, meta[0] if meta else None


def update(symbol, now, full=False):
    # Exclude the current IST date until final-close confirmation is supported.
    end = now.date()
    start = end.replace(year=end.year-10, day=28 if (end.month,end.day)==(2,29) else end.day)
    old, sessions, _ = load(symbol)
    latest = max(old, default=None)
    since = start if full or not old else max(start, date.fromisoformat(latest)-timedelta(days=30))
    fresh = bars(download(symbol, since, end), since, end)
    if since > start:
        common = old.keys() & fresh.keys()
        # A new split or distribution can change the basis of the entire series.
        if (not common or any(not math.isclose(old[d][k],fresh[d][k],rel_tol=1e-5)
                              for d in common for k in (3,4))
                or any(v[6] or v[7] for d,v in fresh.items() if d > latest)):
            since = start
            fresh = bars(download(symbol, start, end), start, end)
    if any(d >= since.isoformat() and d not in fresh for d in old):
        raise ValueError("Provider omitted previously cached dates. Prior history retained.")
    ref_start = start if full or not sessions else max(start,date.fromisoformat(sessions[-1])-timedelta(days=30))
    reference = dates(download("^NSEI",ref_start,end),ref_start,end)
    if sessions and reference[-1].isoformat() < sessions[-1]:
        raise ValueError("Benchmark data went backwards. Retry later.")
    with connect() as db:
        db.executemany("INSERT OR REPLACE INTO yahoo_daily VALUES(?,?,?,?,?,?,?,?,?,?)",
                       [(symbol,d,*v) for d,v in fresh.items()])
        db.executemany("INSERT OR IGNORE INTO yahoo_sessions VALUES(?)",[(d.isoformat(),) for d in reference])
        db.execute("INSERT OR REPLACE INTO yahoo_updates VALUES(?,?)",(symbol,now.isoformat(timespec="seconds")))
    return len(fresh)


def summary(symbol, left, right, today):
    data, sessions, fetched = load(symbol)
    if not data:
        return None
    days = list(data)
    last = days[-1]
    gaps = [d for d in sessions if d >= days[0] and d not in data]
    jumps = [b for a,b in zip(days,days[1:]) if abs(data[b][4]/data[a][4]-1) > .25]
    zero = [d for d in days if not data[d][5]]
    issues = []
    if gaps:
        issues.append(f"{len(gaps)} missing NIFTY reference dates, latest {gaps[-1]}.")
    if jumps:
        issues.append(f"{len(jumps)} adjusted moves over 25%, latest {jumps[-1]}.")
    if zero:
        issues.append(f"{len(zero)} zero-volume rows, latest {zero[-1]}.")
    if not sessions or last != sessions[-1]:
        issues.append("Latest dates differ from the NIFTY reference.")
    if (today-date.fromisoformat(last)).days > 4:
        issues.append("Latest price is more than four calendar days old.")
    analysis = None
    if len(days) <= max(left,right):
        issues.append("Insufficient observations for both averages.")
    elif (not sessions or last != sessions[-1] or
          any(d >= days[-max(left,right)-1] for d in gaps+jumps+zero)):
        issues.append("Crossover withheld. Check recent data quality.")
    else:
        csv = "Date,Close\n"+"\n".join(f"{d},{data[d][4]}" for d in days)
        r = review(Review(symbol=symbol,source="Yahoo adjusted close",as_of=last,
                          left=left,right=right,csv=csv),today)
        analysis = {k:r[k] for k in ("previous","latest","relationship","event","periods")}
    return dict(symbol=symbol,first=days[0],last=last,count=len(days),fetched=fetched,
                benchmark=sessions[-1] if sessions else None, close=data[last][3],
                adjusted=data[last][4],issues=issues,analysis=analysis)


def local(request):
    if request.headers.get("x-studio")!="local":
        raise HTTPException(403)


@router.get("/symbols")
def symbols(request:Request):
    local(request)
    with connect() as db:
        schema(db)
        return [r[0] for r in db.execute("SELECT symbol FROM yahoo_updates ORDER BY fetched DESC")]


@router.post("/history")
def history(q:Query,request:Request):
    local(request)
    if request.headers.get("origin")!=str(request.base_url).rstrip("/"):
        raise HTTPException(403)
    try:
        symbol=ticker(q.symbol)
        if q.left==q.right:
            raise ValueError("Choose different SMA periods.")
        now=datetime.now(IST)
        count=0
        if q.update:
            if not refresh_lock.acquire(blocking=False):
                raise HTTPException(409,"Another download is running. Retry shortly.")
            try:
                count=update(symbol,now,q.full)
            finally:
                refresh_lock.release()
        return {"processed":count,"data":summary(symbol,q.left,q.right,now.date())}
    except ValueError as e:
        raise HTTPException(422,str(e)) from e
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(503,"Could not read market data. Check the local server or retry later.") from e
