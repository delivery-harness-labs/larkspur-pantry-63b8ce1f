"""The product console's backend: what this software was built to do, its releases, and the work it handled.

With DATABASE_URL set it reads the product's own Postgres database (see db.py). Without one, or while the
database cannot be reached, it serves the product.json that ships with the release, so the console never goes dark."""
import json
import logging
import os
import pathlib
from contextlib import asynccontextmanager

import hmac

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from . import db

log = logging.getLogger("console")
ROOT = pathlib.Path(os.environ.get("PRODUCT_ROOT") or pathlib.Path(__file__).resolve().parents[2])


def _file() -> dict:
    path = ROOT / "product.json"
    if not path.exists():
        raise HTTPException(404, "product.json is not in this release")
    return {**json.loads(path.read_text()), "activity": {"total": 0, "by_status": {}, "recent": []}, "storage": "files"}


@asynccontextmanager
async def lifespan(app: FastAPI):
    if db.url():
        try:
            db.load_release(_file())
        except Exception as e:  # the console still works from the file
            log.warning("database not loaded: %s", e)
    yield


app = FastAPI(title="Product console", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=os.environ.get("ALLOWED_ORIGINS", "*").split(","),
                   allow_methods=["GET"], allow_headers=["*"])


def _product() -> dict:
    if db.url():
        try:
            return db.product()
        except Exception as e:
            log.warning("database read failed, serving the file: %s", e)
    return _file()


@app.get("/api/health")
def health() -> dict:
    p = _product()
    return {"status": "ok", "product": p.get("product_id"), "storage": p["storage"]}


@app.get("/api/product")
def product() -> dict:
    """Everything the console shows, in one document."""
    return _product()


@app.get("/api/rules")
def rules() -> list:
    return _product().get("rules", [])


@app.get("/api/releases")
def releases() -> list:
    return _product().get("releases", [])


@app.get("/api/activity")
def activity() -> dict:
    """The work the software has handled, newest first."""
    return _product()["activity"]


@app.post("/api/activity")
def report_activity(rows: list[dict], authorization: str = Header(default="")) -> dict:
    """The harness reports each piece of work it served. Needs the token set at deployment."""
    token = os.environ.get("ACTIVITY_TOKEN", "")
    if not token or not hmac.compare_digest(authorization, f"Bearer {token}"):
        raise HTTPException(401, "not allowed")
    if not db.url():
        raise HTTPException(503, "this console has no database")
    return {"stored": db.add_activity(rows)}
