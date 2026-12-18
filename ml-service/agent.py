from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass, field
from typing import Any

from agronomy_kb import AGRONOMY_KB, get_kb_entry, match_inventory_for_kb
from dosage import calculate_dosage, normalize_area
from vision import vision_classifier

CROP_TEXT_ALIASES = {
    "wheat": "Wheat", "gandum": "Wheat", "kanak": "Wheat", "گندم": "Wheat",
    "cotton": "Cotton", "kapas": "Cotton", "kappas": "Cotton", "کپاس": "Cotton",
    "rice": "Rice", "chawal": "Rice", "dhaan": "Rice", "چاول": "Rice", "دھان": "Rice",
    "maize": "Maize", "corn": "Maize", "makai": "Maize", "makki": "Maize", "مکئی": "Maize",
    "chili": "Chili", "chilli": "Chili", "mirch": "Chili", "مرچ": "Chili",
    "tomato": "Tomato", "tamatar": "Tomato", "ٹماٹر": "Tomato",
    "potato": "Potato", "aloo": "Potato", "آلو": "Potato",
    "sugarcane": "Sugarcane", "ganna": "Sugarcane", "kamad": "Sugarcane", "گنا": "Sugarcane",
    "onion": "Onion", "pyaz": "Onion", "پیاز": "Onion",
    "mango": "Mango", "aam": "Mango", "آم": "Mango",
    "citrus": "Citrus", "kinnow": "Citrus", "malta": "Citrus", "lemon": "Citrus",
    "banana": "Banana", "kela": "Banana",
    "apple": "Apple", "saib": "Apple",
    "cauliflower": "Cauliflower", "gobi": "Cauliflower", "phool gobi": "Cauliflower",
    "radish": "Radish", "mooli": "Radish",
    "groundnut": "Groundnut", "peanut": "Groundnut", "moongphali": "Groundnut",
    "grape": "Grape", "angoor": "Grape",
    "peach": "Peach", "aadu": "Peach",
    "strawberry": "Strawberry",
    "squash": "Squash", "kaddu": "Squash",
    "soybean": "Soybean",
    "bell pepper": "Bell Pepper", "shimla mirch": "Bell Pepper",
    "palak": "Spinach (Palak)", "spinach": "Spinach (Palak)", "پالک": "Spinach (Palak)",
    "saag": "Mustard Greens (Saag)", "sarson": "Mustard", "canola": "Canola",
    "bhindi": "Okra (Bhindi)", "okra": "Okra (Bhindi)", "ladyfinger": "Okra (Bhindi)",
    "baingan": "Eggplant (Baingan)", "brinjal": "Eggplant (Baingan)", "eggplant": "Eggplant (Baingan)",
    "karela": "Bitter Gourd (Karela)", "kheera": "Cucumber (Kheera)", "cucumber": "Cucumber (Kheera)",
    "tinda": "Tinda Gourd", "tori": "Ridge Gourd", "lauki": "Bottle Gourd",
    "lehsan": "Garlic (Lehsan)", "garlic": "Garlic (Lehsan)", "adrak": "Ginger (Adrak)", "ginger": "Ginger (Adrak)",
    "dhania": "Coriander (Dhania)", "podina": "Mint (Podina)", "methi": "Fenugreek (Methi)",
    "chana": "Chickpea (Chana)", "gram": "Chickpea (Chana)", "moong": "Mung Bean", "masoor": "Lentil", "mash": "Black Gram",
    "tarbooz": "Watermelon", "watermelon": "Watermelon", "kharbooza": "Melon", "melon": "Melon",
    "amrood": "Guava", "guava": "Guava", "anar": "Pomegranate", "khajoor": "Date Palm",
    "barseem": "Berseem Fodder", "berseem": "Berseem Fodder", "lusern": "Lucerne Fodder", "jowar": "Sorghum", "bajra": "Millet",
}

DISEASE_TEXT_ALIASES = {
    "whitefly": "Whitefly", "white fly": "Whitefly", "safed makhi": "Whitefly", "سفید مکھی": "Whitefly",
    "aphid": "Aphid", "aphids": "Aphid", "tela": "Aphid", "تیلا": "Aphid",
    "jassid": "Jassid", "hara tela": "Jassid", "ہرا تیلا": "Jassid",
    "thrips": "Thrips", "thrip": "Thrips",
    "mealybug": "Mealybug", "mealy bug": "Mealybug", "gadday": "Mealybug",
    "pink bollworm": "Pink Bollworm", "gulabi sundi": "Pink Bollworm", "گلابی سنڈی": "Pink Bollworm",
    "american bollworm": "American Bollworm", "amreeki sundi": "American Bollworm",
    "bollworm": "Bollworm", "sundi": "Bollworm", "سنڈی": "Bollworm",
    "fall armyworm": "Fall Armyworm", "armyworm": "Army Worm", "fauji sundi": "Fall Armyworm",
    "stem borer": "Stem Borer", "tana chhedak": "Stem Borer",
    "mite": "Mite", "mites": "Mite", "spider mite": "Spider Mites", "spider mites": "Spider Mites", "chichri": "Mite",
    "yellow rust": "Yellow Rust", "pila zung": "Yellow Rust", "peela zung": "Yellow Rust",
    "brown rust": "Brown Rust", "bhura zung": "Brown Rust",
    "black stem rust": "Black Stem Rust", "kala zung": "Black Stem Rust",
    "rust": "Rust", "zung": "Rust", "زنگ": "Rust",
    "leaf curl virus": "Leaf Curl Virus", "leaf curl": "Leaf Curl", "patta maror": "Leaf Curl Virus", "maror": "Leaf Curl",
    "late blight": "Late Blight", "pichheta jhulsa": "Late Blight",
    "early blight": "Early Blight", "ageta jhulsa": "Early Blight",
    "leaf blast": "Leaf Blast", "neck blast": "Neck Blast", "blast": "Blast", "jhulsa": "Blast",
    "downy mildew": "Downy Mildew", "powdery mildew": "Powdery Mildew",
    "bacterial blight": "Bacterial Blight", "bacterial leaf blight": "Bacterial Leaf Blight",
    "canker": "Canker", "anthracnose": "Anthracnose", "fusarium wilt": "Fusarium Wilt",
    "wilt": "Fusarium Wilt & Root Rot", "root rot": "Root Rot & Damping-Off", "damping off": "Root Rot & Damping-Off",
    "sukhi ja rhi": "Root Rot & Wilt (Drying)", "sukhi ja rahi": "Root Rot & Wilt (Drying)",
    "sookh rahi": "Root Rot & Wilt (Drying)", "sookh rhi": "Root Rot & Wilt (Drying)",
    "sukhi": "Root Rot & Wilt (Drying)", "sookh": "Root Rot & Wilt (Drying)", "sukha": "Root Rot & Wilt (Drying)",
    "murjha": "Fusarium Wilt & Root Rot", "ukhera": "Fusarium Wilt & Root Rot", "jar galan": "Root Rot & Damping-Off",
    "galan": "Root Rot & Damping-Off", "سوکھ": "Root Rot & Wilt (Drying)", "مرجھا": "Fusarium Wilt & Root Rot",
    "red rot": "Red Rot", "ratta rog": "Red Rot", "smut": "Smut", "flag smut": "Flag Smut", "kangiari": "Smut",
    "purple blotch": "Purple Blotch", "scab": "Scab", "leaf spot": "Leaf Spot", "dhabbe": "Leaf Spot", "dhabbay": "Leaf Spot",
    "deemak": "Termite (Root Pest)", "termite": "Termite (Root Pest)",
    "herbicide damage": "Herbicide Damage", "nutrition deficiency": "Nutrition Deficiency",
    "yellowing": "Yellowing", "peela": "Yellowing", "peeli": "Yellowing",
}


