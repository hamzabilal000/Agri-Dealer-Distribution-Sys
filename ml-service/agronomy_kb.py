from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from dosage import calculate_dosage
from vision import parse_class_label

LABELS_PATH = Path(__file__).resolve().parent / "models" / "labels.json"

# Curated starter Pakistani agri-input catalog (can also be seeded into branch Inventory)
DEFAULT_AGRONOMY_CATALOG: list[dict[str, Any]] = [
    {
        "companyName": "Bayer CropScience",
        "productName": "Confidor 20% SL",
        "productType": "Insecticide",
        "chemicalType": "Imidacloprid 20% SL",
        "activeIngredient": "Imidacloprid 20% SL",
        "packagingSize": "250ml",
        "packagingForm": "liquid",
        "unit": "bottles",
        "purchasePricePerUnit": 980,
        "salePricePerUnit": 1150,
        "quantity": 40,
        "lowStockThreshold": 8,
        "targetCrops": ["Cotton", "Wheat", "Chili", "Rice", "Citrus", "Mango", "Tomato", "Potato"],
        "targetIssues": ["Aphid", "Jassid", "Thrips", "Whitefly", "Gall_Midge", "Hopper", "Leaf_Curl", "Tungro"],
        "dosePerAcreValue": 250,
        "dosePerAcreUnit": "ml",
        "applicationMethod": "Foliar spray in 100L water/acre during morning or evening hours.",
        "safetyNotes": "Harmful to bees; avoid spraying during active flowering. Pre-harvest interval (PHI): 14 days.",
    },
    {
        "companyName": "Syngenta Pakistan",
        "productName": "Polo 500 SC",
        "productType": "Insecticide / Acaricide",
        "chemicalType": "Diafenthiuron 500 SC",
        "activeIngredient": "Diafenthiuron 500 SC",
        "packagingSize": "500ml",
        "packagingForm": "liquid",
        "unit": "bottles",
        "purchasePricePerUnit": 2300,
        "salePricePerUnit": 2650,
        "quantity": 32,
        "lowStockThreshold": 6,
        "targetCrops": ["Cotton", "Chili", "Tomato", "Potato", "Cauliflower", "Citrus"],
        "targetIssues": ["Whitefly", "Jassid", "Thrips", "Mite", "Spider_Mites", "Aphid", "Leaf_Curl_Virus"],
        "dosePerAcreValue": 200,
        "dosePerAcreUnit": "ml",
        "applicationMethod": "Translaminar spray covering the underside of leaves in 100-120L water/acre.",
        "safetyNotes": "Wear gloves and mask; repeat after 10-12 days if whitefly nymph pressure remains high.",
    },
    {
        "companyName": "UPL / Arysta",
        "productName": "Ulala 50% WG",
        "productType": "Insecticide",
        "chemicalType": "Flonicamid 50% WG",
        "activeIngredient": "Flonicamid 50% WG",
        "packagingSize": "80g",
        "packagingForm": "granules",
        "unit": "packets",
        "purchasePricePerUnit": 1150,
        "salePricePerUnit": 1350,
        "quantity": 45,
        "lowStockThreshold": 10,
        "targetCrops": ["Cotton", "Chili", "Wheat", "Potato", "Tomato"],
        "targetIssues": ["Whitefly", "Aphid", "Jassid", "Thrips", "Leaf_Curl_Virus", "Yellowing"],
        "dosePerAcreValue": 80,
        "dosePerAcreUnit": "grams",
        "applicationMethod": "Dissolve 80g pack in 100L water/acre; stops insect feeding within 1 hour.",
        "safetyNotes": "Safe for beneficial insects; PHI 7-14 days.",
    },
    {
        "companyName": "FMC Pakistan",
        "productName": "Priority 10.8% EC",
        "productType": "Insect Growth Regulator",
        "chemicalType": "Pyriproxyfen 10.8% EC",
        "activeIngredient": "Pyriproxyfen 10.8% EC",
        "packagingSize": "500ml",
        "packagingForm": "emulsion",
        "unit": "bottles",
        "purchasePricePerUnit": 1450,
        "salePricePerUnit": 1700,
        "quantity": 28,
        "lowStockThreshold": 6,
        "targetCrops": ["Cotton", "Chili", "Tomato", "Citrus"],
        "targetIssues": ["Whitefly", "Mealybug", "Leaf_Curl_Virus"],
        "dosePerAcreValue": 500,
        "dosePerAcreUnit": "ml",
        "applicationMethod": "Spray evenly on lower leaf surface to sterilize whitefly eggs & nymphs (100L water/acre).",
        "safetyNotes": "Best rotated with Diafenthiuron or Acetamiprid to prevent resistance.",
    },
    {
        "companyName": "FMC Pakistan",
        "productName": "Coragen 20% SC",
        "productType": "Insecticide",
        "chemicalType": "Chlorantraniliprole 20% SC",
        "activeIngredient": "Chlorantraniliprole 20% SC",
        "packagingSize": "60ml",
        "packagingForm": "liquid",
        "unit": "bottles",
        "purchasePricePerUnit": 1420,
        "salePricePerUnit": 1650,
        "quantity": 35,
        "lowStockThreshold": 8,
        "targetCrops": ["Cotton", "Maize", "Rice", "Sugarcane", "Chili", "Tomato"],
        "targetIssues": ["Pink_Bollworm", "American_Bollworm", "Bollworm", "Fall_Armyworm", "Army_Worm", "Stem_Borer", "Hispa"],
        "dosePerAcreValue": 50,
        "dosePerAcreUnit": "ml",
        "applicationMethod": "Mix 50-60ml in 100L water/acre and spray at early larval hatch.",
        "safetyNotes": "Long residual control (14-21 days). Low toxicity to pollinators; PHI 7 days.",
    },
    {
        "companyName": "Syngenta Pakistan",
        "productName": "Proclaim 1.9% EC",
        "productType": "Insecticide",
        "chemicalType": "Emamectin Benzoate 1.9% EC",
        "activeIngredient": "Emamectin Benzoate 1.9% EC",
        "packagingSize": "400ml",
        "packagingForm": "emulsion",
        "unit": "bottles",
        "purchasePricePerUnit": 1050,
        "salePricePerUnit": 1250,
        "quantity": 50,
        "lowStockThreshold": 10,
        "targetCrops": ["Cotton", "Maize", "Chili", "Tomato", "Cauliflower", "Radish"],
        "targetIssues": ["American_Bollworm", "Bollworm", "Army_Worm", "Fall_Armyworm", "Pink_Bollworm", "Flea_Beetle", "Insectpest"],
        "dosePerAcreValue": 200,
        "dosePerAcreUnit": "ml",
        "applicationMethod": "Spray in 100L water/acre targeting fruiting bodies and young shoots.",
        "safetyNotes": "Apply late afternoon; avoid drift near fish ponds.",
    },
    {
        "companyName": "Syngenta Pakistan",
        "productName": "Virtako 40% WG",
        "productType": "Insecticide",
        "chemicalType": "Thiamethoxam + Chlorantraniliprole",
        "activeIngredient": "Thiamethoxam 20% + Chlorantraniliprole 20% WG",
        "packagingSize": "40g",
        "packagingForm": "granules",
        "unit": "packets",
        "purchasePricePerUnit": 880,
        "salePricePerUnit": 1050,
        "quantity": 45,
        "lowStockThreshold": 10,
        "targetCrops": ["Rice", "Maize", "Wheat", "Sugarcane"],
        "targetIssues": ["Stem_Borer", "Stem_Fly", "Hispa", "Fall_Armyworm", "Cutting_Weevil"],
        "dosePerAcreValue": 40,
        "dosePerAcreUnit": "grams",
        "applicationMethod": "Spray in 100L water/acre or broadcast mixed with urea/sand for rice stem borer.",
        "safetyNotes": "Wait 14 days before harvest.",
    },
    {
        "companyName": "Syngenta Pakistan",
        "productName": "Vertimec 1.8% EC",
        "productType": "Acaricide / Insecticide",
        "chemicalType": "Abamectin 1.8% EC",
        "activeIngredient": "Abamectin 1.8% EC",
        "packagingSize": "250ml",
        "packagingForm": "emulsion",
        "unit": "bottles",
        "purchasePricePerUnit": 1220,
        "salePricePerUnit": 1450,
        "quantity": 25,
        "lowStockThreshold": 5,
        "targetCrops": ["Tomato", "Wheat", "Cotton", "Chili", "Citrus", "Mango"],
        "targetIssues": ["Spider_Mites", "Mite", "Thrips", "Red_Cotton_Bug"],
        "dosePerAcreValue": 200,
        "dosePerAcreUnit": "ml",
        "applicationMethod": "Thorough leaf-underside coverage in 100-120L water/acre.",
        "safetyNotes": "Toxic to bees & aquatic life; PHI 7-14 days.",
    },
    {
        "companyName": "Bayer CropScience",
        "productName": "Nativo 75% WG",
        "productType": "Fungicide",
        "chemicalType": "Tebuconazole + Trifloxystrobin 75% WG",
        "activeIngredient": "Tebuconazole 50% + Trifloxystrobin 25% WG",
        "packagingSize": "100g",
        "packagingForm": "granules",
        "unit": "packets",
        "purchasePricePerUnit": 1520,
        "salePricePerUnit": 1780,
        "quantity": 38,
        "lowStockThreshold": 8,
        "targetCrops": ["Wheat", "Rice", "Maize", "Mango", "Chili", "Tomato", "Groundnut", "Apple", "Grape"],
        "targetIssues": [
            "Yellow_Rust", "Brown_Rust", "Black_Stem_Rust", "Rust", "Leaf_Blast", "Neck_Blast",
            "Blast", "Sheath_Blight", "Brown_Spot", "Anthracnose", "Powdery_Mildew", "Early_Leaf_Spot", "Late_Leaf_Spot"
        ],
        "dosePerAcreValue": 65,
        "dosePerAcreUnit": "grams",
        "applicationMethod": "Mix 65g in 100-120L water/acre as preventive or first-symptom foliar spray.",
        "safetyNotes": "Do not exceed 2 consecutive sprays; PHI 21 days for wheat/rice.",
    },
    {
        "companyName": "Syngenta Pakistan",
        "productName": "Amistar Top 32.5% SC",
        "productType": "Fungicide",
        "chemicalType": "Azoxystrobin + Difenoconazole",
        "activeIngredient": "Azoxystrobin 20% + Difenoconazole 12.5% SC",
        "packagingSize": "200ml",
        "packagingForm": "liquid",
        "unit": "bottles",
        "purchasePricePerUnit": 2050,
        "salePricePerUnit": 2350,
        "quantity": 30,
        "lowStockThreshold": 6,
        "targetCrops": ["Wheat", "Rice", "Tomato", "Potato", "Onion", "Chili", "Mango", "Banana", "Maize"],
        "targetIssues": [
            "Yellow_Rust", "Brown_Rust", "Septoria", "Tan_Spot", "Leaf_Blight", "Early_Blight",
            "Purple_Blotch", "Cercospora_Leaf_Spot", "Leaf_Spot", "Sigatoka", "Yb_Sigatoka", "Cordana", "Pestalotiopsis", "Target_Spot"
        ],
        "dosePerAcreValue": 200,
        "dosePerAcreUnit": "ml",
        "applicationMethod": "Spray evenly in 100-120L clean water/acre; broad-spectrum systemic + protectant.",
        "safetyNotes": "Avoid spraying under extreme midday heat; PHI 14 days.",
    },
    {
        "companyName": "Syngenta Pakistan",
        "productName": "Tilt 25% EC",
        "productType": "Fungicide",
        "chemicalType": "Propiconazole 25% EC",
        "activeIngredient": "Propiconazole 25% EC",
        "packagingSize": "250ml",
        "packagingForm": "emulsion",
        "unit": "bottles",
        "purchasePricePerUnit": 1150,
        "salePricePerUnit": 1350,
        "quantity": 36,
        "lowStockThreshold": 8,
        "targetCrops": ["Wheat", "Rice", "Sugarcane", "Groundnut", "Banana"],
        "targetIssues": ["Yellow_Rust", "Brown_Rust", "Black_Stem_Rust", "Red_Rust", "Yellow_Rust", "Rust", "Flag_Smut", "Smut", "Leaf_Smut", "Narrow_Brown_Leaf_Spot", "Leaf_Scald"],
        "dosePerAcreValue": 200,
        "dosePerAcreUnit": "ml",
        "applicationMethod": "Spray 200ml in 100L water/acre at initial rust pustules; repeat after 14 days if needed.",
        "safetyNotes": "Use protective gloves; PHI 21 days.",
    },
    {
        "companyName": "Syngenta Pakistan",
        "productName": "Ridomil Gold 68% WP",
        "productType": "Fungicide",
        "chemicalType": "Metalaxyl-M + Mancozeb 68% WP",
        "activeIngredient": "Metalaxyl-M 4% + Mancozeb 64% WP",
        "packagingSize": "250g",
        "packagingForm": "powder",
        "unit": "packets",
        "purchasePricePerUnit": 1180,
        "salePricePerUnit": 1380,
        "quantity": 34,
        "lowStockThreshold": 8,
        "targetCrops": ["Potato", "Tomato", "Onion", "Cauliflower", "Radish", "Grape"],
        "targetIssues": ["Late_Blight", "Downy_Mildew", "Downey_Mildew", "Early_Blight", "Stemphylium_Leaf_Blight", "Botrytis_Leaf_Blight"],
        "dosePerAcreValue": 250,
        "dosePerAcreUnit": "grams",
        "applicationMethod": "Spray 250g in 100-120L water/acre at 7-10 day intervals during cool/humid weather.",
        "safetyNotes": "Do not tank-mix with alkaline solutions; PHI 7-14 days.",
    },
    {
        "companyName": "Arysta / GreenVault",
        "productName": "Topsin-M 70% WP",
        "productType": "Fungicide",
        "chemicalType": "Thiophanate Methyl 70% WP",
        "activeIngredient": "Thiophanate Methyl 70% WP",
        "packagingSize": "400g",
        "packagingForm": "powder",
        "unit": "packets",
        "purchasePricePerUnit": 980,
        "salePricePerUnit": 1180,
        "quantity": 30,
        "lowStockThreshold": 6,
        "targetCrops": ["Sugarcane", "Cotton", "Wheat", "Mango", "Apple", "Grape", "Strawberry", "Tomato"],
        "targetIssues": ["Red_Rot", "Fusarium_Wilt", "Common_Root_Rot", "Fusarium_Head_Blight", "Scab", "Die_Back", "Black_Rot", "Gray_Mold", "Leaf_Mold", "Ear_Rot", "Panama"],
        "dosePerAcreValue": 400,
        "dosePerAcreUnit": "grams",
        "applicationMethod": "Foliar spray or soil drench around root zone (400g/acre in 100-150L water).",
        "safetyNotes": "For seed/sett dipping use 2g/L water; PHI 14 days.",
    },
    {
        "companyName": "Syngenta / BlueCopper",
        "productName": "Cobox 50% WP (Copper Oxychloride)",
        "productType": "Bactericide / Fungicide",
        "chemicalType": "Copper Oxychloride 50% WP",
        "activeIngredient": "Copper Oxychloride 50% WP",
        "packagingSize": "500g",
        "packagingForm": "powder",
        "unit": "packets",
        "purchasePricePerUnit": 780,
        "salePricePerUnit": 950,
        "quantity": 42,
        "lowStockThreshold": 10,
        "targetCrops": ["Citrus", "Rice", "Cotton", "Mango", "Chili", "Tomato", "BellPepper", "Cauliflower", "Onion", "Peach", "Banana"],
        "targetIssues": [
            "Bacterial_Blight", "Bacterial_Leaf_Blight", "Bacterial_Spot", "Bacterial_Canker",
            "Bacterial_Wilt", "Canker", "Xanthomonas_Leaf_Blight", "Black_Spot", "Melanose", "Moko", "Sooty_Mould"
        ],
        "dosePerAcreValue": 500,
        "dosePerAcreUnit": "grams",
        "applicationMethod": "Spray 500g in 120L water/acre thoroughly wetting upper and lower leaf surfaces.",
        "safetyNotes": "Avoid spraying in scorching heat above 38°C to prevent copper phytotoxicity.",
    },
    {
        "companyName": "FMC Pakistan",
        "productName": "Karate 2.5% EC",
        "productType": "Insecticide",
        "chemicalType": "Lambda-Cyhalothrin 2.5% EC",
        "activeIngredient": "Lambda-Cyhalothrin 2.5% EC",
        "packagingSize": "500ml",
        "packagingForm": "emulsion",
        "unit": "bottles",
        "purchasePricePerUnit": 740,
        "salePricePerUnit": 900,
        "quantity": 35,
        "lowStockThreshold": 8,
        "targetCrops": ["Cotton", "Wheat", "Maize", "Chili", "Radish"],
        "targetIssues": ["Bollworm", "Red_Cotton_Bug", "Stem_Fly", "Flea_Beetle", "Army_Worm", "Aphid"],
        "dosePerAcreValue": 250,
        "dosePerAcreUnit": "ml",
        "applicationMethod": "Fast knock-down contact spray in 100L water/acre.",
        "safetyNotes": "Avoid repeated pyrethroid sprays if whitefly/mites are present as they can flare up.",
    },
    {
        "companyName": "Engro Fertilizers",
        "productName": "Zarkhez Foliar Zinc + Boron + NPK",
        "productType": "Micronutrient / Recovery Booster",
        "chemicalType": "Chelated Zinc + Boron + Amino Acids",
        "activeIngredient": "Chelated Zn 6% + Boron 2% + NPK 18-18-18",
        "packagingSize": "1kg",
        "packagingForm": "powder",
        "unit": "packets",
        "purchasePricePerUnit": 820,
        "salePricePerUnit": 980,
        "quantity": 45,
        "lowStockThreshold": 10,
        "targetCrops": ["Cotton", "Wheat", "Rice", "Groundnut", "Citrus", "Chili", "Sugarcane", "Tomato"],
        "targetIssues": [
            "Nutrition_Deficiency", "Herbicide_Damage", "Leaf_Reddening", "Leaf_Variegation",
            "Yellowing", "Yellow_Leaf_Disease", "Greening", "Viral_Disease", "Mosaic", "Healthy"
        ],
        "dosePerAcreValue": 500,
        "dosePerAcreUnit": "grams",
        "applicationMethod": "Foliar recovery spray (500g in 100L water/acre) during cool morning/evening hours.",
        "safetyNotes": "Helps crops recover from herbicide stress, viral shock, and micronutrient chlorosis.",
    },
]


