from __future__ import annotations

import base64
import io
import json
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps

MODELS_DIR = Path(__file__).resolve().parent / "models"
ONNX_PATH = MODELS_DIR / "best.onnx"
LABELS_PATH = MODELS_DIR / "labels.json"
METRICS_PATH = MODELS_DIR / "metrics.json"


def parse_class_label(raw_label: str) -> dict[str, Any]:
    raw = str(raw_label).strip()
    if "___" in raw:
        crop_part, cond_part = raw.split("___", 1)
    elif raw.lower().startswith(("banana_", "radish_")):
        crop_part, cond_part = raw.split("_", 1)
    elif "_" in raw:
        crop_part, cond_part = raw.split("_", 1)
    else:
        crop_part, cond_part = "Crop", raw

    crop = crop_part.replace("_", " ").strip()
    if crop.lower() == "bellpepper":
        crop = "Bell Pepper"
    else:
        crop = crop.title()

    cond_clean = cond_part.replace("_", " ").strip()
    if cond_clean.lower() == "yb sigatoka":
        condition = "Yellow & Black Sigatoka"
    elif cond_clean.lower() == "downey mildew":
        condition = "Downy Mildew"
    elif cond_clean.lower() == "insectpest":
        condition = "Insect Pest"
    else:
        condition = cond_clean.title()

    is_healthy = "healthy" in condition.lower()
    return {
        "raw_label": raw,
        "crop": crop,
        "condition": condition,
        "is_healthy": is_healthy,
        "display_name": f"{crop} — {condition}",
    }


class CropVisionClassifier:
    def __init__(self) -> None:
        self.session: ort.InferenceSession | None = None
        self.input_name: str = "images"
        self.imgsz: int = 256
        self.labels: dict[int, str] = {}
        self.parsed_labels: dict[int, dict[str, Any]] = {}
        self.metrics: dict[str, Any] = {}

    def load(self) -> None:
        if not ONNX_PATH.exists():
            raise RuntimeError(f"ONNX vision model not found: {ONNX_PATH}")
        if not LABELS_PATH.exists():
            raise RuntimeError(f"Class labels file not found: {LABELS_PATH}")

        with open(LABELS_PATH, "r", encoding="utf-8") as f:
            raw_labels = json.load(f)

        self.labels = {int(k): str(v) for k, v in raw_labels.items()}
        self.parsed_labels = {idx: parse_class_label(name) for idx, name in self.labels.items()}

        if METRICS_PATH.exists():
            with open(METRICS_PATH, "r", encoding="utf-8") as f:
                self.metrics = json.load(f)
                self.imgsz = int(self.metrics.get("imgsz", 256))

        opts = ort.SessionOptions()
        opts.inter_op_num_threads = 2
        opts.intra_op_num_threads = 4
        self.session = ort.InferenceSession(
            str(ONNX_PATH),
            sess_options=opts,
            providers=["CPUExecutionProvider"],
        )
        self.input_name = self.session.get_inputs()[0].name

    @property
    def is_loaded(self) -> bool:
        return self.session is not None and len(self.labels) > 0

    def _preprocess(self, image_bytes: bytes) -> np.ndarray:
        img = Image.open(io.BytesIO(image_bytes))
        img = ImageOps.exif_transpose(img).convert("RGB")

        # Match Ultralytics classify validation transform: resize shorter side -> center crop -> [0, 1] RGB
        w, h = img.size
        target = self.imgsz
        if w < h:
            new_w = target
            new_h = max(target, int(round(h * (target / w))))
        else:
            new_h = target
            new_w = max(target, int(round(w * (target / h))))

        img = img.resize((new_w, new_h), Image.Resampling.BILINEAR)
        left = (new_w - target) // 2
        top = (new_h - target) // 2
        img = img.crop((left, top, left + target, top + target))

        arr = np.asarray(img, dtype=np.float32) / 255.0
        arr = np.transpose(arr, (2, 0, 1))
        return np.expand_dims(arr, axis=0)

    def predict_bytes(self, image_bytes: bytes, top_k: int = 5) -> dict[str, Any]:
        if not self.is_loaded or self.session is None:
            raise RuntimeError("Vision model is not loaded.")

        tensor = self._preprocess(image_bytes)
        raw_out = self.session.run(None, {self.input_name: tensor})[0][0].astype(np.float64)

        total = float(raw_out.sum())
        if not (0.98 <= total <= 1.02 and float(raw_out.min()) >= 0.0):
            shifted = raw_out - np.max(raw_out)
            exp = np.exp(shifted)
            probs = exp / np.sum(exp)
        else:
            probs = raw_out

        top_indices = np.argsort(-probs)[:top_k]
        predictions: list[dict[str, Any]] = []
        for idx in top_indices:
            cid = int(idx)
            conf = float(probs[cid])
            meta = self.parsed_labels[cid]
            predictions.append({
                "class_id": cid,
                "raw_label": meta["raw_label"],
                "crop": meta["crop"],
                "condition": meta["condition"],
                "display_name": meta["display_name"],
                "is_healthy": meta["is_healthy"],
                "confidence": round(conf, 4),
                "confidence_pct": round(conf * 100.0, 2),
            })

        top1 = predictions[0]
        low_confidence = top1["confidence"] < 0.65
        clarifying_questions = []
        if low_confidence:
            clarifying_questions = [
                "Please confirm which crop this is (e.g. Wheat, Cotton, Rice, Chili, Tomato).",
                "Are you seeing insects on the underside of the leaf (whitefly, aphids, mites) or mainly spots/rust?",
                "How old is the crop and did you apply any spray or fertilizer in the last 7 days?",
            ]

        return {
            "top_prediction": top1,
            "top_predictions": predictions,
            "low_confidence": low_confidence,
            "clarifying_questions": clarifying_questions,
            "model_metrics": self.metrics,
        }

    def predict_base64(self, image_base64: str, top_k: int = 5) -> dict[str, Any]:
        payload = image_base64.strip()
        if "," in payload and payload.startswith("data:"):
            payload = payload.split(",", 1)[1]
        image_bytes = base64.b64decode(payload)
        return self.predict_bytes(image_bytes, top_k=top_k)

    def grouped_catalog(self) -> dict[str, list[dict[str, Any]]]:
        grouped: dict[str, list[dict[str, Any]]] = {}
        for cid in sorted(self.parsed_labels.keys()):
            meta = self.parsed_labels[cid]
            grouped.setdefault(meta["crop"], []).append({
                "class_id": cid,
                "raw_label": meta["raw_label"],
                "condition": meta["condition"],
                "display_name": meta["display_name"],
                "is_healthy": meta["is_healthy"],
            })
        return dict(sorted(grouped.items(), key=lambda x: x[0]))


vision_classifier = CropVisionClassifier()