def extract_area_from_text(text: str, default_val: float = 1.0, default_unit: str = "killa") -> tuple[float, str]:
    pattern = re.search(
        r"(\d+(?:\.\d+)?)\s*(killay|killey|kille|killas|killa|kilay|kila|qilley|qilay|qillas|qilla|qila|acres|acre|ac|kanals|kanal|marlas|marla|murabbas|murabba|muraba|bighas|bigha|hectares|hectare|ha|ایکڑ|کنال|مرلہ|مربع|قلعہ|کلہ)\b",
        text or "",
        flags=re.IGNORECASE,
    )
    if pattern:
        return float(pattern.group(1)), pattern.group(2).lower()
    return float(default_val or 1.0), (default_unit or "killa").lower()


def extract_crop_and_disease_from_text(text: str) -> tuple[str | None, str | None]:
    tl = f" {(text or '').lower()} "
    found_crop = None
    for k in sorted(CROP_TEXT_ALIASES.keys(), key=len, reverse=True):
        if re.search(rf"(?<!\w){re.escape(k)}(?!\w)", tl):
            found_crop = CROP_TEXT_ALIASES[k]
            break

    found_disease = None
    for k in sorted(DISEASE_TEXT_ALIASES.keys(), key=len, reverse=True):
        if re.search(rf"(?<!\w){re.escape(k)}(?!\w)", tl):
            found_disease = DISEASE_TEXT_ALIASES[k]
            break

    return found_crop, found_disease


@dataclass
class AgentContextState:
    inventory: list[dict[str, Any]] = field(default_factory=list)
    customers: list[dict[str, Any]] = field(default_factory=list)
    companies: list[dict[str, Any]] = field(default_factory=list)
    dashboard_stats: dict[str, Any] = field(default_factory=dict)
    receivables: dict[str, Any] = field(default_factory=dict)
    payables_summary: dict[str, Any] = field(default_factory=dict)
    image_base64: str | None = None
    area_value: float = 1.0
    area_unit: str = "killa"
    branch_name: str = "Active Branch"
    user_name: str = "Shop Owner"
    # Outputs populated by tools
    diagnosis: dict[str, Any] | None = None
    recommendations: dict[str, Any] | None = None
    dosage_calculation: dict[str, Any] | None = None
    pending_action: dict[str, Any] | None = None
    tool_traces: list[str] = field(default_factory=list)


def _find_inventory_item(inventory: list[dict[str, Any]], query: str) -> dict[str, Any] | None:
    q = (query or "").strip().lower()
    if not q:
        return None
    active = [i for i in inventory if i.get("isActive", True)]
    # Exact ID match
    for item in active:
        if str(item.get("_id") or item.get("id") or "") == q:
            return item
    # Exact / substring productName or chemical match
    for item in active:
        if q in str(item.get("productName", "")).lower():
            return item
    for item in active:
        chem = f"{item.get('activeIngredient', '')} {item.get('chemicalType', '')}".lower()
        if q in chem:
            return item
    # Token overlap match
    q_tokens = {t for t in re.split(r"[^a-z0-9]+", q) if len(t) >= 3}
    best, best_score = None, 0
    for item in active:
        blob = f"{item.get('productName', '')} {item.get('activeIngredient', '')} {item.get('chemicalType', '')} {item.get('companyName', '')}".lower()
        score = sum(1 for tok in q_tokens if tok in blob)
        if score > best_score:
            best_score = score
            best = item
    return best if best_score > 0 else None


def _find_customer(customers: list[dict[str, Any]], query: str) -> dict[str, Any] | None:
    q = (query or "").strip().lower()
    if not q or q in ("walk-in", "walk in", "walkin", "walk-in customer", "cash customer"):
        return None
    for c in customers:
        if str(c.get("_id") or "") == q:
            return c
    for c in customers:
        if q == str(c.get("name", "")).strip().lower() or q in str(c.get("phone", "")).lower():
            return c
    for c in customers:
        if q in str(c.get("name", "")).strip().lower():
            return c
    return None


