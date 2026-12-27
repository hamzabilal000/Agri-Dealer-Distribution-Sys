"""Land and dose arithmetic. The language model never does this maths itself."""
from __future__ import annotations

import math
import re
from typing import Any

# Punjab: 1 killa = 1 acre = 8 kanal = 160 marla, 1 murabba = 25 killa
ACRES_PER_UNIT = {"killa": 1.0, "acre": 1.0, "kanal": 1 / 8, "marla": 1 / 160, "murabba": 25.0, "bigha": 0.5, "hectare": 2.47105}


def to_acres(value: float, unit: str) -> float:
    if unit not in ACRES_PER_UNIT:
        raise ValueError(f"Unknown land unit: {unit}")
    if not 0 < value <= 100_000:
        raise ValueError("Land must be more than 0.")
    return value * ACRES_PER_UNIT[unit]


def base_measure(value: float, unit: str) -> tuple[float, str] | None:
    """Liquid in ml, solid in grams, or None when the unit is neither."""
    u = (unit or "").strip().lower().rstrip(".")
    if u in ("l", "lt", "ltr", "ltrs", "liter", "liters", "litre", "litres"):
        return value * 1000, "ml"
    if u in ("ml", "milliliter", "milliliters"):
        return value, "ml"
    if u in ("kg", "kgs", "kilogram", "kilograms"):
        return value * 1000, "g"
    if u in ("g", "gm", "gms", "gram", "grams"):
        return value, "g"
    return None


def pack_size(packaging_size: str | None, stock_unit: str | None) -> tuple[float, str] | None:
    m = re.search(r"(\d+(?:\.\d+)?)\s*([a-zA-Z]+)", packaging_size or "")
    if m:
        size = base_measure(float(m.group(1)), m.group(2))
        return size if size and size[0] > 0 else None
    # Stock counted directly in kg, ltr, ml or grams
    return base_measure(1, stock_unit or "")


def show_amount(value: float, family: str) -> str:
    if value >= 1000:
        return f"{round(value / 1000, 2):g} {'L' if family == 'ml' else 'kg'}"
    return f"{round(value, 1):g} {family}"


def calculate(dose_value: float, dose_unit: str, packaging_size: str | None, stock_unit: str | None, price: float,
              area_value: float, area_unit: str, water_per_acre: float = 100) -> dict[str, Any] | None:
    """None when the dose is not known. packs / cost are None when the pack cannot be compared with the dose."""
    dose = base_measure(float(dose_value or 0), dose_unit)
    if not dose or dose[0] <= 0:
        return None
    acres = to_acres(area_value, area_unit)
    total = dose[0] * acres
    pack = pack_size(packaging_size, stock_unit)
    packs = math.ceil(round(total / pack[0], 6)) if pack and pack[1] == dose[1] else None
    water = acres * water_per_acre
    return {
        "area_value": area_value,
        "area_unit": area_unit,
        "dose_per_acre": show_amount(*dose),
        "total": show_amount(total, dose[1]),
        "water_liters": round(water, 1),
        "tanks": max(1, math.ceil(round(water / 20, 6))) if water else 0,  # 0: goes in the soil, nothing to mix in a spray tank
        "packs": packs,
        "cost": round(packs * price, 2) if packs is not None and price > 0 else None,
    }
