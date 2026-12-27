"""What to use for which crop problem, and which product on the shelf fits.

Every medicine and dose here must be checked once by an agriculture officer before customers rely on it.
"""
from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Any

from dosage import calculate

# Known brands with their label doses. They are not shop stock. A dose is used when a shop item with exactly the
# same active ingredient and strength has no dose saved.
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

# ── Problem groups ──────────────────────────────────────────────────────────
# actives: best first. phi: days to wait before harvest (the longer of this and the label is shown).
GROUPS: dict[str, dict[str, Any]] = {
    "mite": {
        "actives": ["Abamectin", "Diafenthiuron"], "phi": 14, "water": 100,
        "what": {
            "en": "Very small insects (mites) suck the sap from under the leaves. Leaves turn yellow or bronze.",
            "roman": "Bohat chhoti jooen (mites) pattay ke neeche se ras choosti hain. Pattay peele ya tambay jaise ho jate hain.",
            "ur": "بہت چھوٹی جوئیں پتے کے نیچے سے رس چوستی ہیں۔ پتے پیلے یا تانبے جیسے ہو جاتے ہیں۔"},
        "how": {
            "en": "Spray the underside of the leaves in the morning or evening.",
            "roman": "Subah ya shaam ko pattay ke neeche wali taraf spray karein.",
            "ur": "صبح یا شام کو پتوں کے نیچے والی طرف سپرے کریں۔"}},
    "sucking": {
        "actives": ["Diafenthiuron", "Flonicamid", "Pyriproxyfen", "Imidacloprid"], "phi": 14, "water": 100,
        "what": {
            "en": "A small insect sucks the sap. Leaves turn yellow, curl or become sticky.",
            "roman": "Chhota keera ras choos raha hai. Pattay peele, murray hue ya chipchipay ho jate hain.",
            "ur": "چھوٹا کیڑا رس چوس رہا ہے۔ پتے پیلے، مڑے ہوئے یا چپچپے ہو جاتے ہیں۔"},
        "how": {
            "en": "Spray early morning or evening and cover the underside of the leaves. Do not use the same medicine every time.",
            "roman": "Subah sawere ya shaam ko spray karein, pattay ka neecha hissa zaroor geela karein. Har dafa aik hi dawai na dalein.",
            "ur": "صبح سویرے یا شام کو سپرے کریں، پتے کا نچلا حصہ ضرور گیلا کریں۔ ہر دفعہ ایک ہی دوا نہ ڈالیں۔"}},
    # Works in the soil, not as a leaf spray. No dose is kept here: it must come from the product's own label.
    "termite": {
        "actives": ["Chlorpyrifos", "Fipronil"], "phi": 0, "water": 0,
        "what": {
            "en": "Termites live in the soil and eat the root and stem, so the plant dries up.",
            "roman": "Deemak (seunk) zameen mein rehti hai aur jar aur tana khati hai, is liye pauda sookh jata hai.",
            "ur": "دیمک (سیونک) زمین میں رہتی ہے اور جڑ اور تنا کھاتی ہے، اس لیے پودا سوکھ جاتا ہے۔"},
        "how": {
            "en": "Pull out a dry plant and look for termites on the root first. This medicine goes in the soil with irrigation water, not on the leaves. Do not leave the field dry.",
            "roman": "Pehle sookha pauda ukhaar kar jar par deemak dekh lein. Yeh dawai pani ke saath zameen mein jati hai, patton par spray nahi hoti. Khet ko khushk na chhorein.",
            "ur": "پہلے سوکھا پودا اکھاڑ کر جڑ پر دیمک دیکھ لیں۔ یہ دوا پانی کے ساتھ زمین میں جاتی ہے، پتوں پر سپرے نہیں ہوتی۔ کھیت کو خشک نہ چھوڑیں۔"}},
    "borer": {
        "actives": ["Chlorantraniliprole", "Cartap", "Fipronil"], "phi": 14, "water": 100,
        "what": {
            "en": "A worm eats the stem from inside.",
            "roman": "Sundi tanay ko andar se khati hai.",
            "ur": "سنڈی تنے کو اندر سے کھاتی ہے۔"},
        "how": {
            "en": "The worm hides inside the stem, so do not wait. Granules go in the soil or standing water, liquid is sprayed in the evening. Follow the label.",
            "roman": "Sundi tanay ke andar chhupi hoti hai, is liye der na karein. Danedar dawai zameen ya kharay pani mein dalti hai, liquid ka spray shaam ko karein. Label ke mutabiq chalein.",
            "ur": "سنڈی تنے کے اندر چھپی ہوتی ہے، اس لیے دیر نہ کریں۔ دانے دار دوا زمین یا کھڑے پانی میں ڈلتی ہے، لیکوڈ کا سپرے شام کو کریں۔ لیبل کے مطابق چلیں۔"}},
    "chewing": {
        "actives": ["Chlorantraniliprole", "Emamectin", "Lambda-Cyhalothrin"], "phi": 14, "water": 100,
        "what": {
            "en": "A worm or insect is eating the leaves, stem or fruit.",
            "roman": "Sundi ya keera pattay, tana ya phal kha raha hai.",
            "ur": "سنڈی یا کیڑا پتے، تنا یا پھل کھا رہا ہے۔"},
        "how": {
            "en": "Spray while the worms are still small, in the evening.",
            "roman": "Jab sundi chhoti ho tab shaam ko spray karein.",
            "ur": "جب سنڈی چھوٹی ہو تب شام کو سپرے کریں۔"}},
    "virus": {
        "actives": ["Diafenthiuron", "Flonicamid", "Imidacloprid"], "phi": 14, "water": 100,
        "what": {
            "en": "This is a virus. No medicine cures it. The spray only stops the insect that spreads it.",
            "roman": "Yeh virus hai, is ka seedha ilaj nahi hota. Spray sirf us keeray ko rokta hai jo virus phailata hai.",
            "ur": "یہ وائرس ہے، اس کا سیدھا علاج نہیں ہوتا۔ سپرے صرف اس کیڑے کو روکتا ہے جو وائرس پھیلاتا ہے۔"},
        "how": {
            "en": "Pull out badly affected plants first, then spray the rest of the field.",
            "roman": "Pehle zyada kharab pauday nikaal dein, phir baqi khet mein spray karein.",
            "ur": "پہلے زیادہ خراب پودے نکال دیں، پھر باقی کھیت میں سپرے کریں۔"}},
    "bacterial": {
        "actives": ["Copper"], "phi": 14, "water": 120,
        "what": {
            "en": "A bacterial disease. It spreads quickly with rain and water.",
            "roman": "Yeh jarasimi beemari hai. Barish aur pani se tezi se phailti hai.",
            "ur": "یہ جراثیمی بیماری ہے۔ بارش اور پانی سے تیزی سے پھیلتی ہے۔"},
        "how": {
            "en": "Wet both sides of the leaves. Do not spray in strong heat, and do not work in a wet field.",
            "roman": "Pattay ki dono taraf spray karein. Tez garmi mein spray na karein aur geelay khet mein kaam na karein.",
            "ur": "پتے کی دونوں طرف سپرے کریں۔ تیز گرمی میں سپرے نہ کریں اور گیلے کھیت میں کام نہ کریں۔"}},
    "rust": {
        "actives": ["Tebuconazole", "Propiconazole", "Azoxystrobin"], "phi": 21, "water": 100,
        "what": {
            "en": "A fungal disease on the leaves. If not sprayed in time, the grain stays weak.",
            "roman": "Yeh phaphoondi ki beemari hai. Waqt par spray na ho to dana kamzor reh jata hai.",
            "ur": "یہ پھپھوندی کی بیماری ہے۔ وقت پر سپرے نہ ہو تو دانہ کمزور رہ جاتا ہے۔"},
        "how": {
            "en": "Spray as soon as the first signs appear and cover the whole plant.",
            "roman": "Pehli nishani nazar aate hi spray karein aur poora pauda geela karein.",
            "ur": "پہلی نشانی نظر آتے ہی سپرے کریں اور پورا پودا گیلا کریں۔"}},
    "late_blight": {
        "actives": ["Metalaxyl", "Azoxystrobin"], "phi": 14, "water": 120,
        "what": {
            "en": "A dangerous fungal disease. In cool, wet weather it spreads very fast.",
            "roman": "Yeh khatarnak phaphoondi hai. Thanday aur nami walay mausam mein bohat tezi se phailti hai.",
            "ur": "یہ خطرناک پھپھوندی ہے۔ ٹھنڈے اور نمی والے موسم میں بہت تیزی سے پھیلتی ہے۔"},
        "how": {
            "en": "Spray today, do not wait. Do not water the field in the evening.",
            "roman": "Aaj hi spray karein, intezar na karein. Shaam ko pani na lagayein.",
            "ur": "آج ہی سپرے کریں، انتظار نہ کریں۔ شام کو پانی نہ لگائیں۔"}},
    "root": {
        "actives": ["Thiophanate", "Metalaxyl", "Fosetyl"], "phi": 14, "water": 120,
        "what": {
            "en": "The root or stem is rotting, so the plant cannot take water and dries up.",
            "roman": "Jar ya tana gal raha hai, is liye pauda pani nahi le pata aur sookh jata hai.",
            "ur": "جڑ یا تنا گل رہا ہے، اس لیے پودا پانی نہیں لے پاتا اور سوکھ جاتا ہے۔"},
        "how": {
            "en": "Pull out one plant and check the root first. Stop extra water, then put the medicine near the root.",
            "roman": "Pehle aik pauda ukhaar kar jar dekhein. Zyada pani band karein, phir dawai jar ke qareeb dalein.",
            "ur": "پہلے ایک پودا اکھاڑ کر جڑ دیکھیں۔ زیادہ پانی بند کریں، پھر دوا جڑ کے قریب ڈالیں۔"}},
    "nutrition": {
        "actives": ["Zinc", "Boron"], "phi": 0, "water": 100,
        "what": {
            "en": "This looks like a lack of plant food, or stress from another spray. It is not always a disease.",
            "roman": "Yeh khurak ki kami ya kisi aur spray ka asar lagta hai. Yeh hamesha beemari nahi hoti.",
            "ur": "یہ خوراک کی کمی یا کسی اور سپرے کا اثر لگتا ہے۔ یہ ہمیشہ بیماری نہیں ہوتی۔"},
        "how": {
            "en": "First check under the leaves for insects. If there are none, spray the plant food in cool hours.",
            "roman": "Pehle pattay ke neeche keera dekh lein. Agar keera na ho to thanday waqt khurak wala spray karein.",
            "ur": "پہلے پتے کے نیچے کیڑا دیکھ لیں۔ اگر کیڑا نہ ہو تو ٹھنڈے وقت خوراک والا سپرے کریں۔"}},
    "leaf_fungus": {
        "actives": ["Azoxystrobin", "Tebuconazole", "Thiophanate"], "phi": 14, "water": 100,
        "what": {
            "en": "A fungal disease that makes spots or patches on the leaves.",
            "roman": "Yeh phaphoondi hai jo pattay par dhabbay banati hai.",
            "ur": "یہ پھپھوندی ہے جو پتے پر دھبے بناتی ہے۔"},
        "how": {
            "en": "Remove badly affected leaves, then spray. Check again after 10 days.",
            "roman": "Zyada kharab pattay hata dein, phir spray karein. 10 din baad dobara dekhein.",
            "ur": "زیادہ خراب پتے ہٹا دیں، پھر سپرے کریں۔ 10 دن بعد دوبارہ دیکھیں۔"}},
}