def _classify_condition_rule(crop: str, condition: str) -> dict[str, Any]:
    cond_l = condition.lower()
    crop_l = crop.lower()

    if "healthy" in cond_l:
        return {
            "category": "Healthy Crop",
            "severity": "None",
            "problem_summary": f"Your {crop} crop appears healthy with no active foliar disease or pest damage detected.",
            "urdu_summary": f"Aap ki {crop} ki fasal bilkul sehatmand nazar aa rahi hai. Kisi zahiri beemari ya keeray ka hamla nahi mila.",
            "symptoms": "Uniform green foliage without necrotic spots, rust pustules, curling, or insect honeydew.",
            "recommended_active_ingredients": ["Chelated Zn 6% + Boron 2% + NPK 18-18-18"],
            "recommended_brands_pk": ["Zarkhez Foliar Zinc + Boron + NPK"],
            "why_recommended": "No curative pesticide is required. A balanced Zinc/Boron + NPK foliar booster maintains vigor and higher yield.",
            "dose_per_acre_value": 500,
            "dose_per_acre_unit": "grams",
            "water_liters_per_acre": 100,
            "default_pack_size": "1kg",
            "application_method": "Preventive foliar nutrition only if the crop is entering flowering/grain-filling stage.",
            "safety_precautions": "Monitor field edges weekly for early pest scouting before spraying any chemicals.",
        }

    # Mites
    if "mite" in cond_l:
        return {
            "category": "Mite Infestation (Acaricide Required)",
            "severity": "High",
            "problem_summary": f"Mite infestation on {crop} feeds on cell sap from the underside of leaves, causing bronzing, stippling, webbing, and stunted growth.",
            "urdu_summary": f"{crop} par chichri/mite (جوں/چچڑی) ka hamla hai jo pattay ke neechay se ras choosti hai jis se pattay peele ya tambay jaise ho jate hain.",
            "symptoms": "Fine yellow/bronze speckling, upward/downward leaf curling, webbing under leaves.",
            "recommended_active_ingredients": ["Abamectin 1.8% EC", "Diafenthiuron 500 SC"],
            "recommended_brands_pk": ["Vertimec 1.8% EC", "Polo 500 SC"],
            "why_recommended": "Abamectin (Vertimec) has strong translaminar action that penetrates the leaf tissue to kill mites hiding on the underside where contact sprays miss.",
            "dose_per_acre_value": 200,
            "dose_per_acre_unit": "ml",
            "water_liters_per_acre": 100,
            "default_pack_size": "250ml",
            "application_method": "Use a hollow-cone nozzle directed toward the underside of leaves at 200 ml/acre in 100L water.",
            "safety_precautions": "Avoid pyrethroids (can worsen mite outbreaks). Wear gloves/mask; PHI 7-14 days.",
        }

    # Sucking pests (Whitefly, Aphid, Jassid, Thrips, Mealybug)
    if any(k in cond_l for k in ["whitefly", "aphid", "jassid", "thrips", "mealybug"]):
        is_whitefly = "whitefly" in cond_l
        return {
            "category": "Sucking Insect Pest",
            "severity": "High",
            "problem_summary": (
                f"{condition} on {crop} pierces leaves to suck sap, weakens the plant, secretes honeydew (causing black sooty mould), "
                + ("and transmits Leaf Curl Virus." if is_whitefly else "and reduces boll/grain development.")
            ),
            "urdu_summary": (
                f"{crop} par {condition} (ras choosne wala keera) ka hamla hai. Yeh patton se ras choosta hai aur "
                + ("Leaf Curl Virus (patta maror) phailata hai." if is_whitefly else "fasal ki barhotari rokta hai.")
            ),
            "symptoms": "Yellowing or cupping leaves, sticky honeydew, tiny winged insects or nymphs on leaf undersides.",
            "recommended_active_ingredients": (
                ["Diafenthiuron 500 SC", "Flonicamid 50% WG", "Pyriproxyfen 10.8% EC", "Imidacloprid 20% SL"]
                if is_whitefly
                else ["Imidacloprid 20% SL", "Flonicamid 50% WG", "Diafenthiuron 500 SC"]
            ),
            "recommended_brands_pk": (
                ["Polo 500 SC", "Ulala 50% WG", "Priority 10.8% EC"]
                if is_whitefly
                else ["Confidor 20% SL", "Ulala 50% WG", "Polo 500 SC"]
            ),
            "why_recommended": (
                "Diafenthiuron (Polo) + Pyriproxyfen (Priority) kill both adult whiteflies and immature nymphs/eggs on the leaf underside, breaking the breeding cycle."
                if is_whitefly
                else "Imidacloprid / Flonicamid is systemic, moving through plant sap so every feeding aphid/jassid/thrips stops feeding immediately."
            ),
            "dose_per_acre_value": 200 if is_whitefly else 250,
            "dose_per_acre_unit": "ml",
            "water_liters_per_acre": 100,
            "default_pack_size": "500ml" if is_whitefly else "250ml",
            "application_method": "Spray early morning or late evening when pests are less active, ensuring lower-leaf coverage.",
            "safety_precautions": "Rotate insecticide chemical groups every spray to prevent resistance; PHI 14 days.",
        }

    # Chewing pests / Bollworms / Borers / Armyworms / Beetles / Weevil / Fly / Hispa
    if any(k in cond_l for k in ["bollworm", "worm", "borer", "weevil", "midge", "fly", "hispa", "beetle", "bug", "insect"]):
        return {
            "category": "Chewing / Boring Insect Pest",
            "severity": "High",
            "problem_summary": f"{condition} damages {crop} by chewing foliage, boring into stems/bolls/cobs, or destroying fruiting parts, directly cutting yield.",
            "urdu_summary": f"{crop} par {condition} (sundi / tana chhedak / keera) ka hamla hai jo patton, phoolon ya tandon ko kha kar paidawar kam karta hai.",
            "symptoms": "Chewed leaf margins, pinholes in stems/bolls/cobs, frass pellets, or dead-heart shoots.",
            "recommended_active_ingredients": [
                "Chlorantraniliprole 20% SC",
                "Emamectin Benzoate 1.9% EC",
                "Thiamethoxam 20% + Chlorantraniliprole 20% WG",
                "Lambda-Cyhalothrin 2.5% EC",
            ],
            "recommended_brands_pk": ["Coragen 20% SC", "Proclaim 1.9% EC", "Virtako 40% WG", "Karate 2.5% EC"],
            "why_recommended": "Chlorantraniliprole (Coragen) and Emamectin (Proclaim) give targeted larvicidal knockdown + 14-21 days residual protection without flaring whiteflies.",
            "dose_per_acre_value": 50 if "borer" not in cond_l else 40,
            "dose_per_acre_unit": "ml" if "borer" not in cond_l else "grams",
            "water_liters_per_acre": 100,
            "default_pack_size": "60ml" if "borer" not in cond_l else "40g",
            "application_method": "Apply at early larval stage in 100L water/acre targeting whorl, stems, or fruiting bolls.",
            "safety_precautions": "Wear protective mask/gloves during mixing; observe 7-14 days pre-harvest interval.",
        }

    # Viral / Vector-borne diseases (CLCuV, TYLCV, Chili Leaf Curl, Mosaic, Tungro, Citrus Greening)
    if any(k in cond_l for k in ["virus", "viral", "mosaic", "curl", "tungro", "greening"]):
        return {
            "category": "Viral / Vector-Transmitted Disease",
            "severity": "High",
            "problem_summary": (
                f"{condition} in {crop} is spread by sap-sucking insect vectors (whitefly, aphids, or psyllids). "
                "Viruses have no direct chemical cure once inside the plant, so immediate vector control + plant immunity nutrition is essential to stop field spread."
            ),
            "urdu_summary": (
                f"{crop} mein {condition} (patta maror / virus) ki alamat hain. Virus ka seedha ilaj nahi hota, lekin ise phailane wali safed makhi/tela ko foran spray se rokna aur zinc/micronutrients dena zaroori hai."
            ),
            "symptoms": "Upward/downward leaf curling, vein thickening/clearing, mosaic mottling, stunted plant tops.",
            "recommended_active_ingredients": [
                "Diafenthiuron 500 SC",
                "Flonicamid 50% WG",
                "Imidacloprid 20% SL",
                "Chelated Zn 6% + Boron 2% + NPK 18-18-18",
            ],
            "recommended_brands_pk": ["Polo 500 SC", "Ulala 50% WG", "Confidor 20% SL", "Zarkhez Foliar Zinc + Boron + NPK"],
            "why_recommended": "Controlling the whitefly/aphid vector immediately stops the virus from spreading to healthy plants, while chelated Zinc + Boron helps unaffected shoots recover vigor.",
            "dose_per_acre_value": 200,
            "dose_per_acre_unit": "ml",
            "water_liters_per_acre": 100,
            "default_pack_size": "500ml",
            "application_method": "Rogue out heavily infected plants first, then spray vector insecticide + foliar Zinc/NPK separately.",
            "safety_precautions": "Disinfect tools between plants and control field weeds that harbor whiteflies.",
        }

    # Bacterial diseases (Canker, Bacterial Spot, Bacterial Blight, Bacterial Wilt, Moko)
    if any(k in cond_l for k in ["bacterial", "canker", "moko", "xanthomonas"]):
        return {
            "category": "Bacterial Disease",
            "severity": "High",
            "problem_summary": f"{condition} in {crop} is a bacterial infection spreading rapidly through rain splash, irrigation water, and pruning wounds.",
            "urdu_summary": f"{crop} par {condition} (jaraasimi beemari) ka hamla hai jo barish ya pani ke zariye tezi se phailti hai. Is ke liye Copper-based bactericide best rehta hai.",
            "symptoms": "Water-soaked lesions with yellow halos, corky raised canker spots, or sudden bacterial leaf blight/ooze.",
            "recommended_active_ingredients": ["Copper Oxychloride 50% WP"],
            "recommended_brands_pk": ["Cobox 50% WP (Copper Oxychloride)"],
            "why_recommended": "Copper Oxychloride releases copper ions that disrupt bacterial cell proteins and prevent lesions from spreading to new leaves and fruit.",
            "dose_per_acre_value": 500,
            "dose_per_acre_unit": "grams",
            "water_liters_per_acre": 120,
            "default_pack_size": "500g",
            "application_method": "Spray 500g in 120L water/acre before or right after rain/irrigation; avoid field work when leaves are wet.",
            "safety_precautions": "Do not spray in extreme midday heat (>38°C); do not mix with strongly acidic products.",
        }

    # Rusts, Blast, Smuts (Cereal/Sugarcane/Groundnut fungal priority)
    if any(k in cond_l for k in ["rust", "blast", "smut", "scald"]):
        return {
            "category": "Fungal Disease (Rust / Blast / Smut)",
            "severity": "High",
            "problem_summary": f"{condition} on {crop} destroys photosynthetic leaf area and starves grain/cane filling, causing severe yield loss if not sprayed promptly.",
            "urdu_summary": f"{crop} par {condition} (zung / jhulsa / kangiari) ka hamla hai. Waqt par systemic fungicide spray na karne se dana kamzor reh jata hai.",
            "symptoms": "Yellow/orange/brown powdery rust pustules in stripes or scattered spots, spindle blast lesions, or blackened smutted ears.",
            "recommended_active_ingredients": [
                "Tebuconazole 50% + Trifloxystrobin 25% WG",
                "Propiconazole 25% EC",
                "Azoxystrobin 20% + Difenoconazole 12.5% SC",
            ],
            "recommended_brands_pk": ["Nativo 75% WG", "Tilt 25% EC", "Amistar Top 32.5% SC"],
            "why_recommended": "Dual-mode systemic fungicides (Tebuconazole + Trifloxystrobin or Propiconazole) stop spore germination AND eradicate active mycelium inside the leaf.",
            "dose_per_acre_value": 65 if "blast" in cond_l or "wheat" in crop_l else 200,
            "dose_per_acre_unit": "grams" if "blast" in cond_l or "wheat" in crop_l else "ml",
            "water_liters_per_acre": 100,
            "default_pack_size": "100g" if "blast" in cond_l or "wheat" in crop_l else "250ml",
            "application_method": "Spray evenly across the upper canopy in 100L water/acre using a fine flat-fan nozzle.",
            "safety_precautions": "Respect 21-day pre-harvest interval; rotate triazole/strobilurin groups if a second spray is needed.",
        }

    # Downy Mildew & Late Blight (Oomycetes)
    if any(k in cond_l for k in ["downy", "downey", "late blight", "late_blight"]):
        return {
            "category": "Oomycete Fungal Disease (Downy Mildew / Late Blight)",
            "severity": "Critical",
            "problem_summary": f"{condition} on {crop} spreads explosively in cool, humid, or foggy weather and can destroy the crop within days without systemic anti-oomycete treatment.",
            "urdu_summary": f"{crop} par {condition} (pichheta jhulsa / downy mildew) ka khatarnak hamla hai jo nami aur thandak mein bohat tezi se phailta hai.",
            "symptoms": "Water-soaked dark patches on leaves/stems with whitish fungal growth underneath in morning dew.",
            "recommended_active_ingredients": ["Metalaxyl-M 4% + Mancozeb 64% WP", "Azoxystrobin 20% + Difenoconazole 12.5% SC"],
            "recommended_brands_pk": ["Ridomil Gold 68% WP", "Amistar Top 32.5% SC"],
            "why_recommended": "Metalaxyl-M provides systemic curative action inside plant tissue while Mancozeb creates a protective barrier against new zoospores.",
            "dose_per_acre_value": 250,
            "dose_per_acre_unit": "grams",
            "water_liters_per_acre": 120,
            "default_pack_size": "250g",
            "application_method": "Spray 250g/acre in 120L water thoroughly; repeat after 7-10 days if fog/rain persists.",
            "safety_precautions": "Avoid excessive nitrogen fertilizer and overhead evening irrigation; PHI 7-14 days.",
        }

    # Wilt, Root Rot, Damping-Off, Drying / Sukhna, Red Rot, Die Back, Ear Rot, Black Rot, Panama, Scab, Gray Mold
    if any(k in cond_l for k in [
        "wilt", "rot", "damping", "sukhi", "sookh", "sukha", "dry", "murjha", "ukhera",
        "galan", "die back", "die_back", "panama", "scab", "mold", "mould",
    ]):
        is_leafy_veg = any(v in crop_l for v in ["spinach", "palak", "mustard", "saag", "coriander", "dhania", "mint", "podina", "lettuce"])
        return {
            "category": "Fungal Wilt / Root Rot / Damping-Off",
            "severity": "High",
            "problem_summary": (
                f"{condition} in {crop} is commonly caused by soil-borne root/collar fungi (Pythium, Rhizoctonia, or Fusarium root rot / wilt), "
                "often triggered by over-irrigation, poor drainage, or high soil salinity, blocking water uptake so plants dry and wilt daily."
            ),
            "urdu_summary": (
                f"{crop} mein {condition} (jar galan / ukhera / damping-off ya pani ke rukao ki wajah se fasal ka sookhna) ka masla hai. "
                "Jaron mein phaphundi lagne se pauda zameen se pani aur khurak nahi le pata aur rozana sookhta jata hai."
            ),
            "symptoms": "Brown/black sunken roots or collar base when pulled up, progressive yellowing and drying of plants in patches, wilting despite moist soil.",
            "recommended_active_ingredients": [
                "Metalaxyl-M 4% + Mancozeb 64% WP",
                "Thiophanate Methyl 70% WP",
                "Fosetyl-Aluminium 80% WP",
                "Azoxystrobin 20% + Difenoconazole 12.5% SC",
            ],
            "recommended_brands_pk": [
                "Ridomil Gold 68% WP",
                "Topsin-M 70% WP",
                "Aliette 80% WP",
                "Amistar Top 32.5% SC",
            ],
            "why_recommended": (
                "Metalaxyl-M + Mancozeb (Ridomil Gold) and Fosetyl-Al (Aliette) control Pythium/oomycete damping-off & wet root rot, while Thiophanate Methyl (Topsin-M) arrests Fusarium wilt and Rhizoctonia collar rot at the root zone."
            ),
            "dose_per_acre_value": 250 if is_leafy_veg else 400,
            "dose_per_acre_unit": "grams",
            "water_liters_per_acre": 120,
            "default_pack_size": "250g" if is_leafy_veg else "400g",
            "application_method": (
                "Apply as a coarse collar/root-zone spray or light irrigation drench (120-150L water/acre). "
                "Stop heavy flood irrigation, improve field drainage, pause raw Urea temporarily, and remove severely rotted plants."
            ),
            "safety_precautions": (
                "Leafy-vegetable alert: Strictly wait at least 10-14 days (Pre-Harvest Interval) before cutting/harvesting leaves for kitchen/market consumption, and wash produce thoroughly."
                if is_leafy_veg
                else "Avoid waterlogging for 4-5 days after drench/spray; observe 14-day pre-harvest interval (PHI)."
            ),
        }

    # Herbicide damage / Nutritional deficiency / Leaf reddening / Yellowing / Variegation
    if any(k in cond_l for k in ["deficiency", "herbicide", "reddening", "variegation", "yellowing", "yellow leaf"]):
        return {
            "category": "Nutritional / Physiological Stress",
            "severity": "Medium",
            "problem_summary": f"{condition} in {crop} indicates micronutrient imbalance (Zinc/Magnesium/Nitrogen/Boron) or chemical/herbicide phytotoxicity rather than an infectious fungus.",
            "urdu_summary": f"{crop} mein {condition} (khuraki kami ya spray stress) ki alamat hain. Is mein fungicide ke bajaye Chelated Zinc, Boron aur NPK foliar spray behtareen ilaj hai.",
            "symptoms": "Interveinal chlorosis, leaf margin reddening/bronzing, or distorted shoots after herbicide drift.",
            "recommended_active_ingredients": ["Chelated Zn 6% + Boron 2% + NPK 18-18-18"],
            "recommended_brands_pk": ["Zarkhez Foliar Zinc + Boron + NPK"],
            "why_recommended": "Chelated Zinc, Boron, and Amino Acid/NPK foliar nutrition restores chlorophyll synthesis and helps stressed plants bounce back within 5-7 days.",
            "dose_per_acre_value": 500,
            "dose_per_acre_unit": "grams",
            "water_liters_per_acre": 100,
            "default_pack_size": "1kg",
            "application_method": "Foliar spray 500g in 100L water/acre during cool hours; ensure light irrigation if soil is dry.",
            "safety_precautions": "Never tank-mix with strong herbicides; flush sprayer tank cleanly before spraying.",
        }

    # General Fungal Leaf Spots / Blights / Powdery Mildew / Anthracnose / Sigatoka / Melanose
    return {
        "category": "Fungal Leaf Spot / Blight / Mildew",
        "severity": "Medium-High",
        "problem_summary": f"{condition} on {crop} causes necrotic leaf spots, blighting, or powdery fungal patches that reduce photosynthesis and crop quality.",
        "urdu_summary": f"{crop} par {condition} (patton ke dhabbe / jhulsa / powdery mildew) ki phaphundi beemari hai jo paidawar mutasir karti hai.",
        "symptoms": "Circular/irregular brown or black spots, concentric rings, powdery white patches, or premature leaf drop.",
        "recommended_active_ingredients": [
            "Azoxystrobin 20% + Difenoconazole 12.5% SC",
            "Tebuconazole 50% + Trifloxystrobin 25% WG",
            "Thiophanate Methyl 70% WP",
        ],
        "recommended_brands_pk": ["Amistar Top 32.5% SC", "Nativo 75% WG", "Topsin-M 70% WP"],
        "why_recommended": "Azoxystrobin + Difenoconazole (Amistar Top) combines protective strobilurin action on the leaf surface with curative systemic triazole activity inside the leaf.",
        "dose_per_acre_value": 200,
        "dose_per_acre_unit": "ml",
        "water_liters_per_acre": 100,
        "default_pack_size": "200ml",
        "application_method": "Spray 200ml in 100-120L water/acre at first symptoms; repeat after 10-14 days if humidity stays high.",
        "safety_precautions": "Remove badly infected lower leaves where practical; observe 14-day pre-harvest interval.",
    }


