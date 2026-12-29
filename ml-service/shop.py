"""What the assistant can look up and prepare. Used by both the smart and the basic mode.

Nothing here saves anything. A bill, payment or stock change only becomes a card with a Confirm
button, and the normal shop API checks it again when the user presses it.
"""
from __future__ import annotations

import re
import uuid
from dataclasses import dataclass, field
from typing import Any

from agronomy_kb import GROUPS, find_medicines, market_options, problem_group, stock_flags
from briefs import TWO_TELA, brief, lives_on, on_this_crop
from dosage import ACRES_PER_UNIT
from hearing import Heard
from language import CROPS, PROBLEMS, clean, local_name, same_name
from texts import label, money, say

COMMON_PROBLEMS = {
    "Cotton": ["Whitefly", "Jassid", "Pink Bollworm", "Leaf Curl Virus", "Mealybug", "Root Rot"],
    "Wheat": ["Yellow Rust", "Brown Rust", "Aphid", "Termite", "Smut", "Yellowing", "Root Rot"],
    "Rice": ["Stem Borer", "Leaf Folder", "Leaf Blast", "Brown Spot", "Sheath Blight", "Yellowing"],
    "Maize": ["Fall Armyworm", "Stem Borer", "Termite", "Leaf Spot", "Yellowing"],
    "Sugarcane": ["Stem Borer", "Termite", "Red Rot", "Rust", "Yellowing"],
    "Potato": ["Late Blight", "Early Blight", "Aphid"],
    "Tomato": ["Early Blight", "Late Blight", "American Bollworm", "Leaf Curl Virus", "Whitefly"],
    "Citrus": ["Canker", "Leaf Spot", "Aphid", "Yellowing"],
    "Mango": ["Powdery Mildew", "Anthracnose", "Leaf Spot"],
}
# When the user said only "fungus" (ulli), "insect" (keera), "worm" (sundi) or "drying" (sookh rahi hai)
BY_KIND = {
    "tela": {"": ["Jassid", "Aphid"]},
    "fungus": {
        "Rice": ["Leaf Blast", "Brown Spot", "Sheath Blight", "False Smut"], "Wheat": ["Yellow Rust", "Brown Rust", "Smut", "Powdery Mildew"],
        "Cotton": ["Leaf Spot", "Root Rot"], "Maize": ["Leaf Spot", "Rust", "Root Rot"], "Sugarcane": ["Red Rot", "Rust", "Smut"],
        "Potato": ["Late Blight", "Early Blight", "Root Rot"], "Tomato": ["Late Blight", "Early Blight", "Root Rot"],
        "Mango": ["Powdery Mildew", "Anthracnose", "Leaf Spot"], "": ["Leaf Spot", "Powdery Mildew", "Downy Mildew", "Root Rot"]},
    "insect": {
        "Rice": ["Stem Borer", "Leaf Folder", "Jassid"], "Wheat": ["Aphid", "Fall Armyworm", "Termite"], "Maize": ["Fall Armyworm", "Stem Borer", "Aphid", "Termite"],
        "Cotton": ["Whitefly", "Jassid", "Thrips", "Pink Bollworm", "Mealybug"], "Sugarcane": ["Stem Borer", "Termite"],
        "": ["Whitefly", "Aphid", "Jassid", "Thrips", "American Bollworm", "Mite", "Termite"]},
    "worm": {
        "Rice": ["Stem Borer", "Pink Stem Borer", "Leaf Folder"], "Wheat": ["Pink Stem Borer", "Fall Armyworm"], "Maize": ["Fall Armyworm", "Stem Borer", "Pink Stem Borer"],
        "Sugarcane": ["Stem Borer", "Pink Stem Borer"], "Cotton": ["Pink Bollworm", "American Bollworm", "Fall Armyworm"], "": ["American Bollworm", "Fall Armyworm"]},
    "drying": {
        "Rice": ["Root Rot", "Stem Borer"], "Maize": ["Termite", "Root Rot", "Stem Borer"], "Sugarcane": ["Termite", "Red Rot", "Stem Borer", "Root Rot"],
        "": ["Termite", "Root Rot"]},
}
OTHER_CROPS = ["Whitefly", "Aphid", "American Bollworm", "Leaf Spot", "Yellowing", "Root Rot"]
MAIN_CROPS = ["Cotton", "Wheat", "Rice", "Maize", "Sugarcane", "Potato", "Tomato", "Chili"]