# First match wins. A problem that matches nothing is "unknown" and gets no medicine.
_RULES: list[tuple[str, tuple[str, ...]]] = [
    ("healthy", ("healthy",)),
    ("termite", ("termite",)),  # before "mite"
    ("mite", ("mite",)),
    ("sucking", ("whitefly", "white fly", "aphid", "jassid", "thrips", "mealybug", "mealy bug", "hopper")),
    ("borer", ("borer",)),
    ("chewing", ("worm", "weevil", "midge", "fly", "hispa", "beetle", "bug", "insect", "caterpillar", "sundi", "folder", "roller")),
    ("virus", ("virus", "viral", "mosaic", "curl", "tungro", "greening")),
    ("bacterial", ("bacterial", "canker", "moko", "xanthomonas")),
    ("rust", ("rust", "blast", "smut", "scald")),
    ("late_blight", ("downy", "downey", "late blight")),
    ("nutrition", ("deficiency", "herbicide", "reddening", "variegation", "yellowing", "yellow leaf")),
    ("leaf_fungus", ("spot", "blight", "mildew", "anthracnose", "sigatoka", "melanose", "scab", "mold", "mould", "septoria", "scorch", "blotch",
                     "esca", "cordana", "pestalotiopsis", "black rot")),
    ("root", ("wilt", "rot", "damping", "die back", "panama")),
]


