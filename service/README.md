# Local daily review

Run from the repository root with Python 3.12. The local page works without Next.js, a broker, a database or a provider key. The hosted Vercel frontend remains the synthetic preview.

## Windows PowerShell

    py -3.12 -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r service/requirements.txt
    .\.venv\Scripts\python.exe -m uvicorn service.app:app --host 127.0.0.1 --port 8432

## Linux or macOS

    python3.12 -m venv .venv
    .venv/bin/python -m pip install -r service/requirements.txt
    .venv/bin/python -m uvicorn service.app:app --host 127.0.0.1 --port 8432

Open [the review](http://127.0.0.1:8432/) and try the synthetic example. On the final row SMA 3 is above SMA 2. The upward crossover occurred a row earlier, so there is no new crossover. To stop, press Ctrl+C.

For your own file, select a historical date earlier than today in India, give the symbol and identify the source and adjustment basis. Provide UTF-8 CSV with exactly two columns, Date and Close. Use at least 51 daily observations for SMA 50 and 20. With periods 3 and 2 the following synthetic file shows an exit on the final row.

    Date,Close
    2024-01-01,3
    2024-01-02,3
    2024-01-03,3
    2024-01-04,5

GET /v1/health identifies the mode and engine. POST /v1/review accepts JSON with symbol, source, as_of (YYYY-MM-DD), left and right (integer periods 2–500) and csv (text). Response includes the input text fingerprint, latest relationship, previous and latest unrounded values, event or null and newest-first crossings including that event. Invalid data returns 422. Runs are in memory only. Avoid personal information. This unauthenticated development service must stay on loopback.

The supplied file determines the sessions. No exchange calendar, missing-session detection, price verification, adjustment or current-day trading support yet. Review source accuracy, gaps and corporate actions before interpreting a result. An entry or exit describes a historical condition only. History is recomputed, with no link to any holdings.

Run the virtual environment's Python with `-m unittest service.test_review`. The four files under engine are unchanged from [the original backend](https://github.com/prasadpsawantsawant88-ctrl/backtesting_studio/tree/fb5ed09/backend). Keep their provenance and compare hashes before upgrades. Only SMA is exposed here.
