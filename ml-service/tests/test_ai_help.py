"""python -m pytest tests      (no internet and no Gemini key needed)"""
import base64
import io
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import agent  # noqa: E402
import photo  # noqa: E402
from agronomy_kb import DEFAULT_AGRONOMY_CATALOG, GROUPS, chemicals, find_medicines, problem_group  # noqa: E402
from language import detect_language, find_crop, find_problem, read_area  # noqa: E402
from photo import PhotoCheck  # noqa: E402
from shop import Shop  # noqa: E402
from texts import LABELS, T  # noqa: E402
from vision import vision_classifier  # noqa: E402

CATALOG = [dict(p, _id=f"p{i}", isActive=True) for i, p in enumerate(DEFAULT_AGRONOMY_CATALOG)]
CUSTOMERS = [{"_id": "c1", "name": "Muhammad Ali Khan", "phone": "03001234567"}, {"_id": "c2", "name": "Ali", "phone": ""}, {"_id": "c3", "name": "Haji Bashir", "phone": ""}]
OWED = {"totalReceivable": 5900, "customers": [{"customerId": "c1", "name": "Muhammad Ali Khan", "outstandingBalance": 5000}, {"customerId": "c2", "name": "Ali", "outstandingBalance": 900}]}


@pytest.fixture(autouse=True)
def basic_mode(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    if not vision_classifier.is_loaded:
        vision_classifier.load()


def ask(message, state=None, image=None, inventory=CATALOG, history=(), words=(), quick=False):
    shop = Shop(name="Test", inventory=inventory, customers=CUSTOMERS, receivables=OWED, state=dict(state or {}), words=list(words))
    return agent.run_turn(message, shop, list(history), image, quick=quick)


def picture(color=(60, 140, 50)):
    buf = io.BytesIO()
    Image.new("RGB", (400, 300), color).save(buf, "PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def item(name, active, **extra):
    return {"_id": name, "productName": name, "activeIngredient": active, "quantity": 20, "unit": "bottles", "packagingSize": "500ml", "salePricePerUnit": 1000, "isActive": True, **extra}


# ── Language ──
@pytest.mark.parametrize("text, crop, problem, area", [
    ("kpas pe sfed mkhi 5 kila", "Cotton", "Whitefly", (5, "killa")),
    ("kapaas pr sufaid makkhi lag gai ha", "Cotton", "Whitefly", None),
    ("کپاس پر سفید مکھی ہے 3 ایکڑ", "Cotton", "Whitefly", (3, "acre")),
    ("گندم میں پيلی كنگی آ گئی", "Wheat", "Yellow Rust", None),  # Arabic keyboard letters
    ("makai mn tane ki sundi hai do killa", "Maize", "Stem Borer", (2, "killa")),
    ("کپاس ۲۵ کنال", "Cotton", None, (25, "kanal")),
    ("aaloo pichheta jhulsa dhai killay", "Potato", "Late Blight", (2.5, "killa")),
    ("kaam kitna hai", None, None, None),
])
def test_broken_spelling(text, crop, problem, area):
    assert (find_crop(text), find_problem(text), read_area(text)) == (crop, problem, area)


def test_reply_language():
    assert detect_language("کپاس پر کیڑا ہے") == "ur"
    assert detect_language("kapas ko kya hua hai") == "roman"
    assert detect_language("which medicine is best for cotton") == "en"
    assert detect_language("5", previous="ur") == "ur"


def test_every_sentence_exists_in_three_languages():
    for table in (T, LABELS):
        assert all(set(v) == {"en", "roman", "ur"} for v in table.values())
    assert all(set(g[k]) == {"en", "roman", "ur"} for g in GROUPS.values() for k in ("what", "how"))


# ── Safe medicine ──
def test_expired_medicine_is_never_recommended():
    old = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
    assert find_medicines("Cotton", "Whitefly", [item("Polo", "Diafenthiuron 500 SC", expiryDate=old)], 1, "killa") == []


def test_insect_medicine_is_not_given_for_a_fungus():
    confidor = [i for i in CATALOG if i["productName"].startswith("Confidor")]
    for crop, problem in (("Wheat", "Leaf Blight"), ("Rice", "Leaf Blast"), ("Chili", "Leaf Spot")):
        assert find_medicines(crop, problem, confidor, 1, "killa") == []


def test_right_medicine_wins_even_with_less_stock():
    rows = [item("Copper", "Copper Oxychloride 50% WP", quantity=500), item("Nativo", "Tebuconazole 50% + Trifloxystrobin 25% WG", quantity=1, packagingSize="65g")]
    assert [m["name"] for m in find_medicines("Wheat", "Yellow Rust", rows, 10, "acre")] == ["Nativo"]


def test_dose_belongs_to_the_product_itself():
    same = find_medicines("Maize", "Fall Armyworm", [item("Proclaim", "Emamectin Benzoate 1.9% EC", packagingSize="400ml")], 1, "killa")[0]
    assert same["dose"]["total"] == "200 ml"
    other_strength = find_medicines("Maize", "Fall Armyworm", [item("Strong", "Emamectin Benzoate 5% SG")], 1, "killa")[0]
    assert other_strength["dose"] is None  # not guessed
    solid = find_medicines("Cotton", "Whitefly", [item("Ulala", "Flonicamid 50% WG", packagingSize="500ml")], 1, "killa")[0]
    assert solid["dose"]["packs"] is None  # grams cannot be counted in ml bottles


def test_every_model_class_has_a_group():
    unknown = {p["raw_label"] for p in vision_classifier.parsed_labels.values() if problem_group(p["condition"]) == "unknown"}
    assert unknown == {"Wheat___Wheat_Disease"}
    assert chemicals("Lambda-Cyhalothrin 2.5% EC") == {"lambda", "cyhalothrin"}


# ── Basic mode ──
def test_never_invents_crop_or_problem():
    for text in ("gandum ki fasal mein masla hai", "meri fasal kharab ho rahi hai", "safed makhi ka ilaj"):
        answer = ask(text)
        assert answer["cards"] == [] and answer["chips"], text


def test_answers_stay_on_the_asked_crop():
    card = ask("bhindi par safed makhi 2 killa")["cards"][0]
    assert card["crop"] == "Bhindi" and card["notes"]


def test_follow_up_keeps_the_topic():
    state = ask("kapas mein masla hai")["state"]
    state = ask("safed makhi", state)["state"]
    card = ask("10 acre", state)["cards"][0]
    assert card["medicine"]["name"] == "Polo 500 SC" and card["medicine"]["dose"]["packs"] == 4


@pytest.mark.parametrize("text, lines, customer, mode", [
    ("Confidor 20% SL ki 5 botal bech do", [("Confidor 20% SL", 5)], None, "cash"),
    ("5 confidor aur 3 polo ka bill bana do Ali ke naam udhar", [("Confidor 20% SL", 5), ("Polo 500 SC", 3)], "c2", "credit"),
    ("Nativo 75% WG 3 packets sale karo", [("Nativo 75% WG", 3)], None, "cash"),
    ("coragen 1 bottle, karate 2 bottle ka bill", [("Coragen 20% SC", 1), ("Karate 2.5% EC", 2)], None, "cash"),
    ("کنفیڈور 5 بوتل بیچ دو", [("Confidor 20% SL", 5)], None, "cash"),
])
def test_bills(text, lines, customer, mode):
    action = ask(text)["actions"][0]
    assert [(x["name"], x["quantity"]) for x in action["lines"]] == lines
    assert action["payload"]["customer"] == customer and action["payload"]["paymentMode"] == mode


def test_bill_asks_for_what_is_missing():
    answer = ask("polo bech do")
    assert answer["actions"] == [] and answer["state"]["waiting"] == "quantity"
    assert ask("4", answer["state"])["actions"][0]["lines"][0]["quantity"] == 4
    answer = ask("polo 2 udhar")
    assert answer["actions"] == []
    assert ask("Haji Bashir", answer["state"])["actions"][0]["payload"]["customer"] == "c3"


def test_price_stock_and_payments():
    assert ask("Polo 500 SC price 2800 kar do")["actions"][0]["payload"] == {"salePricePerUnit": 2800}
    assert ask("Tilt 25% EC add stock 40")["actions"][0]["payload"]["quantity"] == 40
    assert ask("Polo 500 SC ka rate kya hai")["actions"] == []
    assert ask("ali ne 500 diye")["actions"][0]["payload"]["customerId"] == "c2"
    assert ask("علی نے پانچ سو دیے")["actions"][0]["payload"]["amount"] == 500
    assert ask("ali se 5000 wasool")["actions"] == []  # owes only 900


# ── Photos ──
def test_photo_needs_the_crop_first_without_gemini():
    answer = ask("", image=picture())
    assert answer["cards"] == [] and "Kapas" in [c["label"] for c in answer["chips"]]
    assert ask("Fasal nahi hai", answer["state"], picture())["cards"] == []


def test_broken_photo_is_a_polite_answer():
    assert ask("", image="data:image/png;base64,aGVsbG8=")["reply"] == T["broken_photo"]["roman"]


@pytest.mark.parametrize("check, result", [
    ({"subject": "other_plant", "clear": True, "crop": "Mango", "problem": "Leaf Spot", "confidence": 0.99}, "other_plant"),
    ({"subject": "not_plant", "clear": True}, "not_plant"),
    ({"subject": "farm_crop", "clear": False, "crop": "Cotton"}, "bad_photo"),
    ({"subject": "farm_crop", "clear": True, "crop": ""}, "ask_crop"),
    ({"subject": "farm_crop", "clear": True, "crop": "Cotton", "problem": "Whitefly", "confidence": 0.3}, "ask_problem"),
    ({"subject": "farm_crop", "clear": True, "crop": "Cotton", "problem": "strange thing", "confidence": 0.9}, "ask_problem"),
])
def test_photo_decisions(check, result):
    assert photo.combine(PhotoCheck(**check), Image.new("RGB", (300, 300), (60, 140, 50)), None)["result"] == result


# ── Smart mode, with a scripted stand-in for Gemini ──
class FakeGemini(BaseChatModel):
    script: list = []
    photo: object = None

    @property
    def _llm_type(self):
        return "fake"

    def bind_tools(self, tools, **kwargs):
        return self

    def with_structured_output(self, schema, **kwargs):
        answer = self.photo
        return type("Structured", (), {"invoke": staticmethod(lambda messages: answer)})()

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        step = self.script.pop(0)
        if isinstance(step, Exception):
            raise step
        return ChatResult(generations=[ChatGeneration(message=step)])


@pytest.fixture
def gemini(monkeypatch):
    def use(*script, photo_answer=None):
        monkeypatch.setenv("GEMINI_API_KEY", "test")
        fake = FakeGemini(script=list(script), photo=photo_answer)
        monkeypatch.setattr(agent, "make_llm", lambda *a: fake)
    return use


def tool(name, **args):
    return AIMessage("", tool_calls=[{"name": name, "args": args, "id": name}])


def test_tree_photo_gets_no_medicine(gemini):
    gemini(photo_answer=PhotoCheck(subject="other_plant", clear=True))
    answer = ask("is ki dawai batao", image=picture())
    assert answer["reply"] == T["other_plant"]["roman"] and answer["cards"] == [] and answer["mode"] == "smart"


def test_unsure_photo_asks_before_any_medicine(gemini):
    gemini(photo_answer=PhotoCheck(subject="crop_pest", clear=True, crop="cotton", problem="whitefly", confidence=0.7))
    answer = ask("", image=picture())
    assert [c["type"] for c in answer["cards"]] == ["check"]
    assert ask("Haan, yehi hai", answer["state"])["cards"][0]["medicine"]["name"] == "Polo 500 SC"
    assert ask("Nahi", answer["state"])["cards"] == []


def test_smart_bill_has_all_products(gemini):
    gemini(tool("prepare_bill", items=[{"product": "Confidor", "quantity": 2}, {"product": "Polo", "quantity": 3}], customer="Ali"), AIMessage("**Bill** tayyar hai, Confirm dabayein."))
    answer = ask("sell 2 Confidor and 3 Polo to Ali")
    assert len(answer["actions"]) == 1 and len(answer["actions"][0]["lines"]) == 2
    assert answer["reply"] == "Bill tayyar hai, Confirm dabayein."


def test_gemini_failure_leaves_nothing_behind(gemini):
    gemini(tool("prepare_bill", items=[{"product": "Confidor", "quantity": 2}]), TimeoutError("slow"))
    answer = ask("aaj ki sale")
    assert answer["mode"] == "basic" and answer["actions"] == [] and answer["cards"][0]["type"] == "summary"


# ── Service ──
def test_service_needs_the_key(monkeypatch):
    from fastapi.testclient import TestClient

    import app as service
    client = TestClient(service.app)
    monkeypatch.delenv("AI_SERVICE_KEY", raising=False)
    assert client.post("/agent/chat", json={"message": "salam"}).status_code == 503
    monkeypatch.setenv("AI_SERVICE_KEY", "secret")
    assert client.post("/agent/chat", json={"message": "salam"}, headers={"x-service-key": "wrong"}).status_code == 403
    assert client.post("/agent/chat", json={"message": "salam"}, headers={"x-service-key": "secret"}).json()["chips"]


# ── "Ulli" (fungus) was once answered with a worm medicine ──
@pytest.mark.parametrize("text", ["chawal ki fasal meein ulli lgg gyi hai", "چاول میں اُلی لگ گئی ہے", "rice par phaphundi hai", "dhaan fungus"])
def test_fungus_is_never_answered_as_an_insect(text, gemini):
    basic = ask(text)
    assert basic["cards"] == [] and len(basic["chips"]) == 4
    gemini(tool("recommend_treatment", crop="Rice", problem="Stem Borer"), AIMessage("Virtako 1050 ka hai. Confirm daba dein."), AIMessage("x"))
    smart = ask(text)
    assert smart["cards"] == [] and len(smart["chips"]) == 4 and "Confirm" not in smart["reply"]


def test_every_suggested_problem_leads_to_a_safe_answer():
    from shop import BY_KIND
    fungus_ok = {"rust", "late_blight", "root", "leaf_fungus"}
    for kind, crops in BY_KIND.items():
        for crop, problems in crops.items():
            for problem in problems:
                if kind != "drying":  # drying can be a disease or an insect
                    assert (problem_group(problem) in fungus_ok) == (kind == "fungus"), problem
                for lang in ("en", "roman", "ur"):
                    assert find_problem(Shop(lang=lang).problem_name(problem)) == problem, (lang, problem)


def test_fungus_follow_up():
    first = ask("ulli lag gayi hai")
    second = ask("Chawal", first["state"])
    assert second["cards"] == [] and "Ankh jaise dhabbay (blast)" in [c["label"] for c in second["chips"]]
    card = ask("Ankh jaise dhabbay (blast)", second["state"])["cards"][0]
    assert card["medicine"]["name"] == "Nativo 75% WG"


def test_insect_word_is_not_cucumber():
    assert find_crop("keera lag gaya hai") is None and find_crop("kheera") == "Cucumber"
    assert ask("chawal mein keera hai")["chips"]


def test_every_button_is_understood_when_tapped():
    from language import CROPS, PROBLEMS, local_name
    for lang in ("en", "roman", "ur"):
        assert all(find_crop(local_name(CROPS, c, lang)) == c for c in CROPS), lang
        wrong = [p for p in PROBLEMS if find_problem(local_name(PROBLEMS, p, lang)) != p]
        assert wrong == [], lang


# ── The gate: no medicine unless the user's own words or his "yes" support it ──
# message -> the only (crop, problem) that may be answered at once. None: the app must ask.
MESSAGES = {
    "kpas pe sfed mkhi 5 kila": ("Cotton", "Whitefly"),
    "کپاس پر سفید مکھی ہے": ("Cotton", "Whitefly"),
    "gandum mein peeli kungi aa gyi hai": ("Wheat", "Yellow Rust"),
    "wheat has yellow rust what to spray": ("Wheat", "Yellow Rust"),
    "aloo ko pichheta jhulsa lag gya": ("Potato", "Late Blight"),
    "chawal mein gulabi sundi hai": ("Rice", "Pink Stem Borer"), "kapas mein pink sundi hai": ("Cotton", "Pink Bollworm"),
    # only "worm", a description, or a pest that does not live on this crop
    "makai mein sundi hai": None, "کپاس میں سنڈی ہے": None, "chwal ki fasal ki jadd mein koi pink sundi jesi cheez hai ?": None, "kapas par shayad safed makhi hai": None,
    "gandum mein patta lapait sundi hai": None, "aam par peeli kungi hai": None,
    "chawal mein tane ki sundi hai": ("Rice", "Stem Borer"),
    "safed makhi se kapas ke pattay peele ho gaye": ("Cotton", "Whitefly"),
    "makki ki fasal main seunkh lgg rhi hai": ("Maize", "Termite"), "ganne mein deemak lagi hai": ("Sugarcane", "Termite"), "مکئی میں سیونک لگ گئی ہے": ("Maize", "Termite"),
    "gandum ki jar gal rahi hai": ("Wheat", "Root Rot"),
    # drying is a sign, not a disease
    "makki sookh rahi hai": None, "kapas murjha gayi hai": None, "گندم سوکھ رہی ہے": None, "my maize is drying": None,
    # fungus or insect, but which one?
    "chawal ki fasal meein ulli lgg gyi hai": None, "چاول میں اُلی لگ گئی ہے": None, "kapas mein keera hai": None, "gandum fungus": None,
    # words nobody taught us
    "chawal mein tokka lag gya hai": None, "kapas ko jhooti lag gai": None, "gandum mein kanji lagi hai": None, "کپاس کو ٹوکہ لگ گیا ہے": None,
    "gannay ko ghora makhi lagi hai": None, "makai ka pauda bona reh gya": None, "rice crop has sogatella": None,
    # not said, said "not", or said two
    "kapas mein safed makhi nahi hai kuch aur hai": None, "kapas mein sundi aur safed makhi dono": None, "kapas aur gandum mein masla hai": None,
    "meri fasal kharab ho rahi hai": None, "gandum theek nahi lag rahi": None, "safed makhi ka ilaj": None, "dawai batao": None,
}


def medicine_cards(answer):
    return [(c["crop"], c["problem"]) for c in answer["cards"] if c["type"] == "treatment"]


@pytest.mark.parametrize("text", MESSAGES)
def test_a_wrong_model_can_never_show_a_wrong_medicine(text, gemini):
    from language import PROBLEMS
    names = Shop(lang=detect_language(text))
    allowed = [] if MESSAGES[text] is None else [(names.crop_name(MESSAGES[text][0]), names.problem_name(MESSAGES[text][1]))]
    basic = ask(text)
    assert medicine_cards(basic) == allowed
    assert allowed or basic["chips"], "it must ask something useful"
    for crop in {"Rice", "Cotton", ask(text)["state"].get("crop") or "Maize"}:  # the right crop with a wrong problem is the most likely mistake
        for problem in [*PROBLEMS, "Something New"]:
            gemini(tool("recommend_treatment", crop=crop, problem=problem), AIMessage("Virtako 40 g fi killa dein. Confirm daba dein."), AIMessage("ok"))
            smart = ask(text)
            assert medicine_cards(smart) in ([], allowed), (crop, problem)
            assert "Virtako" not in smart["reply"] or medicine_cards(smart), (crop, problem, smart["reply"])


def test_model_may_not_give_advice_without_a_card(gemini):
    for advice in ("Nativo 65 gram fi killa spray karein.", "Is par 200 ml dawai dalein.", "Tebuconazole best rahega."):
        gemini(AIMessage(advice))
        answer = ask("chawal ka koi masla ho to kya karun")
        assert answer["cards"] == [] and advice not in answer["reply"] and answer["chips"]


def test_old_topic_is_not_used_for_a_new_unknown_word(gemini):
    state = ask("kapas par safed makhi 5 killa")["state"]
    gemini(tool("recommend_treatment", crop="Cotton", problem="Whitefly"), AIMessage("ok"))
    answer = ask("ab isko tokka lag gya hai", state)
    assert medicine_cards(answer) == [] and answer["cards"][0]["type"] == "check" and answer["cards"][0]["word"] == "tokka"
    gemini(tool("recommend_treatment", crop="Cotton", problem="Whitefly", area_value=10), AIMessage("Yeh lein."))
    assert medicine_cards(ask("10 killa ke liye kitni", state)) == [("Kapas", "Safed makhi")]


def test_new_word_is_learned_only_after_the_user_settles_it(gemini):
    gemini(tool("recommend_treatment", crop="Rice", problem="Leaf Folder"), AIMessage("ok"))
    first = ask("chawal mein tokka lag gya hai")
    assert first["cards"][0]["type"] == "check" and first["learned"] is None
    yes = ask("Haan, yehi hai", first["state"], quick=True)
    assert yes["learned"] == {"phrase": "tokka", "problem": "Leaf Folder"} and medicine_cards(yes)
    no = ask("Nahi", first["state"], quick=True)
    assert no["learned"] is None and no["cards"] == []
    picked = ask("Tane ki sundi", no["state"], quick=True)
    assert picked["learned"] == {"phrase": "tokka", "problem": "Stem Borer"}


def test_approved_word_works_without_asking():
    words = [{"phrase": "tokka", "problem": "Leaf Folder"}]
    assert medicine_cards(ask("chawal mein tokka lag gya hai", words=words)) == [("Chawal", "Patta lapait sundi")]
    assert medicine_cards(ask("chawal mein tokka nahi hai", words=words)) == []


def test_wrong_answer_button():
    state = ask("kapas par safed makhi 5 killa")["state"]
    answer = ask("Ghalat hai", state, quick=True)
    assert answer["cards"] == [] and answer["chips"]


def test_basic_mode_asks_about_a_new_word_not_the_old_problem():
    state = ask("chawal par blast hai 2 killa")["state"]
    answer = ask("chawal mein lapaita lag gya hai", state)
    assert answer["cards"] == [] and "lapaita" in answer["reply"]


# ── The shop's own register (316 names, many of them everyday words) ──
def register(quantity=20, price=500):
    rows = json.loads((Path(__file__).resolve().parents[2] / "backend/src/data/register-products.json").read_text(encoding="utf-8"))
    return [{"_id": r["key"], "productName": f"{r['name']} ({r['urdu']})", "activeIngredient": r.get("chemical", ""), "quantity": quantity, "salePricePerUnit": price,
             "unit": "pcs", "lowStockThreshold": 10, "isActive": True} for r in rows]


@pytest.mark.parametrize("text", ["Udhar kis ne dena hai?", "udhar kis ne dena hai", "ادھار کس نے دینا ہے؟", "Sab ka udhaar dikhao"])
def test_who_has_to_pay(text):
    for stock in (CATALOG, register(), register(0, 0)):
        assert [c["type"] for c in ask(text, inventory=stock)["cards"]] == ["khata"], text


@pytest.mark.parametrize("text", sorted(MESSAGES))
def test_register_names_do_not_change_what_is_understood(text):
    with_sample, with_register = ask(text), ask(text, inventory=register())
    for key in ("crop", "problem", "waiting", "kind"):
        assert with_sample["state"].get(key) == with_register["state"].get(key), (text, key)


def test_every_register_name_finds_its_product():
    stock, wrong = register(), []
    for item in stock:
        for form in agent.name_forms(item):
            name = " ".join(form)
            if len(form[0]) < 3 or "/" in name:
                continue
            _, found = agent.product_spans(f"5 {name} ka bill banao", Shop(inventory=stock))
            if [f["query"] for f in found] != [item["_id"]]:
                wrong.append((name, [f["query"] for f in found]))
    assert not wrong, wrong


def test_register_products_without_details_are_safe():
    empty = register(0, 0)
    assert ask("kam stock dikhao", inventory=empty)["cards"] == []                     # 316 false alarms otherwise
    assert ask("kapas pe safed makhi hai", inventory=empty)["cards"][0]["medicine"] is None  # nothing on the shelf, nothing offered
    assert "qeemat" in ask("2 acephate ka bill banao", inventory=register(20, 0))["reply"]  # never a bill of Rs 0
    card = ask("kapas pe safed makhi hai", inventory=register())["cards"][0]
    assert card["medicine"]["dose"] is None and card["notes"]                          # the strength is not known, so no dose is guessed


def test_everyday_words_in_a_reply_are_not_medicines():
    shop = Shop(inventory=register())
    assert not agent.names_other_medicine("Root rot ke liye best support jaldi check karein, phir confirm karein.", "", shop)
    assert agent.names_other_medicine("Aap Buprofezin istemal karein.", "", shop)
    assert agent.names_other_medicine("Ladla istemal karein.", "", shop)


def test_shop_questions_are_not_read_as_product_names():
    stock = register()
    for text, card in (("aaj ki sale", "summary"), ("aaj ki sale batao", "summary"), ("stock dikhao", "stock"), ("آج کی سیل", "summary")):
        answer = ask(text, inventory=stock)
        assert [c["type"] for c in answer["cards"]] == [card] and not answer["actions"], text
    for word in "aaj ki sale kitni hui kis ne paise dene hain kal ka hisab batao naya customer add karo mera bill banao dukan ka maal kam hai".split():
        assert not agent.product_spans(word, Shop(inventory=stock))[1], word


def test_termite_gets_a_soil_medicine_without_a_guessed_dose():
    text = "makki ki fasal main seunkh lgg rhi hai"
    none = ask(text)["cards"][0]
    assert none["medicine"] is None and [m["name"] for m in none["market"]] == ["Chlorpyrifos", "Fipronil"]
    card = ask(text, inventory=register())["cards"][0]
    assert "Chlorpyrifos" in card["medicine"]["name"] and card["medicine"]["dose"] is None and card["notes"]
    labelled = ask(text, inventory=[item("Lab", "Chlorpyrifos 40 EC", dosePerAcreValue=1000, dosePerAcreUnit="ml")])["cards"][0]["medicine"]["dose"]
    assert labelled["packs"] == 2 and labelled["tanks"] == 0  # soil medicine: no spray tanks


def test_drying_leads_to_the_right_question():
    first = ask("makki sookh rahi hai")
    assert first["state"]["crop"] == "Maize" and any("eemak" in c["label"] for c in first["chips"]) and any("Jar gal" in c["label"] for c in first["chips"])
    chip = next(c for c in first["chips"] if "eemak" in c["label"])
    assert medicine_cards(ask(chip["send"], state=first["state"])) == [("Makai", "Deemak (seunk)")]


def test_unsure_message_gets_a_question_then_a_briefing_then_the_medicine(gemini):
    text = "chwal ki fasal ki jadd mein koi pink sundi jesi cheez hai ?"
    gemini(tool("recommend_treatment", crop="Rice", problem="Bollworm"), AIMessage("Coragen 20% SC theek rahegi, ek killa ke liye 50 ml banti hai."))
    first = ask(text)
    assert [c["type"] for c in first["cards"]] == ["check"] and first["cards"][0]["problem"] == "Gulabi tane ki sundi" and "gulabi sundi" in first["cards"][0]["sign"]
    assert "Coragen" not in str(first)
    card = ask("Haan, yehi hai", first["state"], quick=True)
    assert all(card["cards"][0]["brief"].values()) and card["cards"][0]["medicine"]
    more = ask("5 killa", card["state"], quick=True)
    assert more["cards"][0]["brief"] is None and more["cards"][0]["area"]["value"] == 5  # not the whole briefing again


def test_reply_does_not_repeat_the_card(gemini):
    gemini(tool("recommend_treatment", crop="Cotton", problem="Whitefly"), AIMessage("Polo 500 SC theek rahegi, 200 ml dalni hai, qeemat 2650 hai."))
    answer = ask("kapas par safed makhi hai")
    assert "Polo" not in answer["reply"] and "ehchan" in answer["reply"]


def test_every_problem_has_a_short_briefing_without_medicine_names():
    from briefs import HOSTS, _B, brief
    from language import CROPS, PROBLEMS
    missing = set(PROBLEMS) - set(_B) - {"Healthy", "Bollworm"}
    assert not missing and set(HOSTS) <= set(PROBLEMS) and all(c <= set(CROPS) for c in HOSTS.values())
    banned = set().union(*(chemicals(a) for g in GROUPS.values() for a in g["actives"])) - {"zinc", "boron"}
    for problem in PROBLEMS:
        if problem == "Healthy":
            continue
        for lang in ("en", "roman", "ur"):
            text = brief(problem, lang)
            assert text["sign"], (problem, lang)
            assert all(len(v.split()) <= 36 for v in text.values()), (problem, lang)
            assert not banned & set(" ".join(text.values()).lower().split()), problem
            assert bool(re.search("[\u0600-\u06FF]", text["sign"])) == (lang == "ur"), (problem, lang)


def test_the_word_bill_is_not_the_customer_bilal():
    shop = Shop(inventory=CATALOG, customers=[{"_id": "b", "name": "Bilal Farm"}, {"_id": "a", "name": "Aslam"}])
    for text in ("2 Coragen aur 1 Polo ka bill banao", "پولو کا بل بناؤ"):
        assert not agent.customers_in(text, shop), text
    for text in ("Bilal ka bill banao", "bilaal ko 2 polo udhaar do", "بلال کا بل بناؤ"):
        assert [c["_id"] for c in agent.customers_in(text, shop)] == ["b"], text


# ── A price for one customer never changes the shop price ──
RICE_SEED = [item("Chawal beej 20kg", "Rice seed", _id="rice", packagingSize="25 kg", unit="kg", quantity=100, salePricePerUnit=4000), *CATALOG]
FIRST = "Bhai ek customer Aaya Hai Abdul Rahman ke naam se to Uske Naam per Ek Bil bnao chawal ke Bij ka Panch pack aur Bil isko 3500 ki dawai Lagana per peace"
SECOND = "Bhai isko 4000 per bag ni balke 3500 ka aik bag lgana hai"


def check_special(answer, quantity=5, price=3500):
    assert [a["type"] for a in answer["actions"]] == ["sale"], answer["reply"]
    line, sent = answer["actions"][0]["lines"][0], answer["actions"][0]["payload"]
    assert (line["price"], line["regular"], line["total"]) == (price, 4000, quantity * price)
    assert sent["items"][0] == {"inventory": "rice", "quantity": quantity, "salePricePerUnit": 4000, "discountPerUnit": 4000 - price}


def rice_bill(gemini, **item_values):
    gemini(tool("prepare_bill", items=[{"product": "Chawal beej", "quantity": 5, **item_values}], customer="Abdul Rahman"), AIMessage("Bill ready hai."))
    return ask(FIRST, inventory=RICE_SEED)


def test_special_price_is_put_in_the_first_bill(gemini):
    check_special(rice_bill(gemini, price=3500))
    check_special(rice_bill(gemini, less_per_unit=500, price=3500))


def test_wrong_tool_from_gemini_changes_only_the_open_bill(gemini):
    first = rice_bill(gemini)
    for script in ([tool("prepare_product_change", product="Chawal beej", change="price", value=3500)],
                   [tool("prepare_bill", items=[{"product": "Chawal beej", "quantity": 5}], customer="Abdul Rahman"),
                    tool("prepare_product_change", product="Chawal beej", change="price", value=3500)]):
        gemini(*script, AIMessage("Qeemat badal di hai."))
        answer = ask(SECOND, first["state"], inventory=RICE_SEED)
        check_special(answer)
        assert answer["reply"] == T["bill_price_only"]["roman"] and answer["actions"][0]["payload"]["customerName"] == "Abdul Rahman"


def test_wrong_tool_without_a_bill_changes_nothing(gemini):
    gemini(tool("prepare_product_change", product="Chawal beej", change="price", value=3500), AIMessage("Qeemat badal di hai."))
    answer = ask(FIRST, inventory=RICE_SEED)
    assert answer["actions"] == [] and "nahi badli" in answer["reply"]


def test_basic_mode_keeps_the_shop_price_too():
    first = ask("5 Chawal beej 20kg ka bill banao", inventory=RICE_SEED)
    check_special(ask(SECOND, first["state"], inventory=RICE_SEED))
    assert ask("Haji Bashir ke liye Chawal beej 20kg ki price 3500 lagao", inventory=RICE_SEED)["actions"] == []


def test_shop_price_still_changes_for_everybody(gemini):
    first = rice_bill(gemini)
    gemini(tool("prepare_product_change", product="Chawal beej", change="price", value=3800), AIMessage("Check kar ke Confirm dabayein."))
    answer = ask("dukan mein chawal beej ki qeemat sab ke liye 3800 kar do", first["state"], inventory=RICE_SEED)
    assert answer["actions"][0]["payload"] == {"salePricePerUnit": 3800} and "sab ke liye" in answer["actions"][0]["title"]


def test_special_price_stays_when_the_quantity_changes(gemini):
    first = rice_bill(gemini, price=3500)
    gemini(tool("prepare_bill", items=[{"product": "Chawal beej", "quantity": 6}], customer="Abdul Rahman"), AIMessage("Bill ready hai."))
    check_special(ask("6 pack kar do", first["state"], inventory=RICE_SEED), 6)
    gemini(tool("prepare_bill", items=[{"product": "Chawal beej", "quantity": 2}], customer="Haji Bashir"), AIMessage("Bill ready hai."))
    other = ask("Haji Bashir ke 2 pack ka bill", first["state"], inventory=RICE_SEED)
    assert other["actions"][0]["lines"][0]["price"] == 4000 and other["actions"][0]["lines"][0]["regular"] is None


def test_invented_price_is_asked_again(gemini):
    gemini(tool("prepare_bill", items=[{"product": "Chawal beej", "quantity": 5, "price": 1200}], customer="Abdul Rahman"), AIMessage("Bill ready hai."))
    answer = ask("Abdul Rahman ka 5 chawal beej ka bill, thori riayat karo", inventory=RICE_SEED)
    assert answer["actions"] == [] and answer["state"]["waiting"] == "bill_price"


# ── "tela" is two insects ──
def test_plain_tela_on_cotton_is_asked_first(gemini):
    question = "Kapas mein tela hai?? Ye kya hai or iska ilaj"
    for smart in (False, True):
        if smart:
            gemini(tool("recommend_treatment", crop="cotton", problem="aphid"), AIMessage("Sust tela hai."))
        for text in (question, "کپاس میں تیلا ہے"):
            if smart and text != question:
                continue
            answer = ask(text)
            assert answer["cards"] == [] and len(answer["chips"]) == 2, text
    assert "tirchha" in answer["reply"]
    for chip, name in (("Chust tela", "Chust tela"), ("Sust tela", "Sust tela")):
        assert ask(chip, answer["state"], quick=True)["cards"][0]["problem"] == name


def test_tela_with_a_name_or_on_wheat_needs_no_question():
    assert ask("kapas mein chust tela hai")["cards"][0]["problem"] == "Chust tela"
    assert ask("kapas par sust tela")["cards"][0]["problem"] == "Sust tela"
    assert ask("gandum mein tela lag gaya hai")["cards"][0]["problem"] == "Sust tela"
    first = ask("tela lag gaya hai")
    assert first["cards"] == [] and "Kapas" in [c["label"] for c in first["chips"]]
    assert len(ask("Kapas", first["state"])["chips"]) == 2


def test_list_of_questions_gets_what_it_needs(monkeypatch):
    from version import VERSION
    assert ask("kpas pe sfed mkhi")["log"] == {"result": "answered", "answered": True, "photo": "", "word": "", "settled": "", "version": VERSION}
    assert ask("qwrt zxcv")["log"]["answered"] is False
    # A word it does not know is the most useful one for the owner to see
    log = ask("makki mein zurgoo hai")["log"]
    assert log["answered"] is False and log["word"] == "zurgoo"
    seen = ask("cotton", image=picture())["log"]
    assert "Photo model: Cotton" in seen["photo"] and "Result:" in seen["photo"]
    # With Gemini: both opinions are written down, and the answer is the same as before
    monkeypatch.setenv("GEMINI_API_KEY", "fake")
    monkeypatch.setattr(agent, "make_llm", lambda *a: None)
    monkeypatch.setattr(photo, "ask_gemini", lambda *a: PhotoCheck(subject="other_plant", clear=True, confidence=0.9))
    answer = ask("", image=picture())
    assert answer["log"]["photo"] == "Gemini: other_plant 90%. Result: other_plant" and not answer["cards"]
    monkeypatch.setattr(photo, "ask_gemini", lambda *a: PhotoCheck(subject="farm_crop", clear=True, crop="Cotton", problem="Whitefly", confidence=0.95))
    said = ask("", image=picture())["log"]["photo"]
    assert said.startswith("Gemini: farm_crop, Cotton, Whitefly 95%. Photo model: Cotton, ") and said.endswith("Result: problem")


# ── The result of each turn. What Gemini WRITES is the same everywhere here, so only what happened can decide. ──
SAME_WORDS = "Main sirf dukaan aur fasal ke kaam mein madad karta hoon?"
GUESS = {"crop": "Maize", "problem": "Fall Armyworm"}
RESULTS = [  # message, the tools Gemini calls, result, word
    ("kapas pe safed makhi hai", [("recommend_treatment", {"crop": "Cotton", "problem": "Whitefly"})], "answered", ""),
    ("کپاس پر سفید مکھی ہے", [("recommend_treatment", {"crop": "Cotton", "problem": "Whitefly"})], "answered", ""),
    ("cotton has whitefly", [("recommend_treatment", {"crop": "Cotton", "problem": "Whitefly"})], "answered", ""),
    ("aaj ki sale", [("show_today", {})], "answered", ""),
    ("2 Polo ka bill", [("prepare_bill", {"items": [{"product": "Polo", "quantity": 2}]})], "answered", ""),
    ("salam bhai", [], "answered", ""), ("سلام", [], "answered", ""), ("hello", [], "answered", ""),
    ("makki mein zurgoo hai", [("recommend_treatment", GUESS)], "guessed", "zurgoo"),
    ("مکئی میں زرگو ہے", [("recommend_treatment", GUESS)], "guessed", "زرگو"),
    ("maize has zurgoo", [("recommend_treatment", GUESS)], "guessed", "zurgoo"),
    ("meri fasal kharab hai", [("ask_which_crop", {})], "asked", ""),
    ("میری فصل خراب ہے", [("ask_which_crop", {})], "asked", ""),
    ("my crop is bad", [("ask_which_crop", {})], "asked", ""),
    ("kapas par shayad safed makhi hai", [("recommend_treatment", {"crop": "Cotton", "problem": "Whitefly"})], "asked", ""),
    ("Polo ka bill", [("prepare_bill", {"items": [{"product": "Polo"}]})], "asked", ""),
    ("Polo ki price badlo", [("prepare_product_change", {"product": "Polo", "change": "price"})], "asked", ""),
    ("Ali ko 5 Polo do", [], "asked", ""),  # about the shop, but Gemini only talked
    ("test qwrt zxcv", [], "refused", ""), ("ٹیسٹ قوطش زغفص", [], "refused", ""), ("what is the capital of france", [], "refused", ""), ("cricket ka score batao", [], "refused", ""),
    ("makki mein zurgoo hai", [("ask_which_problem", {"crop": "Maize"})], "no_answer", "zurgoo"),
    ("مکئی میں زرگو ہے", [("ask_which_problem", {"crop": "Maize"})], "no_answer", "زرگو"),
    ("maize has zurgoo", [("ask_which_problem", {"crop": "Maize"})], "no_answer", "zurgoo"),
]


@pytest.mark.parametrize("text, calls, result, word", RESULTS)
def test_result_comes_from_what_happened(text, calls, result, word, gemini):
    gemini(*[tool(name, **args) for name, args in calls], AIMessage(SAME_WORDS))
    answer = ask(text)
    assert answer["mode"] == "smart" and (answer["log"]["result"], answer["log"]["word"]) == (result, word)
    assert answer["log"]["answered"] == (result not in ("no_answer", "refused"))


def test_result_without_gemini():
    for text, result in (("kapas pe safed makhi hai", "answered"), ("aaj ki sale", "answered"), ("salam", "answered"), ("meri fasal kharab hai", "asked"), ("2 polo aur 1 bechna", "answered"),
                         ("makki mein zurgoo hai", "no_answer"), ("qwrt zxcv", "no_answer"), ("مکئی میں زرگو ہے", "no_answer")):
        assert ask(text)["log"]["result"] == result, text
    assert ask("", image="data:image/png;base64,AAAA")["log"]["result"] == "no_answer"


def test_yes_or_no_to_a_guess_is_written_down(gemini):
    for text, yes, no in (("makki mein zurgoo hai", "Haan, yehi hai", "Nahi"), ("مکئی میں زرگو ہے", "ہاں، یہی ہے", "نہیں"), ("maize has zurgoo", "Yes, this", "No")):
        gemini(tool("recommend_treatment", **GUESS), AIMessage("ok"))
        first = ask(text)
        assert first["log"]["settled"] == ""
        assert (ask(yes, first["state"], quick=True)["log"]["settled"], ask(no, first["state"], quick=True)["log"]["settled"]) == ("yes", "no")


def test_failed_try_does_not_decide_the_result(gemini, monkeypatch):
    monkeypatch.setattr(agent, "model_names", lambda: ["one", "two"])
    gemini(tool("show_today"), TimeoutError("slow"), AIMessage("Paris."))
    assert ask("what is the capital of france")["log"]["result"] == "refused"
    monkeypatch.setattr(agent, "basic_turn", lambda *a: 1 / 0)  # the list may never cost the user his answer
    gemini(AIMessage("Paris."))
    assert ask("what is the capital of france")["reply"] == "Paris."


def test_health_shows_the_version(monkeypatch):
    import importlib

    from fastapi.testclient import TestClient

    import app as service
    import version
    assert TestClient(service.app).get("/health").json()["version"] == version.VERSION
    monkeypatch.setenv("RENDER_GIT_COMMIT", "06e025678918be9dadbc")
    assert importlib.reload(version).VERSION.endswith("-06e0256")
    monkeypatch.delenv("RENDER_GIT_COMMIT")
    assert "-" not in importlib.reload(version).VERSION