def problem_group(problem: str) -> str:
    text = (problem or "").replace("_", " ").lower()
    for group, words in _RULES:
        if any(w in text for w in words):
            return group
    return "unknown"


# ── Chemicals ───────────────────────────────────────────────────────────────
_NOT_CHEMICALS = {
    "methyl", "benzoate", "chelated", "granules", "liquid", "powder", "active", "ingredient", "technical", "hydrochloride", "sodium",
    "acid", "amino", "acids", "foliar", "water", "soluble", "emulsion", "concentrate", "suspension", "aluminium", "oxychloride",
    "hydroxide", "sulphate", "sulfate",
}


def chemicals(text: str) -> set[str]:
    """{'tebuconazole', 'trifloxystrobin'}: chemical names only, without strengths and formulation words."""
    words = set(re.findall(r"[a-z]{4,}", (text or "").lower())) - _NOT_CHEMICALS
    if re.search(r"\bzn\b", (text or "").lower()):
        words.add("zinc")
    return words


def _strengths(text: str) -> tuple[str, ...]:
    return tuple(sorted(re.findall(r"\d+(?:\.\d+)?", text or "")))


def _label_dose(active: str) -> tuple[float, str] | None:
    """Dose from the sample catalog, only for exactly the same chemical and strength."""
    names, strength = chemicals(active), _strengths(active)
    if not names or not strength:
        return None
    for p in DEFAULT_AGRONOMY_CATALOG:
        if chemicals(p["activeIngredient"]) == names and _strengths(p["activeIngredient"]) == strength:
            return float(p["dosePerAcreValue"]), str(p["dosePerAcreUnit"])
    return None


