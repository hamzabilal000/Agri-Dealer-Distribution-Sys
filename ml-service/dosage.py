from __future__ import annotations

import math
import re
from typing import Any

# Pakistani & standard land units -> Acres
# In Punjab / Sindh Pakistan: 1 Killa (Qilla) = 1 Acre = 8 Kanals = 160 Marlas; 1 Murabba = 25 Killas/Acres
UNIT_TO_ACRES: dict[str, float] = {
    "acre": 1.0,
    "acres": 1.0,
    "ac": 1.0,
    "ایکڑ": 1.0,
    "killa": 1.0,
    "killas": 1.0,
    "kila": 1.0,
    "kilay": 1.0,
    "killay": 1.0,
    "killey": 1.0,
    "kille": 1.0,
    "qilla": 1.0,
    "qillas": 1.0,
    "qila": 1.0,
    "qilay": 1.0,
    "qilley": 1.0,
    "قلعہ": 1.0,
    "کلہ": 1.0,
    "kanal": 0.125,       # 8 kanals = 1 acre
    "kanals": 0.125,
    "کنال": 0.125,
    "marla": 0.00625,     # 160 marlas = 1 acre (20 marlas = 1 kanal)
    "marlas": 0.00625,
    "مرلہ": 0.00625,
    "murabba": 25.0,      # 1 murabba = 25 killas/acres
    "muraba": 25.0,
    "murabbas": 25.0,
    "مربع": 25.0,
    "bigha": 0.5,         # 2 bighas = 1 acre (standard Punjab usage)
    "bighas": 0.5,
    "بیگھہ": 0.5,
    "hectare": 2.47105,
    "hectares": 2.47105,
    "ha": 2.47105,
}

CANONICAL_LAND_UNIT: dict[str, str] = {
    "acre": "acre",
    "acres": "acre",
    "ac": "acre",
    "ایکڑ": "acre",
    "killa": "killa",
    "killas": "killa",
    "kila": "killa",
    "kilay": "killa",
    "killay": "killa",
    "killey": "killa",
    "kille": "killa",
    "qilla": "killa",
    "qillas": "killa",
    "qila": "killa",
    "qilay": "killa",
    "qilley": "killa",
    "قلعہ": "killa",
    "کلہ": "killa",
    "kanal": "kanal",
    "kanals": "kanal",
    "کنال": "kanal",
    "marla": "marla",
    "marlas": "marla",
    "مرلہ": "marla",
    "murabba": "murabba",
    "muraba": "murabba",
    "murabbas": "murabba",
    "مربع": "murabba",
    "bigha": "bigha",
    "bighas": "bigha",
    "بیگھہ": "bigha",
    "hectare": "hectare",
    "hectares": "hectare",
    "ha": "hectare",
}


def normalize_area(area_value: float, area_unit: str = "killa") -> dict[str, Any]:
    val = max(0.01, float(area_value or 1.0))
    raw_unit = (area_unit or "killa").strip().lower()
    factor = UNIT_TO_ACRES.get(raw_unit, 1.0)
    canonical_unit = CANONICAL_LAND_UNIT.get(raw_unit, "killa")
    acres = val * factor
    return {
        "input_area_value": round(val, 4),
        "input_area_unit": canonical_unit,
        "area_in_acres": round(acres, 4),
        "area_in_killas": round(acres, 4),
        "area_in_kanals": round(acres * 8.0, 2),
        "area_in_marlas": round(acres * 160.0, 1),
    }


def _to_base_measure(value: float, unit: str) -> tuple[float, str]:
    u = (unit or "").strip().lower()
    if u in ("l", "ltr", "ltrs", "liter", "liters", "litre", "litres"):
        return value * 1000.0, "ml"
    if u in ("ml", "milliliter", "milliliters"):
        return value, "ml"
    if u in ("kg", "kgs", "kilogram", "kilograms"):
        return value * 1000.0, "grams"
    if u in ("g", "gm", "gms", "gram", "grams"):
        return value, "grams"
    if u in ("bag", "bags", "packet", "packets", "pack", "bottle", "bottles", "pcs", "pc"):
        return value, "units"
    return value, u or "units"


def parse_pack_size(packaging_size: str | None, fallback_unit: str = "pcs") -> dict[str, Any]:
    text = (packaging_size or "").strip()
    m = re.search(r"(\d+(?:\.\d+)?)\s*([a-zA-Z]+)", text)
    if m:
        raw_val = float(m.group(1))
        raw_unit = m.group(2).lower()
        base_val, family = _to_base_measure(raw_val, raw_unit)
        return {
            "raw": text,
            "value": raw_val,
            "unit": raw_unit,
            "base_value": base_val,
            "base_unit": family,
        }

    # If inventory unit itself is ml/ltr/kg/grams with no packagingSize string
    fb = (fallback_unit or "pcs").strip().lower()
    if fb in ("ml", "ltr", "kg", "grams"):
        base_val, family = _to_base_measure(1.0, fb)
        return {
            "raw": f"1 {fb}",
            "value": 1.0,
            "unit": fb,
            "base_value": base_val,
            "base_unit": family,
        }

    return {
        "raw": text or f"1 {fb}",
        "value": 1.0,
        "unit": fb,
        "base_value": 1.0,
        "base_unit": "units",
    }