@dataclass
class Shop:
    lang: str = "roman"
    name: str = ""
    inventory: list[dict[str, Any]] = field(default_factory=list)
    customers: list[dict[str, Any]] = field(default_factory=list)
    stats: dict[str, Any] = field(default_factory=dict)
    receivables: dict[str, Any] = field(default_factory=dict)
    payables: dict[str, Any] = field(default_factory=dict)
    state: dict[str, Any] = field(default_factory=dict)
    words: list[dict[str, str]] = field(default_factory=list)  # local words the owner approved
    heard: Heard = field(default_factory=Heard)
    said: list[float] = field(default_factory=list)            # every number the user wrote, so a special price is never invented
    asked: str = ""                                            # the question we need answered before going on
    not_changed: str = ""                                      # said when a price for one customer did not become a shop price
    treated: str = ""                                          # our own sentence for the medicine card
    photo_said: str = ""                                        # what the photo models said, only for the shop's own list of questions
    # What happened in this turn, only for the shop's own list of questions
    spoken: dict[str, str] = field(default_factory=dict)       # our own sentences: text -> key in texts.py
    tools: list[str] = field(default_factory=list)             # what each tool answered: the key of our sentence
    own_words: bool = True                                     # False when Gemini wrote the reply itself
    not_known: str = ""                                        # a word we do not know and asked about
    settled: str = ""                                          # the user's answer to our guess: yes or no
    learned: dict[str, str] | None = None                      # a new word and what the user said it means
    # What goes back to the screen
    cards: list[dict[str, Any]] = field(default_factory=list)
    actions: list[dict[str, Any]] = field(default_factory=list)
    chips: list[dict[str, str]] = field(default_factory=list)

    def say(self, key: str, **values: object) -> str:
        text = say(key, self.lang, **values)
        self.spoken[text] = key
        return text

    def chip(self, text: str, send: str | None = None) -> None:
        if len(self.chips) < 8 and text not in [c["label"] for c in self.chips]:
            self.chips.append({"label": text, "send": send or text})

    def crop_name(self, crop: str) -> str:
        return local_name(CROPS, crop, self.lang)

    def problem_name(self, problem: str) -> str:
        return local_name(PROBLEMS, problem, self.lang)

    # ── Finding things by a loosely written name ──
    def _match(self, query: str, rows: list[dict[str, Any]], names: list[str]) -> list[dict[str, Any]]:
        q = clean(query)
        if not q:
            return []
        exact = [r for r, n in zip(rows, names) if clean(n) == q]
        if exact:
            return exact
        words = [w for w in q.split() if len(w) > 1]
        scored = []
        for row, name in zip(rows, names):
            parts = clean(name).split()
            hits = [max((same_name(w, p) for p in parts), default=0) for w in words]
            if hits and min(hits) >= 84:
                scored.append((sum(hits) / len(hits), row))
        if not scored:
            return []
        top = max(s for s, _ in scored)
        return [r for s, r in scored if s >= top - 1]

    def find_products(self, query: str) -> list[dict[str, Any]]:
        rows = [i for i in self.inventory if i.get("isActive", True)]
        by_id = [r for r in rows if str(r.get("_id")) == str(query)]
        if by_id:
            return by_id
        found = self._match(query, rows, [f"{r.get('productName', '')}" for r in rows])
        found = found or self._match(query, rows, [f"{r.get('productName', '')} {r.get('packagingSize', '')} {r.get('companyName', '')}" for r in rows])
        return found or self._match(query, rows, [str(r.get("activeIngredient") or r.get("chemicalType") or "") for r in rows])

    def find_customers(self, query: str) -> list[dict[str, Any]]:
        by_id = [c for c in self.customers if str(c.get("_id")) == str(query)]
        digits = re.sub(r"\D", "", query or "")
        by_phone = [c for c in self.customers if len(digits) >= 7 and digits in re.sub(r"\D", "", str(c.get("phone") or ""))]
        return by_id or by_phone or self._match(query, self.customers, [str(c.get("name") or "") for c in self.customers])

    def owed_by(self, customer: dict[str, Any]) -> float:
        for r in self.receivables.get("customers", []):
            if r.get("customerId") and str(r["customerId"]) == str(customer.get("_id")):
                return float(r.get("outstandingBalance") or 0)
        return 0.0

    def _one_product(self, query: str) -> tuple[dict[str, Any] | None, str]:
        found = self.find_products(query)
        if not found:
            return None, self.say("no_product", name=query)
        if len(found) > 1:
            for p in found[:6]:
                text = f"{p['productName']} {p.get('packagingSize') or ''}".strip()
                self.chip(text)
            return None, self.say("which_product")
        return found[0], ""

    # ── Crops ──
    def ask_crop(self, photo: bool = False) -> str:
        self.state["waiting"] = "crop"
        for c in self.heard.crops or MAIN_CROPS[:7]:
            self.chip(self.crop_name(c))
        if photo:
            self.chip(label("chip_not_crop", self.lang))
        self.asked = self.say("ask_which" if self.heard.crops else "ask_crop_photo" if photo else "ask_crop")
        return self.asked

    def ask_problem(self, crop: str, photo: bool = False, kind: str | None = None, word: str = "", options: list[str] | None = None) -> str:
        """Buttons describe what can be SEEN on the plant, so the user does not need to know a disease name."""
        if kind == "tela" and crop not in TWO_TELA and not options:
            return self.check(crop, "Aphid")
        self.state.update(crop=crop, waiting="problem", problem=None, kind=None, pending=None)
        if word:
            self.state["word"] = word
        if not options:
            options = BY_KIND[kind].get(crop, BY_KIND[kind][""]) if kind in BY_KIND else COMMON_PROBLEMS.get(crop, OTHER_CROPS)
        for p in options:
            self.chip(self.problem_name(p))
        crop_l = self.crop_name(crop)
        if kind in BY_KIND:
            self.asked = self.say(f"ask_{kind}", crop=crop_l)
        elif word:
            self.asked = self.say("ask_unknown", word=word, crop=crop_l)
            self.not_known = word
        else:
            self.asked = self.say("ask_problem_photo" if photo else "ask_problem", crop=crop_l)
        return self.asked

    def check(self, crop: str, problem: str, word: str = "", photo: bool = False) -> str:
        """Says back what we understood and waits for yes or no. No medicine on this card."""
        group = problem_group(problem)
        if group in ("unknown", "healthy"):
            return self.ask_problem(crop, word=word)
        crop_known = self.state.get("crop") == crop or (self.heard.crop == crop and self.heard.crop_sure)
        self.state.update(pending={"crop": crop, "problem": problem}, waiting="confirm", word=word or None)
        self.cards.append({"type": "check", "lang": self.lang, "crop": self.crop_name(crop), "problem": self.problem_name(problem),
                           "word": word, "sign": brief(problem, self.lang)["sign"]})
        self.chip(label("chip_yes", self.lang))
        self.chip(label("chip_no", self.lang))
        if not crop_known:
            self.chip(label("chip_other_crop", self.lang))
        self.asked = self.say("check_photo" if photo else "check")
        return self.asked

    def treat(self, crop: str, problem: str, area_value: float | None = None, area_unit: str | None = None) -> str:
        """The gate in front of every medicine. crop and problem are what the rules or Gemini BELIEVE the user means.

        They pass only when the user's own words say the same, or when it was already settled earlier in this
        chat and the new message brings no unknown word. In every other case the user is asked.
        """
        h, state = self.heard, self.state
        problem = on_this_crop(crop, problem)
        settled = state.get("crop") == crop and state.get("problem") == problem
        if h.crops and len(h.crops) > 1:
            return self.ask_crop()
        if h.crop and h.crop_sure and h.crop != crop:
            self.heard.crops = [h.crop, crop]
            return self.ask_crop()
        if h.problems:
            return self.ask_problem(crop, options=h.problems)
        if h.kind and not h.problem:
            return self.ask_problem(crop, kind=h.kind)

        crop_ok = (h.crop == crop and h.crop_sure) or (not h.crop and state.get("crop") == crop)
        if h.problem and h.problem_sure:
            said = on_this_crop(crop, h.problem)
            if problem_group(said) != problem_group(problem) and {problem_group(said), problem_group(problem)} != {"borer", "chewing"}:
                return self.ask_problem(crop, options=[said, problem])
            problem, problem_ok = said, not h.unsure and lives_on(crop, said)  # the user's own word is more exact than the model's
        else:
            problem_ok = not h.problem and not h.unknown and settled
        if crop_ok and problem_ok:
            return self.treatment(crop, problem, area_value, area_unit)
        return self.check(crop, problem, word="" if h.problem else h.unknown)

    def answer_check(self, yes: bool) -> str:
        pending = self.state.get("pending") or {}
        crop, problem = str(pending.get("crop") or ""), str(pending.get("problem") or "")
        self.state["pending"] = None
        self.settled = "yes" if yes else "no"
        if not crop or not problem:
            return self.ask_crop()
        return self.treatment(crop, problem) if yes else self.ask_problem(crop)

    def treatment(self, crop: str, problem: str, area_value: float | None = None, area_unit: str | None = None) -> str:
        """Adds the medicine card. Call only through treat(), answer_check() or a sure photo."""
        group = problem_group(problem)
        crop_l, problem_l = self.crop_name(crop), self.problem_name(problem)
        if group == "healthy":
            return self.say("healthy", crop=crop_l)
        if group == "unknown":
            return self.say("unknown_problem")
        if self.state.get("word"):
            self.learned = {"phrase": str(self.state["word"]), "problem": problem}

        area_known = bool(area_value or self.state.get("area_value"))
        value = float(area_value or self.state.get("area_value") or 1)
        unit = area_unit if area_value and area_unit in ACRES_PER_UNIT else self.state.get("area_unit") or "killa"
        if not 0 < value <= 100_000:
            value = 1.0
        told = self.state.get("told") == [crop, problem, self.lang]  # "5 killa" after the first answer: no need to read it all again
        self.state.update(told=[crop, problem, self.lang])
        self.state.update(crop=crop, problem=problem, waiting=None if area_known else "area", pending=None, word=None, kind=None)
        if area_known:
            self.state.update(area_value=value, area_unit=unit)

        info = GROUPS[group]
        found = find_medicines(crop, problem, self.inventory, value, unit)
        best = found[0] if found else None
        notes = []
        if best:
            self.state["product"] = best["inventory_id"]
            if not best["crop_ok"]:
                notes.append(self.say("crop_not_listed", crop=crop_l))
            if not best["dose"]:
                notes.append(self.say("no_dose"))
            elif best["dose"]["packs"] and best["dose"]["packs"] > best["stock"]:
                notes.append(self.say("short_stock", need=best["dose"]["packs"], have=f"{best['stock']:g}"))
        days = best["phi"] if best else info["phi"]
        self.cards.append({
            "type": "treatment", "lang": self.lang, "crop": crop_l, "problem": problem_l,
            "brief": None if told else brief(problem, self.lang), "how": info["how"][self.lang],
            "warning": self.say("warning_phi", days=days) if days else self.say("warning"),
            "area": {"value": value, "unit": unit, "known": area_known},
            "medicine": best, "others": found[1:4], "market": [] if best else market_options(problem), "notes": notes,
        })
        if not area_known:
            for n in (1, 2, 5, 10):
                self.chip(f"{n} killa" if self.lang != "ur" else f"{n} کلہ")
        self.treated = self.say(("treat_again" if told else "treat_ok") if best else "treat_none", crop=crop_l, problem=problem_l)
        return self.treated

    # ── Looking things up ──
    def stock(self, query: str = "", only: str = "") -> str:
        rows = [i for i in self.inventory if i.get("isActive", True)]
        if query:
            rows = self.find_products(query)
            if not rows:
                return self.say("no_product", name=query)
        items = []
        for i in rows:
            f = stock_flags(i)
            if (only == "low" and not f["low"]) or (only == "expiry" and not (f["expired"] or f["expiring"])):
                continue
            items.append({
                "id": str(i.get("_id") or ""), "name": i.get("productName"), "pack": i.get("packagingSize") or "", "stock": float(i.get("quantity") or 0),
                "unit": i.get("unit") or "pcs", "price": float(i.get("salePricePerUnit") or 0), "expiry": f["expiry"],
                "status": "expired" if f["expired"] else "expiring" if f["expiring"] else "low" if f["low"] else "ok",
            })
        if not items:
            return self.say({"low": "stock_low_none", "expiry": "stock_exp_none"}.get(only, "stock_none"))
        if len(items) == 1:
            self.state["product"] = items[0]["id"]
        self.cards.append({"type": "stock", "lang": self.lang, "items": items[:30], "count": len(items)})
        return self.say({"low": "stock_low", "expiry": "stock_exp"}.get(only, "stock_found"))

    def khata(self, customer: str = "") -> str:
        if customer:
            found = self.find_customers(customer)
            if not found:
                return self.say("no_customer", name=customer)
            if len(found) > 1:
                for c in found[:6]:
                    self.chip(str(c["name"]))
                return self.say("which_customer")
            c, owed = found[0], self.owed_by(found[0])
            self.state["customer"] = str(c["_id"])
            self.cards.append({"type": "khata", "lang": self.lang, "total": owed, "count": 1, "rows": [{"name": c["name"], "phone": c.get("phone") or "", "owed": owed}]})
            return self.say("khata_one", name=c["name"], owed=money(owed)) if owed > 0 else self.say("owes_nothing", name=c["name"])
        rows = [{"name": r.get("name"), "phone": r.get("phone") or "", "owed": float(r.get("outstandingBalance") or 0)} for r in self.receivables.get("customers", [])]
        if not rows:
            return self.say("khata_none")
        total = float(self.receivables.get("totalReceivable") or 0)
        self.cards.append({"type": "khata", "lang": self.lang, "total": total, "count": len(rows), "rows": rows[:20]})
        return self.say("khata_all", total=money(total))

    def summary(self) -> str:
        s = self.stats
        flags = [stock_flags(i) for i in self.inventory if i.get("isActive", True)]
        rows = [("sales", money(s.get("todaySales", 0))), ("bills", str(s.get("todaySalesCount", 0))), ("to_receive", money(s.get("totalReceivable", 0))),
                ("to_pay", money(s.get("pendingPayables", 0))), ("stock_value", money(s.get("totalStockValue", 0))),
                ("low", str(sum(f["low"] for f in flags))), ("expired", str(sum(f["expired"] for f in flags)))]
        self.cards.append({"type": "summary", "lang": self.lang, "rows": [{"label": label(k, self.lang), "value": v} for k, v in rows]})
        return self.say("summary")

    # ── Preparing work for the Confirm button ──
    def _action(self, kind: str, method: str, endpoint: str, payload: dict[str, Any], rows: list[tuple[str, str]], lines: list[dict[str, Any]] | None = None) -> str:
        self.actions.append({
            "id": uuid.uuid4().hex, "type": kind, "lang": self.lang, "title": label(f"title_{kind}", self.lang), "method": method, "endpoint": endpoint,
            "payload": payload, "lines": lines or [], "rows": [{"label": label(k, self.lang), "value": v} for k, v in rows],
        })
        self.state.update(waiting=None, draft=None)
        return self.say("confirm")

    def bill(self, items: list[dict[str, Any]], customer: str = "", mode: str = "cash", paid: float = 0, discount: float = 0) -> str:
        # Kept while we ask something, so the user does not have to type the whole bill again
        self.state["draft"] = {"items": items, "customer": customer, "mode": mode, "paid": paid, "discount": discount}
        lines, wanted = [], {}
        for n, it in enumerate(items):
            it["product"] = str(it.get("product") or "")
            product, problem = self._one_product(it["product"])
            if not product:
                self.state.update(waiting="product" if self.chips else None, draft_line=n)
                return problem
            flags, name, qty = stock_flags(product), product["productName"], it.get("quantity")
            if flags["expired"]:
                return self.say("expired_product", name=name, date=flags["expiry"])
            self.state["product"] = str(product["_id"])
            if not qty or float(qty) <= 0:
                self.state.update(waiting="quantity", draft_line=n)
                for q in (1, 2, 5, 10):
                    self.chip(str(q))
                return self.say("ask_quantity", name=name)
            wanted[str(product["_id"])] = wanted.get(str(product["_id"]), 0) + float(qty)
            if wanted[str(product["_id"])] > float(product.get("quantity") or 0):
                return self.say("stock_less", name=name, have=f"{float(product.get('quantity') or 0):g}")
            regular = float(product.get("salePricePerUnit") or 0)
            price = float(it.get("price") or 0) or regular - float(it.get("less_per_unit") or 0)
            if price != regular and not self._was_said(price, regular, float(qty)):
                self.state.update(waiting="bill_price", draft_line=n)
                it.update(price=0, less_per_unit=0)
                return self.say("ask_bill_price", name=name)
            if price <= 0:
                return self.say("bad_value" if regular > 0 else "no_price", name=name)
            # `regular` is sent only when this bill has its own price. The price in the shop stays as it is.
            lines.append({"inventory": str(product["_id"]), "name": name, "pack": product.get("packagingSize") or "", "quantity": float(qty),
                          "unit": product.get("unit") or "pcs", "price": price, "regular": regular if price != regular else None, "total": round(float(qty) * price, 2)})
        if not lines:
            return self.say("unclear")

        mode = mode if mode in ("cash", "credit", "partial", "bank_transfer") else "cash"
        subtotal = sum(line["total"] for line in lines)
        if not 0 <= float(discount or 0) <= subtotal:
            return self.say("bad_discount")
        total = round(subtotal - float(discount or 0), 2)

        buyer, buyer_name = None, ""
        if customer and clean(customer) not in ("walk-in", "walk in", "walkin", "walk-in customer", "customer", "cash"):
            found = self.find_customers(customer)
            if len(found) > 1:
                for c in found[:6]:
                    self.chip(str(c["name"]))
                self.state["waiting"] = "customer"
                return self.say("which_customer")
            buyer = found[0] if found else None
            buyer_name = str(buyer["name"]) if buyer else customer.strip()
        if mode in ("credit", "partial") and not buyer:
            # Udhaar on an unknown name would never reach anybody's khata
            self.state["waiting"] = "customer"
            for c in self.customers[:6]:
                self.chip(str(c["name"]))
            return self.say("no_customer", name=buyer_name) if buyer_name else self.say("credit_needs_customer")
        paid_now = {"credit": 0.0, "partial": float(paid or 0)}.get(mode, total)
        if not 0 <= paid_now <= total:
            return self.say("bad_value")

        rows = [("customer", buyer_name or label("walkin", self.lang)), ("payment", label(mode, self.lang))]
        if discount:
            rows.append(("discount", money(discount)))
        rows.append(("total", money(total)))
        if mode in ("credit", "partial"):
            rows += [("paid", money(paid_now))] if paid_now else []
            rows.append(("udhaar", money(total - paid_now)))
        payload = {
            "customer": str(buyer["_id"]) if buyer else None, "customerName": buyer_name or "Walk-in Customer", "customerPhone": (buyer or {}).get("phone") or "",
            "items": [{"inventory": line["inventory"], "quantity": line["quantity"], "salePricePerUnit": max(line["price"], line["regular"] or 0),
                       "discountPerUnit": round(max((line["regular"] or 0) - line["price"], 0), 2)} for line in lines],
            "discountAmount": float(discount or 0), "paymentMode": mode, "paidAmount": paid_now, "notes": "Made with AI Help",
        }
        # The same bill made again in one turn, with another price, replaces the first one
        products = {line["inventory"] for line in lines}
        self.actions = [a for a in self.actions if not (a["type"] == "sale" and a["payload"]["customerName"] == payload["customerName"]
                                                        and {line["inventory"] for line in a["lines"]} == products)]
        self.state["last_bill"] = {"items": [{"product": line["inventory"], "quantity": line["quantity"], "price": line["price"] if line["regular"] is not None else 0} for line in lines],
                                   "customer": str(buyer["_id"]) if buyer else buyer_name, "mode": mode, "paid": paid, "discount": discount}
        return self._action("sale", "POST", "/sales", payload, rows, lines)

    def _was_said(self, price: float, regular: float, quantity: float) -> bool:
        """A special price must come from the user's own numbers: the price, rupees or percent off, or a price for all pieces."""
        return any(abs(price - x) < 0.01 for n in self.said for x in (n, regular - n, regular + n, regular * (1 - n / 100), n / quantity))

    def open_bill(self, product_id: str = "") -> dict[str, Any] | None:
        """The bill on the screen that is not confirmed yet, if it has this product."""
        bill = self.state.get("last_bill")
        if not isinstance(bill, dict) or not bill.get("items"):
            return None
        return bill if not product_id or any(i["product"] == product_id for i in bill["items"]) else None

    def price_in_bill(self, product_id: str, price: float) -> str:
        """Another price in the open bill only."""
        bill = self.open_bill(product_id) or {}
        items = [{**i, "price": price} if i["product"] == product_id else dict(i) for i in bill["items"]]
        return self.bill(items, bill.get("customer") or "", bill.get("mode") or "cash", bill.get("paid") or 0, bill.get("discount") or 0)

    def payment(self, customer: str, amount: float = 0, mode: str = "cash") -> str:
        found = self.find_customers(customer)
        if len(found) != 1:
            for c in (found or [])[:6]:
                self.chip(str(c["name"]))
            return self.say("which_customer") if found or not customer else self.say("no_customer", name=customer)
        c, owed = found[0], self.owed_by(found[0])
        self.state["customer"] = str(c["_id"])
        if owed <= 0:
            return self.say("owes_nothing", name=c["name"])
        if not amount or float(amount) <= 0:
            self.state["waiting"] = "amount"
            self.chip(money(owed), f"{c['name']} {owed:g} wasool")
            return self.say("ask_amount", name=c["name"])
        if float(amount) > owed:
            return self.say("owes_less", name=c["name"], owed=money(owed), amount=money(amount))
        mode = "bank_transfer" if "bank" in (mode or "") else "cash"
        rows = [("customer", str(c["name"])), ("owes_now", money(owed)), ("receiving", money(amount)), ("payment", label(mode, self.lang)), ("left", money(owed - float(amount)))]
        return self._action("payment", "POST", "/accounts/collect-payment", {"customerId": str(c["_id"]), "amount": float(amount), "mode": mode, "notes": "Made with AI Help"}, rows)

    def change_product(self, product: str, change: str, value: float = 0) -> str:
        """change: price, add or set."""
        p, problem = self._one_product(product)
        if not p:
            return problem
        self.state["product"] = str(p["_id"])
        name, unit, now = p["productName"], p.get("unit") or "pcs", float(p.get("quantity") or 0)
        value = float(value or 0)
        if change == "price":
            if value <= 0:
                self.state["waiting"] = "price"
                return self.say("ask_price", name=name)
            rows = [("product", name), ("old_price", money(p.get("salePricePerUnit"))), ("new_price", money(value))]
            return self._action("price", "PUT", f"/inventory/{p['_id']}", {"salePricePerUnit": value}, rows)
        if value < 0 or (change == "add" and value == 0):
            return self.say("bad_value")
        after = now + value if change == "add" else value
        rows = [("product", name), ("stock_now", f"{now:g} {unit}"), ("stock_new", f"{after:g} {unit}")]
        if change == "add":
            return self._action("stock", "POST", f"/inventory/{p['_id']}/stock-in", {"quantity": value, "reason": "Added with AI Help"}, rows)
        return self._action("stock", "POST", f"/inventory/{p['_id']}/adjust", {"newQuantity": value, "reason": "Corrected with AI Help"}, rows)

    def new_customer(self, name: str, phone: str = "", address: str = "") -> str:
        name = (name or "").strip()
        if len(name) < 2:
            return self.say("unclear")
        rows = [("name", name), ("phone", phone or "-"), ("address", address or "-")]
        return self._action("customer", "POST", "/customers", {"name": name, "phone": phone.strip(), "address": address.strip(), "type": "regular"}, rows)