def _as_date(value: Any) -> datetime | None:
    if not value:
        return None
    try:
        d = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def stock_flags(item: dict[str, Any]) -> dict[str, Any]:
    """Worked out here from the date itself, never trusted from the caller."""
    now, expiry = datetime.now(timezone.utc), _as_date(item.get("expiryDate"))
    expired = bool(expiry and expiry < now)
    return {
        "expired": expired,
        "expiring": bool(expiry and not expired and expiry < now + timedelta(days=30)),
        # No stock and no price: only written down from the register, never stocked
        "low": float(item.get("quantity") or 0) <= float(item.get("lowStockThreshold") or 0) and bool(item.get("quantity") or item.get("salePricePerUnit")),
        "expiry": expiry.date().isoformat() if expiry else None,
    }


def _same(a: str, b: str) -> bool:
    norm = lambda s: re.sub(r"[^a-z]+", "", s.lower())
    return norm(a) == norm(b)


def find_medicines(crop: str, problem: str, inventory: list[dict[str, Any]], area_value: float, area_unit: str) -> list[dict[str, Any]]:
    """Products on the shelf that really fit, best first.

    A product fits when its active ingredient is one we recommend for this problem, or when the shop saved
    exactly this problem on the product. Sharing a common word like "leaf" is not enough.
    """
    group = problem_group(problem)
    if group in ("healthy", "unknown"):
        return []
    info = GROUPS[group]
    found = []
    for item in inventory:
        flags, qty = stock_flags(item), float(item.get("quantity") or 0)
        if item.get("isActive") is False or flags["expired"] or qty <= 0:
            continue
        active = str(item.get("activeIngredient") or item.get("chemicalType") or "")
        names = chemicals(active) or chemicals(str(item.get("productName") or ""))
        rank = next((i for i, a in enumerate(info["actives"]) if chemicals(a) & names), None)
        labelled = any(_same(str(t), problem) for t in item.get("targetIssues") or [])
        if rank is None and not labelled:
            continue

        crops = [str(c) for c in item.get("targetCrops") or []]
        crop_ok = not crops or any(_same(c, crop) for c in crops)

        saved = (float(item.get("dosePerAcreValue") or 0), str(item.get("dosePerAcreUnit") or ""))
        source = "shop" if saved[0] > 0 and saved[1] else None
        dose = saved if source else _label_dose(active)
        if dose and not source:
            source = "guide"
        price = float(item.get("salePricePerUnit") or 0)
        sums = calculate(dose[0], dose[1], item.get("packagingSize"), item.get("unit"), price, area_value, area_unit, info["water"]) if dose else None

        label_phi = [int(n) for m in re.findall(r"PHI[^0-9]{0,12}([\d\- ]+)", str(item.get("safetyNotes") or "")) for n in re.findall(r"\d+", m)]
        found.append({
            "inventory_id": str(item.get("_id") or ""),
            "name": item.get("productName") or "",
            "company": item.get("companyName") or "",
            "active": active,
            "pack": item.get("packagingSize") or "",
            "unit": item.get("unit") or "pcs",
            "stock": qty,
            "price": price,
            "expiry": flags["expiry"] if flags["expiring"] else None,
            "crop_ok": crop_ok,
            "dose": sums,
            "dose_source": source if sums else None,
            "enough": bool(sums and sums["packs"] is not None and qty >= sums["packs"]),
            "phi": max([info["phi"], *label_phi]),
            "_rank": (not crop_ok, not labelled, rank if rank is not None else 99),
        })
    # The right medicine comes first. Stock only decides between equally good ones.
    found.sort(key=lambda m: (m["_rank"][0], m["_rank"][1], not m["enough"], m["_rank"][2], -m["stock"]))
    for m in found:
        del m["_rank"]
    return found


def market_options(problem: str) -> list[dict[str, str]]:
    """Known brands to order when the shop has nothing for this problem."""
    info = GROUPS.get(problem_group(problem))
    if not info:
        return []
    out = []
    for active in info["actives"]:
        for p in DEFAULT_AGRONOMY_CATALOG:
            if chemicals(active) & chemicals(p["activeIngredient"]) and p["productName"] not in [o["name"] for o in out]:
                out.append({"name": p["productName"], "active": p["activeIngredient"]})
                break
        else:
            if not any(chemicals(active) & chemicals(p["activeIngredient"]) for p in DEFAULT_AGRONOMY_CATALOG):
                out.append({"name": active, "active": ""})  # no known brand, so ask the company for this medicine
    return out[:3]