def _format_measure(base_value: float, base_unit: str) -> str:
    if base_unit == "ml":
        if base_value >= 1000:
            liters = base_value / 1000.0
            return f"{base_value:,.0f} ml ({liters:g} Liter{'s' if liters != 1 else ''})"
        return f"{base_value:,.0f} ml"
    if base_unit == "grams":
        if base_value >= 1000:
            kgs = base_value / 1000.0
            return f"{base_value:,.0f} g ({kgs:g} kg)"
        return f"{base_value:,.0f} g"
    return f"{base_value:g} {base_unit}"


def calculate_dosage(
    product_name: str,
    dose_per_acre_value: float,
    dose_per_acre_unit: str = "ml",
    packaging_size: str = "500ml",
    sale_price_per_unit: float = 0.0,
    available_quantity: float | None = None,
    inventory_unit: str = "bottles",
    area_value: float = 1.0,
    area_unit: str = "killa",
    water_liters_per_acre: float = 100.0,
) -> dict[str, Any]:
    area = normalize_area(area_value, area_unit)
    acres = area["area_in_acres"]

    dose_val = max(0.0, float(dose_per_acre_value or 0.0))
    dose_unit_clean = (dose_per_acre_unit or "ml").strip().lower()
    dose_base_per_acre, dose_family = _to_base_measure(dose_val, dose_unit_clean)

    total_dose_base = dose_base_per_acre * acres
    total_dose_raw = dose_val * acres

    pack = parse_pack_size(packaging_size, fallback_unit=inventory_unit)
    pack_base = pack["base_value"]
    pack_family = pack["base_unit"]

    # Calculate packs/bottles needed cleanly when units share base family (ml vs L, g vs kg) or direct units
    if dose_base_per_acre <= 0:
        packs_required = 0
        leftover_base = 0.0
    elif dose_family == pack_family and pack_base > 0:
        packs_required = math.ceil(total_dose_base / pack_base)
        leftover_base = max(0.0, (packs_required * pack_base) - total_dose_base)
    elif pack_family == "units" and dose_family == "units":
        packs_required = math.ceil(total_dose_base / max(1.0, pack_base))
        leftover_base = max(0.0, (packs_required * pack_base) - total_dose_base)
    else:
        # Incompatible packaging description (e.g. "1 bottle"); assume 1 bottle covers 1 acre if dose missing
        packs_required = max(1, math.ceil(total_dose_raw / max(1.0, pack["value"])))
        leftover_base = 0.0

    price = max(0.0, float(sale_price_per_unit or 0.0))
    total_cost = round(packs_required * price, 2)
    water_liters = round(acres * max(0.0, float(water_liters_per_acre or 100.0)), 1)
    tanks_20l = math.ceil(water_liters / 20.0) if water_liters > 0 else 0

    in_stock_sufficient = None
    if available_quantity is not None:
        in_stock_sufficient = float(available_quantity) >= packs_required

    total_dose_display = _format_measure(total_dose_base, dose_family)
    leftover_display = _format_measure(leftover_base, dose_family) if leftover_base > 0 else "0"

    return {
        "product_name": product_name,
        **area,
        "dose_per_acre_value": round(dose_val, 3),
        "dose_per_acre_unit": dose_unit_clean,
        "total_dose_value": round(total_dose_base if dose_family in ("ml", "grams") else total_dose_raw, 2),
        "total_dose_unit": dose_family,
        "total_dose_display": total_dose_display,
        "water_liters_per_acre": water_liters_per_acre,
        "water_liters_required": water_liters,
        "spray_tanks_20l": tanks_20l,
        "pack_size_display": pack["raw"],
        "inventory_unit": inventory_unit or "bottles",
        "packs_required": packs_required,
        "leftover_display": leftover_display,
        "price_per_pack_pkr": price,
        "total_estimated_cost_pkr": total_cost,
        "available_stock_qty": available_quantity,
        "in_stock_sufficient": in_stock_sufficient,
        "step_by_step_formula": (
            f"{area['input_area_value']:g} {area['input_area_unit']} = {acres:g} acres | "
            f"{acres:g} × {dose_val:g} {dose_unit_clean}/acre = {total_dose_display} total | "
            f"Using {pack['raw']} packs -> {packs_required} {inventory_unit or 'packs'} needed"
            + (f" (₨{total_cost:,.0f} total)" if price > 0 else "")
        ),
    }
