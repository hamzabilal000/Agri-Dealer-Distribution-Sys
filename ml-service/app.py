from pathlib import Path
from typing import Any
import warnings

import joblib
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sklearn.exceptions import InconsistentVersionWarning

warnings.filterwarnings("ignore", category=InconsistentVersionWarning)

BASE_DIR = Path(__file__).resolve().parent
MODEL_DIR = BASE_DIR / "greenvault_model"
MODEL_PATH = MODEL_DIR / "best_model.pkl"
ENCODERS_PATH = MODEL_DIR / "label_encoders.pkl"

CROP_ALIASES = {
    "gandum": "Wheat", "kanak": "Wheat", "wheat": "Wheat",
    "kapas": "Cotton", "cotton": "Cotton",
    "chawal": "Rice", "rice": "Rice", "dhaan": "Rice",
    "makai": "Maize", "corn": "Maize", "maize": "Maize",
}

DISEASE_ALIASES = {
    "zung": "Rust", "rust": "Rust",
    "safed makhi": "Whitefly", "whitefly": "Whitefly", "white fly": "Whitefly",
    "tela": "Aphid", "aphid": "Aphid",
    "blight": "Blight", "jhulsa": "Blight",
}

INPUT_KEY_ALIASES = {
    "crop": ("crop", "crop_name", "target_crop", "Crop", "Crop Name"),
    "disease": ("disease", "disease_name", "issue", "target_issue", "Disease", "Disease Name"),
}

OUTPUT_KEY_ALIASES = (
    "product_name", "product", "recommended_product", "label", "target", "y", "Product Name",
)


class PredictionRequest(BaseModel):
    crop: str = Field(..., min_length=1)
    disease: str = Field(..., min_length=1)
    context: dict[str, Any] | None = None


class PredictionResponse(BaseModel):
    product_name: str
    confidence: float | None = None
    normalized_crop: str
    normalized_disease: str


def clean_text(value: str) -> str:
    return " ".join(str(value).strip().split())


def normalize_lookup(value: str, aliases: dict[str, str]) -> str:
    cleaned = clean_text(value)
    return aliases.get(cleaned.lower(), cleaned.title())


def load_pickle(path: Path) -> Any:
    if not path.exists():
        raise RuntimeError(f"Required file not found: {path}")
    return joblib.load(path)