def build_knowledge_base() -> dict[str, dict[str, Any]]:
    if not LABELS_PATH.exists():
        return {}
    with open(LABELS_PATH, "r", encoding="utf-8") as f:
        labels = json.load(f)

    kb: dict[str, dict[str, Any]] = {}
    for cid_str, raw_label in labels.items():
        parsed = parse_class_label(raw_label)
        rule = _classify_condition_rule(parsed["crop"], parsed["condition"])
        kb[raw_label] = {
            "class_id": int(cid_str),
            **parsed,
            **rule,
        }
    return kb


AGRONOMY_KB: dict[str, dict[str, Any]] = build_knowledge_base()


def get_kb_entry(raw_label_or_crop: str, disease: str | None = None) -> dict[str, Any]:
    if raw_label_or_crop in AGRONOMY_KB:
        return AGRONOMY_KB[raw_label_or_crop]

    # Fuzzy match by crop + disease
    query_crop = (raw_label_or_crop or "").strip().lower()
    query_dis = (disease or "").strip().lower()

    best_entry = None
    best_score = -1
    for entry in AGRONOMY_KB.values():
        ecrop = entry["crop"].lower()
        edis = entry["condition"].lower()
        raw_l = entry["raw_label"].lower()
        score = 0
        if query_crop and (query_crop in ecrop or ecrop in query_crop):
            score += 3
        if query_dis and (query_dis in edis or edis in query_dis or query_dis in raw_l):
            score += 5
        if score > best_score and score >= 5:
            best_score = score
            best_entry = entry

    if best_entry:
        return best_entry

    # Synthesize on the fly if user queries a custom crop+disease pair not literally in labels.json
    crop_title = (raw_label_or_crop or "Crop").strip().title()
    dis_title = (disease or "General Disease").strip().title()
    return {
        "class_id": None,
        "raw_label": f"{crop_title}___{dis_title}",
        "crop": crop_title,
        "condition": dis_title,
        "is_healthy": "healthy" in dis_title.lower(),
        "display_name": f"{crop_title} — {dis_title}",
        **_classify_condition_rule(crop_title, dis_title),
    }