def build_tools(ctx: AgentContextState) -> dict[str, Any]:
    """Builds all read & HITL-write tools bound to the current branch context."""

    def diagnose_crop_photo(area_value: float = 0.0, area_unit: str = "") -> dict[str, Any]:
        """Run the custom-trained 144-class YOLOv11m ONNX vision model on the uploaded crop/leaf photo, match live branch stock, and calculate dosage."""
        ctx.tool_traces.append("diagnose_crop_photo")
        if not ctx.image_base64:
            return {"error": "No image was uploaded in this turn. Ask the user to upload a crop or leaf photo."}

        av = area_value if area_value and area_value > 0 else ctx.area_value
        au = area_unit or ctx.area_unit

        vision_res = vision_classifier.predict_base64(ctx.image_base64, top_k=5)
        top1 = vision_res["top_prediction"]
        kb = get_kb_entry(top1["raw_label"])
        stock_matches = match_inventory_for_kb(kb, ctx.inventory, area_value=av, area_unit=au)

        result = {
            "vision": vision_res,
            "agronomy": kb,
            "stock_matches": stock_matches,
        }
        ctx.diagnosis = result
        ctx.recommendations = stock_matches
        if stock_matches.get("best_in_stock"):
            ctx.dosage_calculation = stock_matches["best_in_stock"]["dosage"]
        return result

    def recommend_stock_for_problem(
        crop: str,
        disease_or_pest: str,
        area_value: float = 0.0,
        area_unit: str = "",
    ) -> dict[str, Any]:
        """Diagnose a named crop + disease/pest, search live branch inventory for best in-stock pesticides with active ingredients and reasons, and calculate exact dosage & price."""
        ctx.tool_traces.append(f"recommend_stock_for_problem({crop}, {disease_or_pest})")
        av = area_value if area_value and area_value > 0 else ctx.area_value
        au = area_unit or ctx.area_unit

        crop_raw = crop.strip().lower()
        dis_raw = disease_or_pest.strip().lower()
        sub_crop, sub_dis = extract_crop_and_disease_from_text(f"{crop} {disease_or_pest}")
        crop_norm = CROP_TEXT_ALIASES.get(crop_raw) or sub_crop or crop.strip().title()
        dis_norm = DISEASE_TEXT_ALIASES.get(dis_raw) or sub_dis or disease_or_pest.strip().title()
        kb = get_kb_entry(crop_norm, dis_norm)
        stock_matches = match_inventory_for_kb(kb, ctx.inventory, area_value=av, area_unit=au)

        ctx.recommendations = stock_matches
        if stock_matches.get("best_in_stock"):
            ctx.dosage_calculation = stock_matches["best_in_stock"]["dosage"]
        return {"agronomy": kb, "stock_matches": stock_matches}

    def calculate_land_dosage_tool(
        product_name_or_id: str,
        area_value: float = 1.0,
        area_unit: str = "killa",
        dose_per_acre_value: float = 0.0,
        dose_per_acre_unit: str = "",
    ) -> dict[str, Any]:
        """Deterministically calculate exact total pesticide quantity, water volume, bottles/packs required, and total PKR cost for killa, acre, kanal, marla, or murabba."""
        ctx.tool_traces.append(f"calculate_land_dosage_tool({product_name_or_id}, {area_value} {area_unit})")
        item = _find_inventory_item(ctx.inventory, product_name_or_id)
        if item:
            d_val = dose_per_acre_value or float(item.get("dosePerAcreValue") or 200)
            d_unit = dose_per_acre_unit or item.get("dosePerAcreUnit") or "ml"
            res = calculate_dosage(
                product_name=item.get("productName", product_name_or_id),
                dose_per_acre_value=d_val,
                dose_per_acre_unit=d_unit,
                packaging_size=item.get("packagingSize") or "500ml",
                sale_price_per_unit=float(item.get("salePricePerUnit") or item.get("salePrice") or 0),
                available_quantity=float(item.get("quantity") or 0),
                inventory_unit=item.get("unit") or "bottles",
                area_value=area_value,
                area_unit=area_unit,
            )
            res["inventory_id"] = str(item.get("_id") or "")
        else:
            res = calculate_dosage(
                product_name=product_name_or_id,
                dose_per_acre_value=dose_per_acre_value or 200,
                dose_per_acre_unit=dose_per_acre_unit or "ml",
                packaging_size="500ml",
                sale_price_per_unit=0.0,
                available_quantity=None,
                area_value=area_value,
                area_unit=area_unit,
            )
        ctx.dosage_calculation = res
        return res

    def search_branch_inventory(
        query: str = "",
        low_stock_only: bool = False,
        expiring_or_expired_only: bool = False,
    ) -> dict[str, Any]:
        """Search live branch stock by product name, active ingredient, or company, or inspect low-stock / expired items."""
        ctx.tool_traces.append(f"search_branch_inventory(query='{query}', low_stock={low_stock_only}, expiry={expiring_or_expired_only})")
        q = (query or "").strip().lower()
        results = []
        for item in ctx.inventory:
            if item.get("isActive") is False:
                continue
            if low_stock_only and float(item.get("quantity", 0)) > float(item.get("lowStockThreshold", 10)):
                continue
            if expiring_or_expired_only and not (item.get("isExpired") or item.get("isExpiringSoon")):
                continue
            if q:
                blob = f"{item.get('productName', '')} {item.get('activeIngredient', '')} {item.get('chemicalType', '')} {item.get('companyName', '')} {item.get('productType', '')}".lower()
                if q not in blob:
                    continue
            results.append({
                "inventory_id": str(item.get("_id") or ""),
                "productName": item.get("productName"),
                "companyName": item.get("companyName"),
                "activeIngredient": item.get("activeIngredient") or item.get("chemicalType"),
                "packagingSize": item.get("packagingSize"),
                "quantity": item.get("quantity"),
                "unit": item.get("unit"),
                "salePricePerUnit": item.get("salePricePerUnit") or item.get("salePrice"),
                "purchasePricePerUnit": item.get("purchasePricePerUnit") or item.get("purchasePrice"),
                "isLowStock": item.get("isLowStock", False),
                "isExpired": item.get("isExpired", False),
                "isExpiringSoon": item.get("isExpiringSoon", False),
                "expiryDate": item.get("expiryDate"),
                "dosePerAcre": f"{item.get('dosePerAcreValue', '')} {item.get('dosePerAcreUnit', '')}".strip(),
            })
        return {"count": len(results), "items": results[:25]}

    def get_shop_dashboard_summary() -> dict[str, Any]:
        """Get live branch sales, cash collected, stock value, low-stock & expiry counts, total receivables, and pending payables."""
        ctx.tool_traces.append("get_shop_dashboard_summary")
        return {
            "branch": ctx.branch_name,
            "stats": ctx.dashboard_stats,
            "payables_summary": ctx.payables_summary,
        }

    def check_customer_khata(customer_query: str = "") -> dict[str, Any]:
        """Check customer khata / receivable balances, or list all customers who owe money."""
        ctx.tool_traces.append(f"check_customer_khata('{customer_query}')")
        rec_customers = ctx.receivables.get("customers", []) if isinstance(ctx.receivables, dict) else []
        if not customer_query:
            return {
                "totalReceivable": ctx.receivables.get("totalReceivable", 0),
                "owing_customers": rec_customers[:15],
                "total_customers_count": len(ctx.customers),
            }
        q = customer_query.strip().lower()
        matched_customers = [
            {
                "customer_id": str(c.get("_id") or ""),
                "name": c.get("name"),
                "phone": c.get("phone"),
                "type": c.get("type"),
                "outstandingBalance": c.get("outstandingBalance", 0),
                "totalPurchases": c.get("totalPurchases", 0),
            }
            for c in ctx.customers
            if q in str(c.get("name", "")).lower() or q in str(c.get("phone", "")).lower()
        ]
        matched_rec = [r for r in rec_customers if q in str(r.get("name", "")).lower() or q in str(r.get("phone", "")).lower()]
        return {
            "query": customer_query,
            "matched_customers": matched_customers[:10],
            "unpaid_receivables": matched_rec[:10],
        }

    def stage_create_sale_invoice(
        product_name_or_id: str,
        quantity: float,
        customer_name_or_id: str = "Walk-in Customer",
        payment_mode: str = "cash",
        paid_amount: float = 0.0,
        discount_amount: float = 0.0,
        notes: str = "",
    ) -> dict[str, Any]:
        """Stage a sale invoice for shop-owner confirmation (Human-in-the-Loop). Never commits without user clicking Confirm."""
        ctx.tool_traces.append(f"stage_create_sale_invoice({product_name_or_id} x {quantity})")
        item = _find_inventory_item(ctx.inventory, product_name_or_id)
        if not item:
            return {"error": f"Product '{product_name_or_id}' not found in branch inventory."}

        avail = float(item.get("quantity") or 0)
        qty = max(1.0, float(quantity or 1.0))
        if qty > avail:
            return {"error": f"Insufficient stock for {item['productName']}. Available: {avail} {item.get('unit', 'pcs')}, Requested: {qty}."}

        price = float(item.get("salePricePerUnit") or item.get("salePrice") or 0)
        subtotal = round(qty * price, 2)
        disc = max(0.0, float(discount_amount or 0.0))
        total_amt = max(0.0, round(subtotal - disc, 2))
        pm = (payment_mode or "cash").strip().lower()
        if pm not in ("cash", "credit", "partial", "bank_transfer"):
            pm = "cash"
        paid = total_amt if pm in ("cash", "bank_transfer") else (0.0 if pm == "credit" else min(float(paid_amount or 0), total_amt))

        cust = _find_customer(ctx.customers, customer_name_or_id)
        payload = {
            "customer": str(cust["_id"]) if cust else None,
            "customerName": cust["name"] if cust else (customer_name_or_id or "Walk-in Customer"),
            "customerPhone": cust.get("phone", "") if cust else "",
            "items": [
                {
                    "inventory": str(item["_id"]),
                    "quantity": qty,
                    "salePricePerUnit": price,
                    "discountPerUnit": 0,
                }
            ],
            "discountAmount": disc,
            "paymentMode": pm,
            "paidAmount": paid,
            "notes": notes or "Created via AI Shop Assistant",
        }

        action = {
            "action_type": "CREATE_SALE",
            "title": f"Confirm Sale Invoice — {item['productName']}",
            "description": f"Sell {qty:g} {item.get('unit', 'pcs')} of {item['productName']} ({item.get('packagingSize', '')}) to {payload['customerName']}",
            "endpoint": "/sales",
            "method": "POST",
            "payload": payload,
            "summary": [
                {"label": "Customer", "value": payload["customerName"]},
                {"label": "Product", "value": f"{item['productName']} ({item.get('packagingSize', '')})"},
                {"label": "Quantity", "value": f"{qty:g} {item.get('unit', 'pcs')} (Stock left after: {avail - qty:g})"},
                {"label": "Rate / Unit", "value": f"₨{price:,.0f}"},
                {"label": "Total Bill", "value": f"₨{total_amt:,.0f}"},
                {"label": "Payment Mode", "value": f"{pm.upper()} (Paid: ₨{paid:,.0f})"},
            ],
        }
        ctx.pending_action = action
        return {"status": "awaiting_owner_confirmation", "pending_action": action}

    def stage_collect_customer_payment(
        customer_name_or_id: str,
        amount: float,
        mode: str = "cash",
        notes: str = "",
    ) -> dict[str, Any]:
        """Stage collecting a khata payment from a customer (Human-in-the-Loop confirmation required)."""
        ctx.tool_traces.append(f"stage_collect_customer_payment({customer_name_or_id}, {amount})")
        cust = _find_customer(ctx.customers, customer_name_or_id)
        if not cust:
            return {"error": f"Registered customer '{customer_name_or_id}' not found. Check customer list first."}
        amt = float(amount or 0)
        if amt <= 0:
            return {"error": "Payment amount must be greater than 0."}
        pm = "bank_transfer" if "bank" in (mode or "").lower() else "cash"
        payload = {
            "customerId": str(cust["_id"]),
            "amount": amt,
            "mode": pm,
            "notes": notes or "Collected via AI Shop Assistant",
        }
        action = {
            "action_type": "COLLECT_PAYMENT",
            "title": f"Confirm Khata Collection — {cust['name']}",
            "description": f"Record ₨{amt:,.0f} payment from {cust['name']} via {pm}",
            "endpoint": "/accounts/collect-payment",
            "method": "POST",
            "payload": payload,
            "summary": [
                {"label": "Customer", "value": cust["name"]},
                {"label": "Current Balance", "value": f"₨{float(cust.get('outstandingBalance', 0)):,.0f}"},
                {"label": "Amount Receiving", "value": f"₨{amt:,.0f}"},
                {"label": "Payment Mode", "value": pm.upper()},
            ],
        }
        ctx.pending_action = action
        return {"status": "awaiting_owner_confirmation", "pending_action": action}

    def stage_stock_in_or_price_update(
        product_name_or_id: str,
        operation: str = "stock_in",
        quantity: float = 0.0,
        new_sale_price: float = 0.0,
        reason: str = "",
    ) -> dict[str, Any]:
        """Stage adding stock IN, adjusting stock quantity, or updating sale price for an existing product (Human-in-the-Loop confirmation required)."""
        ctx.tool_traces.append(f"stage_stock_in_or_price_update({product_name_or_id}, {operation})")
        item = _find_inventory_item(ctx.inventory, product_name_or_id)
        if not item:
            return {"error": f"Product '{product_name_or_id}' not found in branch inventory."}

        op = (operation or "stock_in").strip().lower()
        inv_id = str(item["_id"])
        if op in ("update_price", "price", "change_price") or (new_sale_price > 0 and quantity <= 0):
            if new_sale_price <= 0:
                return {"error": "Provide a valid positive new_sale_price."}
            action = {
                "action_type": "UPDATE_PRICE",
                "title": f"Confirm Price Update — {item['productName']}",
                "description": f"Update sale price of {item['productName']} from ₨{item.get('salePricePerUnit', 0):,.0f} to ₨{new_sale_price:,.0f}",
                "endpoint": f"/inventory/{inv_id}",
                "method": "PUT",
                "payload": {
                    "salePricePerUnit": new_sale_price,
                    "salePrice": round(new_sale_price * float(item.get("quantity", 0)), 2),
                },
                "summary": [
                    {"label": "Product", "value": f"{item['productName']} ({item.get('packagingSize', '')})"},
                    {"label": "Old Sale Price", "value": f"₨{float(item.get('salePricePerUnit', 0)):,.0f}"},
                    {"label": "New Sale Price", "value": f"₨{new_sale_price:,.0f}"},
                ],
            }
        elif op in ("adjust", "set_stock"):
            action = {
                "action_type": "STOCK_ADJUST",
                "title": f"Confirm Stock Adjustment — {item['productName']}",
                "description": f"Set stock quantity of {item['productName']} from {item.get('quantity', 0)} to {quantity:g} {item.get('unit', 'pcs')}",
                "endpoint": f"/inventory/{inv_id}/adjust",
                "method": "POST",
                "payload": {"newQuantity": max(0.0, float(quantity)), "reason": reason or "Adjusted via AI Assistant"},
                "summary": [
                    {"label": "Product", "value": item["productName"]},
                    {"label": "Current Stock", "value": f"{item.get('quantity', 0)} {item.get('unit', 'pcs')}"},
                    {"label": "New Stock", "value": f"{quantity:g} {item.get('unit', 'pcs')}"},
                ],
            }
        else:
            if quantity <= 0:
                return {"error": "Provide a valid positive quantity to add."}
            action = {
                "action_type": "STOCK_IN",
                "title": f"Confirm Stock IN — {item['productName']}",
                "description": f"Add +{quantity:g} {item.get('unit', 'pcs')} to {item['productName']}",
                "endpoint": f"/inventory/{inv_id}/stock-in",
                "method": "POST",
                "payload": {"quantity": float(quantity), "reason": reason or "Stock added via AI Assistant"},
                "summary": [
                    {"label": "Product", "value": item["productName"]},
                    {"label": "Current Stock", "value": f"{item.get('quantity', 0)} {item.get('unit', 'pcs')}"},
                    {"label": "Adding", "value": f"+{quantity:g} {item.get('unit', 'pcs')}"},
                    {"label": "New Total", "value": f"{float(item.get('quantity', 0)) + float(quantity):g} {item.get('unit', 'pcs')}"},
                ],
            }

        ctx.pending_action = action
        return {"status": "awaiting_owner_confirmation", "pending_action": action}

    def stage_create_customer(
        name: str,
        phone: str = "",
        address: str = "",
        customer_type: str = "regular",
    ) -> dict[str, Any]:
        """Stage adding a new customer / farmer / dealer to branch records (Human-in-the-Loop confirmation required)."""
        ctx.tool_traces.append(f"stage_create_customer({name})")
        ctype = customer_type if customer_type in ("walk-in", "regular", "dealer") else "regular"
        payload = {"name": name.strip(), "phone": phone.strip(), "address": address.strip(), "type": ctype}
        action = {
            "action_type": "CREATE_CUSTOMER",
            "title": f"Confirm Add Customer — {name.strip()}",
            "description": f"Add {name.strip()} ({ctype}) to customer khata directory",
            "endpoint": "/customers",
            "method": "POST",
            "payload": payload,
            "summary": [
                {"label": "Name", "value": payload["name"]},
                {"label": "Phone", "value": payload["phone"] or "—"},
                {"label": "Type", "value": ctype.title()},
                {"label": "Address", "value": payload["address"] or "—"},
            ],
        }
        ctx.pending_action = action
        return {"status": "awaiting_owner_confirmation", "pending_action": action}

    return {
        "diagnose_crop_photo": diagnose_crop_photo,
        "recommend_stock_for_problem": recommend_stock_for_problem,
        "calculate_land_dosage_tool": calculate_land_dosage_tool,
        "search_branch_inventory": search_branch_inventory,
        "get_shop_dashboard_summary": get_shop_dashboard_summary,
        "check_customer_khata": check_customer_khata,
        "stage_create_sale_invoice": stage_create_sale_invoice,
        "stage_collect_customer_payment": stage_collect_customer_payment,
        "stage_stock_in_or_price_update": stage_stock_in_or_price_update,
        "stage_create_customer": stage_create_customer,
    }


