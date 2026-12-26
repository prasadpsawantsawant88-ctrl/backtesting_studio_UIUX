"""Serve the exported Next dashboard and isolated Python review on one origin."""
from pathlib import Path
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from .app import app as review_app
from .storage import router
from .market import router as market_router

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1"])


@app.get("/local-status")
def status():
    return {"app": "studio-local"}


app.include_router(router)
app.include_router(market_router)
app.mount("/review", review_app)
app.mount("/", StaticFiles(directory=Path(__file__).resolve().parents[1] / "out", html=True))