app = FastAPI(title="GreenVault ML Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

model = None
label_encoders = None


@app.on_event("startup")
def startup() -> None:
    global model, label_encoders
    model = load_pickle(MODEL_PATH)
    if hasattr(model, "n_jobs"):
        model.n_jobs = 1
    label_encoders = load_pickle(ENCODERS_PATH)


@app.get("/health")
def health():
    return {"status": "ok", "service": "greenvault-ml"}


def encoder_dict():
    if isinstance(label_encoders, dict):
        return label_encoders
    raise HTTPException(status_code=500, detail="label_encoders.pkl must contain a dictionary.")


def find_encoder(keys):
    encoders = encoder_dict()
    lower_lookup = {str(key).lower(): key for key in encoders.keys()}
    for key in keys:
        actual_key = lower_lookup.get(key.lower())
        if actual_key is not None:
            return str(actual_key), encoders[actual_key]
    return None, None


def encode_value(encoder, value: str, label: str) -> int:
    classes = [str(item) for item in getattr(encoder, "classes_", [])]
    lower_to_class = {item.lower(): item for item in classes}
    matched = lower_to_class.get(value.lower())
    if matched is None:
        allowed = ", ".join(classes[:12])
        suffix = "..." if len(classes) > 12 else ""
        raise HTTPException(status_code=400, detail=f'Unknown {label} "{value}". Known: {allowed}{suffix}')
    return int(encoder.transform([matched])[0])


def choose_default(field_name: str) -> str:
    defaults = {
        "category": "Fungicide", "region": "Punjab", "season": "Rabi",
        "sales_channel": "Dealer", "source_confidence": "Verified", "stock_status": "Available",
    }
    return defaults[field_name]


def encode_feature(field_name: str, value: str) -> int:
    _, encoder = find_encoder((field_name,))
    if encoder is None:
        raise HTTPException(status_code=500, detail=f'Missing encoder for "{field_name}".')
    return encode_value(encoder, value, field_name)


def numeric_value(context, field_name: str, default: float) -> float:
    value = context.get(field_name, default)
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def build_feature_vector(crop: str, disease: str, context):
    context = context or {}
    if getattr(model, "n_features_in_", None) == 2:
        crop_key, crop_encoder = find_encoder(INPUT_KEY_ALIASES["crop"])
        disease_key, disease_encoder = find_encoder(INPUT_KEY_ALIASES["disease"])
        if crop_encoder is None or disease_encoder is None:
            available = ", ".join(map(str, encoder_dict().keys()))
            raise HTTPException(status_code=500, detail=f"Could not find encoders. Available: {available}")
        return np.array([[
            encode_value(crop_encoder, crop, crop_key or "crop"),
            encode_value(disease_encoder, disease, disease_key or "disease"),
        ]])

    category = clean_text(str(context.get("category") or choose_default("category")))
    region = clean_text(str(context.get("region") or choose_default("region")))
    season = clean_text(str(context.get("season") or choose_default("season")))
    sales_channel = clean_text(str(context.get("sales_channel") or choose_default("sales_channel")))
    source_confidence = clean_text(str(context.get("source_confidence") or choose_default("source_confidence")))
    stock_status = clean_text(str(context.get("stock_status") or choose_default("stock_status")))

    features = [
        encode_feature("target_crop", crop),
        encode_feature("target_issue", disease),
        encode_feature("category", category),
        encode_feature("region", region),
        encode_feature("season", season),
        encode_feature("sales_channel", sales_channel),
        encode_feature("source_confidence", source_confidence),
        encode_feature("stock_status", stock_status),
        numeric_value(context, "avg_price_pkr", 0),
        numeric_value(context, "margin_percent", 0),
        numeric_value(context, "record_id", 0),
    ]
    expected = getattr(model, "n_features_in_", len(features))
    if expected != len(features):
        raise HTTPException(status_code=500, detail=f"Model expects {expected} features, built {len(features)}.")
    return np.array([features])


def decode_prediction(raw_prediction):
    val = raw_prediction[0] if isinstance(raw_prediction, (list, tuple, np.ndarray)) else raw_prediction
    if isinstance(val, np.generic):
        val = val.item()
    if isinstance(val, str):
        return val
    output_key, output_encoder = find_encoder(OUTPUT_KEY_ALIASES)
    if output_encoder is None:
        input_keys = {a.lower() for aliases in INPUT_KEY_ALIASES.values() for a in aliases}
        candidates = [enc for key, enc in encoder_dict().items() if str(key).lower() not in input_keys and hasattr(enc, "inverse_transform")]
        output_encoder = candidates[0] if candidates else None
    if output_encoder is None:
        return str(val)
    return str(output_encoder.inverse_transform([int(val)])[0])


def prediction_confidence(features):
    if not hasattr(model, "predict_proba"):
        return None
    probs = model.predict_proba(features)
    return round(float(np.max(probs)), 4)


@app.post("/predict", response_model=PredictionResponse)
def predict(payload: PredictionRequest):
    if model is None or label_encoders is None:
        raise HTTPException(status_code=503, detail="Model is still loading.")
    crop = normalize_lookup(payload.crop, CROP_ALIASES)
    disease = normalize_lookup(payload.disease, DISEASE_ALIASES)
    features = build_feature_vector(crop, disease, payload.context)
    raw = model.predict(features)
    product_name = decode_prediction(raw)
    return PredictionResponse(
        product_name=product_name,
        confidence=prediction_confidence(features),
        normalized_crop=crop,
        normalized_disease=disease,
    )