def _tokens(text: str) -> set[str]:
    return {t for t in re.split(r"[^a-z0-9]+", (text or "").lower()) if len(t) >= 3}


def match_inventory_for_kb(
    kb_entry: dict[str, Any],
    inventory_items: list[dict[str, Any]],
    area_value: float = 1.0,
    area_unit: str = "killa",
) -> dict[str, Any]:
    """Matches live branch Inventory items against an agronomic diagnosis and computes exact killa/acre dosages."""
    crop = kb_entry["crop"]
    condition = kb_entry["condition"]
    raw_label = kb_entry["raw_label"]
    rec_actives = kb_entry.get("recommended_active_ingredients", [])
    rec_brands = kb_entry.get("recommended_brands_pk", [])

    crop_l = crop.lower()
    cond_tokens = _tokens(condition)
    raw_l = raw_label.lower()
    active_tokens = set()
    for a in rec_actives:
        active_tokens |= _tokens(a)
    brand_tokens = set()
    for b in rec_brands:
        brand_tokens |= _tokens(b)

    in_stock_matches: list[dict[str, Any]] = []
    out_of_stock_matches: list[dict[str, Any]] = []

    for item in inventory_items or []:
        if item.get("isActive") is False:
            continue
        if item.get("isExpired") is True:
            continue

        pname = str(item.get("productName") or "")
        chem = str(item.get("activeIngredient") or item.get("chemicalType") or "")
        ptype = str(item.get("productType") or "")
        notes = str(item.get("notes") or "")
        t_crops = [str(c).lower() for c in (item.get("targetCrops") or [])]
        t_issues = [str(i).lower() for i in (item.get("targetIssues") or [])]

        score = 0
        reasons: list[str] = []

        # 1. Explicit targetIssues tag match
        issue_blob = " ".join(t_issues)
        if raw_l in t_issues or any(tok in issue_blob for tok in cond_tokens):
            score += 45
            reasons.append(f"Labeled for {condition}")

        # 2. Target crop match
        if any(crop_l in c or c in crop_l for c in t_crops):
            score += 20
            reasons.append(f"Approved for {crop}")

        # 3. Active ingredient / chemicalType match
        chem_tokens = _tokens(chem)
        shared_chem = {t for t in chem_tokens if t in active_tokens and t not in {"500", "250", "100", "200"}}
        if shared_chem:
            score += 40
            reasons.append(f"Contains recommended active ingredient ({chem})")

        # 4. Brand / product name match
        name_tokens = _tokens(pname)
        if name_tokens & brand_tokens:
            score += 35
            reasons.append("Exact recommended brand")

        # 5. Notes / productType fallback
        if any(tok in notes.lower() or tok in ptype.lower() for tok in cond_tokens):
            score += 15
            reasons.append("Matched product category/notes")

        if score < 25:
            continue

        qty = float(item.get("quantity") or 0)
        sale_price = float(item.get("salePricePerUnit") or item.get("salePrice") or 0)
        pack_size = str(item.get("packagingSize") or "")
        inv_unit = str(item.get("unit") or "bottles")

        # Use product's own stored dose if configured, otherwise fallback to Agronomy KB standard dose
        dose_val = float(item.get("dosePerAcreValue") or 0) or float(kb_entry.get("dose_per_acre_value") or 200)
        dose_unit = str(item.get("dosePerAcreUnit") or "") or str(kb_entry.get("dose_per_acre_unit") or "ml")

        dosage_calc = calculate_dosage(
            product_name=pname,
            dose_per_acre_value=dose_val,
            dose_per_acre_unit=dose_unit,
            packaging_size=pack_size or kb_entry.get("default_pack_size", "500ml"),
            sale_price_per_unit=sale_price,
            available_quantity=qty,
            inventory_unit=inv_unit,
            area_value=area_value,
            area_unit=area_unit,
            water_liters_per_acre=float(kb_entry.get("water_liters_per_acre") or 100.0),
        )

        enriched = {
            "inventory_id": str(item.get("_id") or item.get("id") or ""),
            "product_name": pname,
            "company_name": item.get("companyName") or "",
            "active_ingredient": chem or "Not specified",
            "product_type": ptype or "Agri Input",
            "packaging_size": pack_size or "Standard",
            "unit": inv_unit,
            "quantity_in_stock": qty,
            "sale_price_per_unit": sale_price,
            "expiry_date": item.get("expiryDate"),
            "match_score": score,
            "recommendation_reasons": reasons,
            "why_best": item.get("applicationMethod") or kb_entry.get("why_recommended"),
            "safety_notes": item.get("safetyNotes") or kb_entry.get("safety_precautions"),
            "dosage": dosage_calc,
        }

        if qty > 0:
            in_stock_matches.append(enriched)
        else:
            out_of_stock_matches.append(enriched)

    in_stock_matches.sort(
        key=lambda x: (
            not bool(x["dosage"]["in_stock_sufficient"]),
            -x["match_score"],
            -x["quantity_in_stock"],
        )
    )
    out_of_stock_matches.sort(key=lambda x: -x["match_score"])

    ref_chem_name = (rec_actives[0] if rec_actives else "Standard Recommended Active Ingredient")
    ref_dosage = calculate_dosage(
        product_name=ref_chem_name,
        dose_per_acre_value=float(kb_entry.get("dose_per_acre_value") or 200),
        dose_per_acre_unit=str(kb_entry.get("dose_per_acre_unit") or "ml"),
        packaging_size=str(kb_entry.get("default_pack_size") or "250ml"),
        sale_price_per_unit=0.0,
        available_quantity=None,
        inventory_unit="packs",
        area_value=area_value,
        area_unit=area_unit,
        water_liters_per_acre=float(kb_entry.get("water_liters_per_acre") or 100.0),
    )

    general_prescription = {
        "crop": crop,
        "condition": condition,
        "category": kb_entry.get("category"),
        "recommended_active_ingredients": rec_actives,
        "market_reference_brands_pk": rec_brands,
        "why_recommended": kb_entry.get("why_recommended"),
        "reference_dosage_for_land": {
            "primary_chemical": ref_chem_name,
            "dose_per_acre": f"{kb_entry.get('dose_per_acre_value')} {kb_entry.get('dose_per_acre_unit')}/acre",
            "input_area_value": ref_dosage["input_area_value"],
            "input_area_unit": ref_dosage["input_area_unit"],
            "area_in_acres": ref_dosage["area_in_acres"],
            "total_chemical_needed": ref_dosage["total_dose_display"],
            "water_liters_required": ref_dosage["water_liters_required"],
            "spray_tanks_20l": ref_dosage["spray_tanks_20l"],
            "reference_pack_size": kb_entry.get("default_pack_size"),
            "reference_packs_needed": ref_dosage["packs_required"],
        },
        "application_and_cultural_care": kb_entry.get("application_method"),
        "safety_and_phi": kb_entry.get("safety_precautions"),
    }

    return {
        "best_in_stock": in_stock_matches[0] if in_stock_matches else None,
        "in_stock_alternatives": in_stock_matches[:6],
        "out_of_stock_matches": out_of_stock_matches[:3],
        "has_live_stock_match": len(in_stock_matches) > 0,
        "general_prescription": general_prescription,
    }
