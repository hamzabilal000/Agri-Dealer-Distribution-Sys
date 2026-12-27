from __future__ import annotations

import hmac
import logging
import os
from contextlib import asynccontextmanager
from typing import Any

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from pydantic import BaseModel, Field

load_dotenv()

from agent import api_key, model_names, run_turn  # noqa: E402  (needs the .env values)
from agronomy_kb import DEFAULT_AGRONOMY_CATALOG  # noqa: E402
from shop import Shop  # noqa: E402
from vision import vision_classifier  # noqa: E402

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    vision_classifier.load()
    yield


app = FastAPI(title="Vehari Zarai Corp: AI Help service", version="3.0.0", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


def only_backend(request: Request, x_service_key: str = Header(default="")) -> None:
    """Only our own backend may use this service. Without this, anybody with the link could spend the Gemini quota."""
    expected = (os.getenv("AI_SERVICE_KEY") or "").strip()
    if not expected:
        if request.client and request.client.host in ("127.0.0.1", "::1") and "x-forwarded-for" not in request.headers:
            return  # both parts on one computer while developing
        raise HTTPException(status_code=503, detail="AI_SERVICE_KEY is not set on the AI service.")
    if not hmac.compare_digest(x_service_key.encode(), expected.encode()):
        raise HTTPException(status_code=403, detail="AI_SERVICE_KEY does not match between the backend and the AI service.")


class ChatRequest(BaseModel):
    message: str = Field(default="", max_length=2000)
    history: list[dict[str, str]] = Field(default_factory=list, max_length=20)
    state: dict[str, Any] = Field(default_factory=dict)
    words: list[dict[str, str]] = Field(default_factory=list, max_length=1000)
    bill: dict[str, Any] | None = None
    quick: bool = False
    image_base64: str | None = Field(default=None, max_length=14_000_000)
    shop_name: str = "the shop"
    inventory: list[dict[str, Any]] = Field(default_factory=list)
    customers: list[dict[str, Any]] = Field(default_factory=list)
    stats: dict[str, Any] = Field(default_factory=dict)
    receivables: dict[str, Any] = Field(default_factory=dict)


@app.get("/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "vision_loaded": vision_classifier.is_loaded}


@app.get("/info", dependencies=[Depends(only_backend)])
def info() -> dict[str, Any]:
    return {"success": True, "smart": bool(api_key()), "model": model_names()[0] if api_key() else None, "crops": vision_classifier.crops()}


@app.get("/catalog-seed-template", dependencies=[Depends(only_backend)])
def catalog_seed_template() -> dict[str, Any]:
    return {"success": True, "products": DEFAULT_AGRONOMY_CATALOG}


@app.post("/agent/chat", dependencies=[Depends(only_backend)])
def agent_chat(p: ChatRequest) -> dict[str, Any]:
    if not p.message.strip() and not p.image_base64 and not p.bill:
        raise HTTPException(status_code=400, detail="Write a message or add a photo.")
    shop = Shop(name=p.shop_name, inventory=p.inventory, customers=p.customers, stats=p.stats, receivables=p.receivables, state=dict(p.state), words=p.words)
    return {"success": True, **run_turn(p.message.strip(), shop, p.history, p.image_base64, p.bill, p.quick)}
