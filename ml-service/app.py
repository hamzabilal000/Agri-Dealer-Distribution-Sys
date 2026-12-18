from __future__ import annotations

import json
import os
from contextlib import asynccontextmanager
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from agent import AgentContextState, CROP_TEXT_ALIASES, DISEASE_TEXT_ALIASES, run_agent_turn
from agronomy_kb import DEFAULT_AGRONOMY_CATALOG, get_kb_entry, match_inventory_for_kb
from dosage import UNIT_TO_ACRES, calculate_dosage
from vision import vision_classifier

load_dotenv()


@asynccontextmanager
async def lifespan(app: FastAPI):
    vision_classifier.load()
    yield


app = FastAPI(
    title="Vehari Zarai Corp — Agri Vision & Agentic AI Service",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PredictionRequest(BaseModel):
    crop: str = Field(..., min_length=1)
    disease: str = Field(..., min_length=1)
    area_value: float = 1.0
    area_unit: str = "killa"
    inventory_items: list[dict[str, Any]] | None = None
    context: dict[str, Any] | None = None


class DiagnoseJsonRequest(BaseModel):
    image_base64: str = Field(..., min_length=10)
    area_value: float = 1.0
    area_unit: str = "killa"
    inventory_items: list[dict[str, Any]] | None = None


class DosageRequest(BaseModel):
    product_name: str = Field(..., min_length=1)
    dose_per_acre_value: float = Field(..., ge=0)
    dose_per_acre_unit: str = "ml"
    packaging_size: str = "500ml"
    sale_price_per_unit: float = 0.0
    available_quantity: float | None = None
    inventory_unit: str = "bottles"
    area_value: float = 1.0
    area_unit: str = "killa"
    water_liters_per_acre: float = 100.0


class AgentChatRequest(BaseModel):
    message: str = ""
    history: list[dict[str, str]] = Field(default_factory=list)
    image_base64: str | None = None
    area_value: float = 1.0
    area_unit: str = "killa"
    branch_name: str = "Active Branch"
    user_name: str = "Shop Owner"
    inventory_items: list[dict[str, Any]] = Field(default_factory=list)
    customers: list[dict[str, Any]] = Field(default_factory=list)
    companies: list[dict[str, Any]] = Field(default_factory=list)
    dashboard_stats: dict[str, Any] = Field(default_factory=dict)
    receivables: dict[str, Any] = Field(default_factory=dict)
    payables_summary: dict[str, Any] = Field(default_factory=dict)
    gemini_api_key: str | None = None


@app.get("/health")
def health() -> dict[str, Any]:
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    gemini_configured = bool(api_key and api_key != "your_google_ai_studio_api_key")
    return {
        "status": "ok",
        "service": "greenvault-agentic-ai",
        "vision_loaded": vision_classifier.is_loaded,
        "num_classes": len(vision_classifier.labels),
        "metrics": vision_classifier.metrics,
        "gemini_configured": gemini_configured,
        "gemini_model": os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite"),
    }


@app.get("/model-info")
def model_info() -> dict[str, Any]:
    if not vision_classifier.is_loaded:
        raise HTTPException(status_code=503, detail="Vision model not loaded yet.")
    grouped = vision_classifier.grouped_catalog()
    return {
        "success": True,
        "metrics": vision_classifier.metrics,
        "num_classes": len(vision_classifier.labels),
        "num_crops": len(grouped),
        "crops": grouped,
        "supported_land_units": ["killa", "acre", "kanal", "marla", "murabba", "bigha", "hectare"],
    }


@app.get("/catalog-seed-template")
def catalog_seed_template() -> dict[str, Any]:
    return {"success": True, "products": DEFAULT_AGRONOMY_CATALOG}


@app.post("/predict")
def predict_crop_disease(payload: PredictionRequest) -> dict[str, Any]:
    crop_clean = CROP_TEXT_ALIASES.get(payload.crop.strip().lower(), payload.crop.strip().title())
    dis_clean = DISEASE_TEXT_ALIASES.get(payload.disease.strip().lower(), payload.disease.strip().title())
    kb = get_kb_entry(crop_clean, dis_clean)
    stock_matches = match_inventory_for_kb(
        kb,
        payload.inventory_items or [],
        area_value=payload.area_value,
        area_unit=payload.area_unit,
    )
    best = stock_matches.get("best_in_stock")
    primary_brand = best["product_name"] if best else (kb.get("recommended_brands_pk") or ["Confidor 20% SL"])[0]
    return {
        "product_name": primary_brand,
        "confidence": 0.95 if best else 0.85,
        "normalized_crop": crop_clean,
        "normalized_disease": dis_clean,
        "agronomy": kb,
        "stock_matches": stock_matches,
    }


@app.post("/diagnose")
async def diagnose_upload(
    file: UploadFile = File(...),
    area_value: float = Form(1.0),
    area_unit: str = Form("killa"),
    inventory_json: str = Form("[]"),
) -> dict[str, Any]:
    if not vision_classifier.is_loaded:
        raise HTTPException(status_code=503, detail="Vision model is still loading.")

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")

    try:
        inventory_items = json.loads(inventory_json) if inventory_json else []
    except json.JSONDecodeError:
        inventory_items = []

    vision_res = vision_classifier.predict_bytes(image_bytes, top_k=5)
    top1 = vision_res["top_prediction"]
    kb = get_kb_entry(top1["raw_label"])
    stock_matches = match_inventory_for_kb(
        kb,
        inventory_items,
        area_value=area_value,
        area_unit=area_unit,
    )
    return {
        "success": True,
        "vision": vision_res,
        "agronomy": kb,
        "stock_matches": stock_matches,
    }


@app.post("/diagnose-base64")
def diagnose_base64(payload: DiagnoseJsonRequest) -> dict[str, Any]:
    if not vision_classifier.is_loaded:
        raise HTTPException(status_code=503, detail="Vision model is still loading.")
    try:
        vision_res = vision_classifier.predict_base64(payload.image_base64, top_k=5)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image data: {exc}") from exc

    top1 = vision_res["top_prediction"]
    kb = get_kb_entry(top1["raw_label"])
    stock_matches = match_inventory_for_kb(
        kb,
        payload.inventory_items or [],
        area_value=payload.area_value,
        area_unit=payload.area_unit,
    )
    return {
        "success": True,
        "vision": vision_res,
        "agronomy": kb,
        "stock_matches": stock_matches,
    }


@app.post("/calculate-dosage")
def calculate_dosage_endpoint(payload: DosageRequest) -> dict[str, Any]:
    if payload.area_unit.strip().lower() not in UNIT_TO_ACRES:
        raise HTTPException(status_code=400, detail=f"Unsupported land unit: {payload.area_unit}")
    result = calculate_dosage(
        product_name=payload.product_name,
        dose_per_acre_value=payload.dose_per_acre_value,
        dose_per_acre_unit=payload.dose_per_acre_unit,
        packaging_size=payload.packaging_size,
        sale_price_per_unit=payload.sale_price_per_unit,
        available_quantity=payload.available_quantity,
        inventory_unit=payload.inventory_unit,
        area_value=payload.area_value,
        area_unit=payload.area_unit,
        water_liters_per_acre=payload.water_liters_per_acre,
    )
    return {"success": True, "dosage": result}


@app.post("/agent/chat")
def agent_chat(payload: AgentChatRequest) -> dict[str, Any]:
    if not payload.message.strip() and not payload.image_base64:
        raise HTTPException(status_code=400, detail="Provide a message or attach a crop image.")

    ctx = AgentContextState(
        inventory=payload.inventory_items,
        customers=payload.customers,
        companies=payload.companies,
        dashboard_stats=payload.dashboard_stats,
        receivables=payload.receivables,
        payables_summary=payload.payables_summary,
        image_base64=payload.image_base64,
        area_value=payload.area_value,
        area_unit=payload.area_unit,
        branch_name=payload.branch_name,
        user_name=payload.user_name,
    )
    result = run_agent_turn(
        message=payload.message,
        ctx=ctx,
        history=payload.history,
        gemini_api_key=payload.gemini_api_key,
    )
    return {"success": True, **result}