def _fallback_deterministic_agent(message: str, ctx: AgentContextState, tools: dict[str, Any]) -> str:
    """Zero-API-key fallback orchestrator that still runs ONNX vision, live inventory matching, killa/acre dosage math, shop queries, and HITL action staging."""
    msg = (message or "").strip()
    ml = msg.lower()
    area_val, area_unit = extract_area_from_text(msg, ctx.area_value, ctx.area_unit)
    ctx.area_value, ctx.area_unit = area_val, area_unit

    # 1. Uploaded image diagnosis always runs first
    if ctx.image_base64:
        res = tools["diagnose_crop_photo"](area_value=area_val, area_unit=area_unit)
        top = res["vision"]["top_prediction"]
        kb = res["agronomy"]
        best = res["stock_matches"].get("best_in_stock")
        lines = [
            f"### 🔍 Crop Image Diagnosis ({top['confidence_pct']}% confidence)",
            f"**Detected:** `{top['display_name']}` ({kb.get('category')})",
            f"**Problem:** {kb.get('problem_summary')}",
            f"**Urdu / Roman Urdu:** {kb.get('urdu_summary')}",
        ]
        if res["vision"].get("low_confidence"):
            lines.append("\n⚠️ **Confidence is below 65% — please verify:** " + " ".join(res["vision"]["clarifying_questions"]))
        if best:
            d = best["dosage"]
            lines.extend([
                "\n### 🧪 Best In-Stock Medicine",
                f"- **Product:** **{best['product_name']}** ({best['company_name']}) — **In Stock: {best['quantity_in_stock']:g} {best['unit']}** (`{best['packaging_size']}` @ ₨{best['sale_price_per_unit']:,.0f})",
                f"- **Active Ingredient:** {best['active_ingredient']}",
                f"- **Why Recommended:** {best['why_best']}",
                f"- **Dosage for {d['input_area_value']:g} {d['input_area_unit']}:** `{d['total_dose_display']}` in **{d['water_liters_required']:g}L water** ({d['spray_tanks_20l']} tanks of 20L) → **{d['packs_required']} {best['unit']} needed** (Total: **₨{d['total_estimated_cost_pkr']:,.0f}**)",
                f"- **Safety:** {best['safety_notes']}",
            ])
        else:
            lines.extend([
                "\n### ⚠️ Stock Status",
                f"Recommended active ingredients: **{', '.join(kb.get('recommended_active_ingredients', []))}** (brands: {', '.join(kb.get('recommended_brands_pk', []))}).",
                "No matching in-stock product was found in this branch's inventory yet — use **Seed Sample Pesticides** or add items with `chemicalType` / `targetIssues` in Inventory.",
            ])
        return "\n".join(lines)

    # 2. Check write intents (Sale / Payment / Stock / Price / Add Customer)
    if any(k in ml for k in ["sell", "sale", "invoice", "bill", "bech", "bana do", "banao"]) and _extract_product_mention(msg, ctx.inventory):
        prod = _extract_product_mention(msg, ctx.inventory)
        qty_m = re.search(r"(\d+(?:\.\d+)?)\s*(?:bottles?|packs?|packets?|bags?|pcs|botal)?\s*(?:of)?", ml)
        qty = float(qty_m.group(1)) if qty_m else 1.0
        pm = "credit" if any(k in ml for k in ["credit", "udhar", "khata"]) else ("bank_transfer" if "bank" in ml else "cash")
        cust_name = "Walk-in Customer"
        for c in ctx.customers:
            if c.get("name", "").lower() in ml:
                cust_name = c["name"]
                break
        res = tools["stage_create_sale_invoice"](prod["productName"], qty, cust_name, pm)
        if "error" in res:
            return f"❌ {res['error']}"
        return f"🧾 I have prepared the **{pm.upper()} sale invoice** for **{qty:g} × {prod['productName']}** (Total: **₨{res['pending_action']['payload']['items'][0]['salePricePerUnit'] * qty:,.0f}**). Please review the confirmation card below and click Confirm."

    if any(k in ml for k in ["collect", "payment", "wasool", "jama"]) and any(c.get("name", "").lower() in ml for c in ctx.customers):
        cust = next(c for c in ctx.customers if c.get("name", "").lower() in ml)
        amt_m = re.search(r"(\d+(?:,\d+)*(?:\.\d+)?)", msg)
        amt = float(amt_m.group(1).replace(",", "")) if amt_m else float(cust.get("outstandingBalance") or 0)
        res = tools["stage_collect_customer_payment"](cust["name"], amt)
        if "error" in res:
            return f"❌ {res['error']}"
        return f"💵 Staged payment collection of **₨{amt:,.0f}** from **{cust['name']}**. Click Confirm below to apply it to their khata and CashBook."

    if any(k in ml for k in ["add stock", "stock in", "price", "rate"]) and _extract_product_mention(msg, ctx.inventory):
        prod = _extract_product_mention(msg, ctx.inventory)
        nums = [float(x.replace(",", "")) for x in re.findall(r"\d+(?:,\d+)*(?:\.\d+)?", msg)]
        val = nums[0] if nums else 10.0
        if "price" in ml or "rate" in ml:
            res = tools["stage_stock_in_or_price_update"](prod["productName"], operation="update_price", new_sale_price=val)
        else:
            res = tools["stage_stock_in_or_price_update"](prod["productName"], operation="stock_in", quantity=val)
        if "error" in res:
            return f"❌ {res['error']}"
        return f"📦 Staged inventory update for **{prod['productName']}**. Click Confirm below to apply."

    # 3. Crop + Disease recommendation / dosage
    crop_found, disease_found = extract_crop_and_disease_from_text(msg)
    if crop_found or disease_found:
        res = tools["recommend_stock_for_problem"](
            crop_found or "Cotton",
            disease_found or "Whitefly",
            area_value=area_val,
            area_unit=area_unit,
        )
        kb = res["agronomy"]
        best = res["stock_matches"].get("best_in_stock")
        lines = [
            f"### 🌾 Agronomy Diagnosis: {kb['display_name']}",
            f"- **Problem:** {kb['problem_summary']}",
            f"- **Urdu:** {kb['urdu_summary']}",
        ]
        gp = res["stock_matches"].get("general_prescription") or {}
        ref_d = gp.get("reference_dosage_for_land") or {}
        if best:
            d = best["dosage"]
            lines.extend([
                f"- **Best In-Stock Medicine:** **{best['product_name']}** ({best['active_ingredient']}) — **{best['quantity_in_stock']:g} {best['unit']}** in stock @ **₨{best['sale_price_per_unit']:,.0f}**",
                f"- **Why Best:** {best['why_best']}",
                f"- **Dosage ({d['input_area_value']:g} {d['input_area_unit']}):** `{d['total_dose_display']}` in {d['water_liters_required']:g}L water → **{d['packs_required']} {best['unit']} needed** (**₨{d['total_estimated_cost_pkr']:,.0f}**)",
            ])
        else:
            lines.append(
                "- **Live Branch Stock Status:** No exact matching medicine is currently in active branch stock."
            )
        lines.extend([
            f"\n### 💊 Agronomy & Chemical Prescription ({ref_d.get('input_area_value', area_val):g} {ref_d.get('input_area_unit', area_unit)})",
            f"- **Recommended Active Chemicals:** {', '.join(kb['recommended_active_ingredients'])}",
            f"- **Market Formulations (PK):** {', '.join(kb['recommended_brands_pk'])}",
            f"- **Standard Dose for {ref_d.get('input_area_value', area_val):g} {ref_d.get('input_area_unit', area_unit)}:** `{ref_d.get('total_chemical_needed', '')}` ({ref_d.get('dose_per_acre', '')}) in **{ref_d.get('water_liters_required', 100):g}L water**",
            f"- **Application & Field Care:** {kb.get('application_method')}",
            f"- **Safety / Pre-Harvest Interval:** {kb.get('safety_precautions')}",
        ])
        return "\n".join(lines)

    # 4. Customer Khata / Receivables
    if any(k in ml for k in ["khata", "owe", "receivable", "udhar", "balance", "customer"]):
        cust_q = ""
        for c in ctx.customers:
            if c.get("name", "").lower() in ml:
                cust_q = c["name"]
                break
        res = tools["check_customer_khata"](cust_q)
        if cust_q and res.get("matched_customers"):
            c = res["matched_customers"][0]
            return f"📒 **Customer Khata — {c['name']}**\n- Phone: `{c.get('phone') or 'N/A'}`\n- Outstanding Balance: **₨{float(c.get('outstandingBalance', 0)):,.0f}**\n- Total Purchases: **₨{float(c.get('totalPurchases', 0)):,.0f}**"
        owing = res.get("owing_customers", [])
        lines = [f"📒 **Branch Receivables Total: ₨{float(res.get('totalReceivable', 0)):,.0f}**"]
        for c in owing[:8]:
            lines.append(f"- **{c.get('name')}**: ₨{float(c.get('outstandingBalance', 0)):,.0f} ({c.get('saleCount', 1)} unpaid invoices)")
        if not owing:
            lines.append("- No pending customer receivables right now.")
        return "\n".join(lines)

    # 5. Low stock / Expiry / Inventory search
    if any(k in ml for k in ["low stock", "expiry", "expired", "stock", "inventory", "dawai", "medicine"]):
        low_only = "low" in ml
        exp_only = "expir" in ml
        res = tools["search_branch_inventory"](low_stock_only=low_only, expiring_or_expired_only=exp_only)
        items = res.get("items", [])
        lines = [f"📦 **Branch Inventory ({res['count']} items shown):**"]
        for it in items[:12]:
            status = "EXPIRED" if it["isExpired"] else ("EXPIRING" if it["isExpiringSoon"] else ("LOW" if it["isLowStock"] else "OK"))
            lines.append(f"- **{it['productName']}** ({it['packagingSize'] or it['unit']}): **{it['quantity']} {it['unit']}** @ ₨{it['salePricePerUnit']:,.0f} [{status}]")
        return "\n".join(lines)

    # 6. Dashboard / Sales / Reports
    dash = tools["get_shop_dashboard_summary"]()
    st = dash.get("stats") or {}
    return (
        f"📊 **{ctx.branch_name} Live Summary**\n"
        f"- **Today's Sales:** ₨{float(st.get('todaySales', 0)):,.0f} ({st.get('todaySalesCount', 0)} bills | Cash collected: ₨{float(st.get('todayCashCollected', 0)):,.0f})\n"
        f"- **Total Stock Value:** ₨{float(st.get('totalStockValue', 0)):,.0f} across {st.get('totalProducts', 0)} products\n"
        f"- **Alerts:** {st.get('lowStockCount', 0)} Low Stock · {st.get('expiringSoonCount', 0)} Expiring Soon · {st.get('expiredCount', 0)} Expired\n"
        f"- **Receivables (Khata):** ₨{float(st.get('totalReceivable', 0)):,.0f} ({st.get('receivableCustomerCount', 0)} customers)\n"
        f"- **Pending Payables:** ₨{float(st.get('pendingPayables', 0)):,.0f}"
    )


