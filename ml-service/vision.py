from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort
from PIL import Image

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

    def _tensor(self, img: Image.Image) -> np.ndarray:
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

    def read(self, image: Image.Image, crop: str | None = None, top_k: int = 5) -> dict[str, Any]:
        """Top guesses. With `crop`, only the classes of that crop are compared.

        `crop_share` is how much the model itself believed in that crop before being told. When it is
        low, the photo does not look like that crop to the model and its disease guess means little.
        """
        if not self.is_loaded or self.session is None:
            raise RuntimeError("Vision model is not loaded.")
        out = self.session.run(None, {self.input_name: self._tensor(image)})[0][0].astype(np.float64)
        if not (0.98 <= out.sum() <= 1.02 and out.min() >= 0):
            out = np.exp(out - out.max())
            out = out / out.sum()

        ids = list(range(len(out)))
        share = 1.0
        if crop:
            ids = [i for i in ids if self.parsed_labels[i]["crop"].lower() == crop.lower()]
            share = float(sum(out[i] for i in ids))
            if not ids:
                return {"crop_known": False, "crop_share": 0.0, "guesses": []}
        ids.sort(key=lambda i: -out[i])
        guesses = [{
            "crop": self.parsed_labels[i]["crop"],
            "problem": self.parsed_labels[i]["condition"],
            "not_crop": self.parsed_labels[i]["raw_label"].lower().startswith("not_crop"),
            "confidence": round(float(out[i]) / max(share, 1e-9), 4),
        } for i in ids[:top_k]]
        return {"crop_known": True, "crop_share": round(share, 4), "guesses": guesses}

    def crops(self) -> list[str]:
        return sorted({m["crop"] for m in self.parsed_labels.values() if not m["raw_label"].lower().startswith("not_crop")})

    def problems(self, crop: str) -> list[str]:
        return [m["condition"] for m in self.parsed_labels.values() if m["crop"].lower() == crop.lower()]


vision_classifier = CropVisionClassifier()