def _extract_product_mention(text: str, inventory: list[dict[str, Any]]) -> dict[str, Any] | None:
    tl = (text or "").lower()
    for item in inventory:
        pname = str(item.get("productName") or "").lower()
        first_word = pname.split()[0] if pname else ""
        if pname and (pname in tl or (len(first_word) >= 4 and first_word in tl)):
            return item
    return None


def run_agent_turn(
    message: str,
    ctx: AgentContextState,
    history: list[dict[str, str]] | None = None,
    gemini_api_key: str | None = None,
) -> dict[str, Any]:
    """Runs LangGraph + Gemini 2.5 Flash tool-calling agent with deterministic fallback."""
    tools_map = build_tools(ctx)
    api_key = (gemini_api_key or os.getenv("GEMINI_API_KEY") or "").strip()
    if api_key in ("", "your_google_ai_studio_api_key"):
        api_key = ""

    # Auto-sync land area mentioned in user's message (e.g. "1.5 killey", "4 kanal")
    av, au = extract_area_from_text(message, ctx.area_value, ctx.area_unit)
    ctx.area_value, ctx.area_unit = av, au

    # Auto-run ONNX vision model before Gemini reasoning when an image is attached
    pre_diagnosis_note = ""
    if ctx.image_base64:
        diag = tools_map["diagnose_crop_photo"](area_value=av, area_unit=au)
        pre_diagnosis_note = f"\n\n[AUTO_VISION_RESULT_FROM_ONNX_MODEL]:\n{json.dumps(diag, default=str)}"

    llm_mode = "deterministic-fallback"
    reply_text = ""

    if api_key:
        try:
            from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
            from langchain_core.tools import StructuredTool
            from langchain_google_genai import ChatGoogleGenerativeAI
            from langgraph.prebuilt import create_react_agent

            lc_tools = [
                StructuredTool.from_function(fn, name=name, description=(fn.__doc__ or name))
                for name, fn in tools_map.items()
                if name != "diagnose_crop_photo" or not ctx.image_base64
            ]

            system_prompt = (
                f"You are the AI Agronomist & Shop Manager for **{ctx.branch_name}** (Vehari Zarai Corporation), an agricultural pesticides, seeds, and fertilizer dealership in Pakistan.\n"
                f"Current logged-in user: {ctx.user_name}. Default land unit: {ctx.area_value:g} {ctx.area_unit}.\n\n"
                "Rules:\n"
                "1. Language: Reply in the user's language (English, Roman Urdu, or Urdu script). Use Pakistani agricultural terms clearly (killa, acre, kanal, marla, ₨ PKR).\n"
                "2. Dual Role — Inventory Honesty + Complete Agronomy Prescription:\n"
                "   - NEVER invent fake branch stock quantities or fake branch prices. Clearly state what is **Available in Branch Stock** (with exact stock qty, pack size, packs needed, and ₨ total cost from tool output) versus what is **Not Currently in Branch Stock**.\n"
                "   - NEVER refuse to help when branch stock is empty or lacks an exact match! Whether matching stock IS present OR NOT present in branch inventory, ALWAYS ALSO provide a complete **Agronomy & Chemical Prescription** (`general_prescription` from tool output + agronomic best practices):\n"
                "     (a) Likely root cause(s) & 1-2 quick field checks the farmer should do (e.g., pulling a drying plant to inspect roots for brown rot/damping-off vs leaf underside pests vs over-irrigation/salinity),\n"
                "     (b) Recommended generic **Active Chemical Ingredients / Salts** and well-known Pakistani market formulations (clearly marked as General Agronomy Prescription if not in branch stock),\n"
                "     (c) Exact chemical dose & water liters for the farmer's land area from tool output (`reference_dosage_for_land` / `dosage`),\n"
                "     (d) Practical field, irrigation, drainage, and fertilizer care steps (e.g., drench vs foliar spray, stopping heavy flood irrigation or raw urea during fungal root rot), and\n"
                "     (e) Safety precautions & Pre-Harvest Interval (waiting days before cutting/harvest, especially important for vegetables like palak/saag).\n"
                "3. Dosage Math: ALWAYS pass the farmer's land area (e.g., `1.5`, `'killa'`) into `recommend_stock_for_problem` or `calculate_land_dosage_tool` — never do mental arithmetic for killas/acres/bottles/prices.\n"
                "4. Low Vision Confidence: If vision confidence < 0.65, ask the clarifying questions returned by the model before finalizing treatment.\n"
                "5. Human-in-the-Loop Writes: When the owner asks to create a sale invoice, record a khata payment, add/adjust stock, change a price, or add a customer, ALWAYS call the corresponding `stage_*` tool and ask them to click Confirm on the confirmation card.\n"
                "6. Response Format (crop problems): keep it short and clean. Use exactly these markdown sections, in this order, with ### headings and short bullet points, and NO emojis:\n"
                "   ### Diagnosis\n   (1-2 lines: crop, likely problem, and the most important quick field check)\n"
                "   ### Recommended Medicine\n   (in-stock product name, active ingredient, stock quantity; if nothing matches, say so briefly and name the recommended chemicals and market brands)\n"
                "   ### Dosage and Cost\n   (land area, total chemical needed, water liters, packs needed, total bill in Rs)\n"
                "   ### Next Step\n   (irrigation/field care, waiting days before harvest, and offer to make a sale bill)\n"
                "   Do not repeat long tables the app already shows as cards. For non-crop questions (sales, khata, stock) answer in a few clear lines.\n"
            )

            lc_messages: list[Any] = [SystemMessage(content=system_prompt)]
            for turn in (history or [])[-8:]:
                role = turn.get("role", "user")
                content = str(turn.get("content", "")).strip()
                if not content:
                    continue
                if role == "assistant":
                    lc_messages.append(AIMessage(content=content))
                else:
                    lc_messages.append(HumanMessage(content=content))

            user_content = f"{message or 'Diagnose this crop photo and recommend the best in-stock medicine.'}{pre_diagnosis_note}"
            lc_messages.append(HumanMessage(content=user_content))

            configured_model = (os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite").strip()
            model_candidates = list(dict.fromkeys([
                configured_model,
                "gemini-3.5-flash-lite",
                "gemini-3.5-flash",
                "gemini-2.5-flash",
            ]))
            last_err = None
            for model_name in model_candidates:
                try:
                    llm = ChatGoogleGenerativeAI(
                        model=model_name,
                        google_api_key=api_key,
                        max_retries=1,
                        timeout=25,
                    )
                    graph = create_react_agent(llm, lc_tools)
                    result = graph.invoke({"messages": lc_messages})
                    final_msg = result["messages"][-1]
                    if isinstance(final_msg.content, list):
                        reply_text = "\n".join(
                            part.get("text", "") if isinstance(part, dict) else str(part)
                            for part in final_msg.content
                        ).strip()
                    else:
                        reply_text = str(final_msg.content).strip()
                    if reply_text:
                        llm_mode = f"langgraph:{model_name}"
                        break
                except Exception as exc:
                    last_err = exc
                    continue

            if not reply_text and last_err is not None:
                ctx.tool_traces.append(f"gemini_fallback:{type(last_err).__name__}")
        except Exception as outer_exc:
            ctx.tool_traces.append(f"langgraph_fallback:{type(outer_exc).__name__}")

    if not reply_text:
        reply_text = _fallback_deterministic_agent(message, ctx, tools_map)

    return {
        "reply": reply_text,
        "diagnosis": ctx.diagnosis,
        "recommendations": ctx.recommendations,
        "dosage_calculation": ctx.dosage_calculation,
        "pending_action": ctx.pending_action,
        "tool_traces": ctx.tool_traces,
        "llm_mode": llm_mode,
    }
