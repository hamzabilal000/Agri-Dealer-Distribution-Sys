"""Understands what the shop user typed: English, Urdu script, or Roman Urdu with any spelling.

Used by the basic mode (when Gemini is off or down) and to choose the reply language.
"""
from __future__ import annotations

import re
import unicodedata

from functools import lru_cache
from typing import NamedTuple

from rapidfuzz import fuzz

# ── Crops and problems, with the names people really use ────────────────────
CROPS: dict[str, dict[str, object]] = {
    "Cotton": {"roman": "kapas", "ur": "کپاس", "alias": ["cotton", "kapas", "kappas", "phutti", "narma", "کپاس", "پھٹی"]},
    "Wheat": {"roman": "gandum", "ur": "گندم", "alias": ["wheat", "gandum", "kanak", "گندم", "کنک"]},
    "Rice": {"roman": "chawal", "ur": "چاول", "alias": ["rice", "paddy", "chawal", "dhaan", "dhan", "munji", "چاول", "دھان", "مونجی"]},
    "Maize": {"roman": "makai", "ur": "مکئی", "alias": ["maize", "corn", "makai", "makki", "مکئی"]},
    "Sugarcane": {"roman": "ganna", "ur": "گنا", "alias": ["sugarcane", "ganna", "ganne", "gannay", "kamad", "گنا", "کماد"]},
    "Chili": {"roman": "mirch", "ur": "مرچ", "alias": ["chili", "chilli", "mirch", "mirchi", "mirchein", "مرچ"]},
    "Tomato": {"roman": "tamatar", "ur": "ٹماٹر", "alias": ["tomato", "tamatar", "timatar", "ٹماٹر"]},
    "Potato": {"roman": "aloo", "ur": "آلو", "alias": ["potato", "aloo", "alu", "آلو"]},
    "Onion": {"roman": "pyaz", "ur": "پیاز", "alias": ["onion", "pyaz", "piyaz", "پیاز"]},
    "Mango": {"roman": "aam", "ur": "آم", "alias": ["mango", "aam", "آم"]},
    "Citrus": {"roman": "kinnow / malta", "ur": "کینو / مالٹا", "alias": ["citrus", "kinnow", "kinu", "malta", "lemon", "nimbu", "orange", "کینو", "مالٹا", "لیموں"]},
    "Banana": {"roman": "kela", "ur": "کیلا", "alias": ["banana", "kela", "کیلا"]},
    "Apple": {"roman": "saib", "ur": "سیب", "alias": ["apple", "saib", "seb", "سیب"]},
    "Cauliflower": {"roman": "phool gobi", "ur": "پھول گوبھی", "alias": ["cauliflower", "gobi", "gobhi", "phool gobi", "گوبھی"]},
    "Radish": {"roman": "mooli", "ur": "مولی", "alias": ["radish", "mooli", "muli", "مولی"]},
    "Groundnut": {"roman": "moongphali", "ur": "مونگ پھلی", "alias": ["groundnut", "peanut", "moongphali", "mungphali", "مونگ پھلی"]},
    "Grape": {"roman": "angoor", "ur": "انگور", "alias": ["grape", "grapes", "angoor", "انگور"]},
    "Peach": {"roman": "aadu", "ur": "آڑو", "alias": ["peach", "aadu", "aaru", "آڑو"]},
    "Strawberry": {"roman": "strawberry", "ur": "اسٹرابیری", "alias": ["strawberry", "اسٹرابیری"]},
    "Squash": {"roman": "kaddu", "ur": "کدو", "alias": ["squash", "pumpkin", "kaddu", "کدو"]},
    "Soybean": {"roman": "soybean", "ur": "سویابین", "alias": ["soybean", "soya", "سویابین"]},
    "Bell Pepper": {"roman": "shimla mirch", "ur": "شملہ مرچ", "alias": ["bell pepper", "capsicum", "shimla mirch", "شملہ مرچ"]},
    "Okra": {"roman": "bhindi", "ur": "بھنڈی", "alias": ["okra", "bhindi", "ladyfinger", "بھنڈی"]},
    "Eggplant": {"roman": "baingan", "ur": "بینگن", "alias": ["eggplant", "brinjal", "baingan", "bengan", "بینگن"]},
    "Cucumber": {"roman": "kheera", "ur": "کھیرا", "alias": ["cucumber", "kheera", "کھیرا"]},
    "Bitter Gourd": {"roman": "karela", "ur": "کریلا", "alias": ["bitter gourd", "karela", "کریلا"]},
    "Spinach": {"roman": "palak", "ur": "پالک", "alias": ["spinach", "palak", "پالک"]},
    "Mustard": {"roman": "sarson", "ur": "سرسوں", "alias": ["mustard", "sarson", "canola", "raya", "سرسوں"]},
    "Garlic": {"roman": "lehsan", "ur": "لہسن", "alias": ["garlic", "lehsan", "lahsan", "لہسن"]},
    "Chickpea": {"roman": "chana", "ur": "چنا", "alias": ["chickpea", "chana", "چنا"]},
    "Mung Bean": {"roman": "moong", "ur": "مونگ", "alias": ["mung bean", "moong", "mung", "مونگ"]},
    "Watermelon": {"roman": "tarbooz", "ur": "تربوز", "alias": ["watermelon", "tarbooz", "تربوز"]},
    "Melon": {"roman": "kharbooza", "ur": "خربوزہ", "alias": ["melon", "kharbooza", "خربوزہ"]},
    "Guava": {"roman": "amrood", "ur": "امرود", "alias": ["guava", "amrood", "امرود"]},
    "Berseem": {"roman": "barseem", "ur": "برسیم", "alias": ["berseem", "barseem", "برسیم"]},
}

PROBLEMS: dict[str, dict[str, object]] = {
    "Whitefly": {"roman": "safed makhi", "ur": "سفید مکھی", "alias": ["whitefly", "white fly", "safed makhi", "sufaid makhi", "chitti makhi", "سفید مکھی"]},
    "Aphid": {"roman": "sust tela", "ur": "سست تیلا", "alias": ["aphid", "aphids", "sust tela", "kala tela", "سست تیلا", "کالا تیلا"]},
    "Jassid": {"roman": "chust tela", "ur": "چست تیلا", "alias": ["jassid", "hara tela", "chust tela", "سبز تیلا", "ہرا تیلا", "چست تیلا"]},
    "Thrips": {"roman": "thrips", "ur": "تھرپس", "alias": ["thrips", "thrip", "تھرپس"]},
    "Mealybug": {"roman": "mealybug", "ur": "ملی بگ", "alias": ["mealybug", "mealy bug", "gadheri", "گدھیڑی", "ملی بگ"]},
    "Pink Bollworm": {"roman": "gulabi sundi", "ur": "گلابی سنڈی", "alias": ["pink bollworm", "gulabi sundi", "pink sundi", "pink worm", "pink keera", "gulabi keera", "گلابی سنڈی", "گلابی کیڑا",
                      "پنک سنڈی"]},
    "American Bollworm": {"roman": "amreeki sundi", "ur": "امریکن سنڈی", "alias": ["american bollworm", "amreeki sundi", "american sundi", "امریکن سنڈی"]},
    "Fall Armyworm": {"roman": "lashkari sundi (armyworm)", "ur": "لشکری سنڈی", "alias": ["fall armyworm", "armyworm", "army worm", "fauji sundi", "lashkari sundi", "لشکری سنڈی"]},
    "Stem Borer": {"roman": "tane ki sundi", "ur": "تنے کی سنڈی", "alias": ["stem borer", "borer", "tane ki sundi", "tana chhedak", "tana sundi", "tna sundi", "gobh ki sundi", "تنے کی سنڈی"]},
    "Pink Stem Borer": {"roman": "gulabi tane ki sundi", "ur": "گلابی تنے کی سنڈی", "alias": ["pink stem borer", "pink borer", "gulabi tane ki sundi", "tane ki gulabi sundi", "گلابی تنے کی سنڈی"]},
    "Bollworm": {"roman": "phal ki sundi", "ur": "پھل کی سنڈی", "alias": ["bollworm", "phal ki sundi", "tinday ki sundi", "پھل کی سنڈی"]},
    "Termite": {"roman": "deemak (seunk)", "ur": "دیمک (سیونک)", "alias": ["termite", "termites", "white ant", "white ants", "deemak", "dimak", "demak", "seunk", "seunkh", "siunk", "seonk",
                "seonkh", "sionk", "syunk", "seenk", "deemak lagi", "دیمک", "سیونک", "سیونکھ", "سینک"]},
    "Mite": {"roman": "jooen (mites)", "ur": "جوئیں", "alias": ["mite", "mites", "spider mites", "jooen", "جوئیں"]},
    "Yellow Rust": {"roman": "peeli kungi", "ur": "پیلی کنگی", "alias": ["yellow rust", "peeli kungi", "pila zung", "peela zang", "stripe rust", "پیلی کنگی"]},
    "Brown Rust": {"roman": "bhoori kungi", "ur": "بھوری کنگی", "alias": ["brown rust", "leaf rust", "bhoori kungi", "bhura zung", "بھوری کنگی"]},
    "Rust": {"roman": "kungi", "ur": "کنگی", "alias": ["rust", "kungi", "zung", "zang", "کنگی", "زنگ"]},
    "Leaf Curl Virus": {"roman": "patta maror virus", "ur": "پتہ مروڑ وائرس", "alias": ["leaf curl virus", "leaf curl", "patta maror", "patay maror", "maror", "clcv", "پتہ مروڑ"]},
    "Late Blight": {"roman": "pichheta jhulsao", "ur": "پچھیتا جھلساؤ", "alias": ["late blight", "pichheta jhulsa", "pichheta jhulsao", "پچھیتا جھلساؤ"]},
    "Early Blight": {"roman": "ageta jhulsao", "ur": "اگیتا جھلساؤ", "alias": ["early blight", "ageta jhulsa", "ageta jhulsao", "اگیتا جھلساؤ"]},
    "Bacterial Leaf Blight": {"roman": "jarasimi jhulsao", "ur": "جراثیمی جھلساؤ", "alias": ["bacterial leaf blight", "bacterial blight", "jarasimi jhulsao", "جراثیمی جھلساؤ"]},
    "Sheath Blight": {"roman": "tanay par dhabbay (sheath blight)", "ur": "تنے پر دھبے (شیتھ بلائٹ)", "alias": ["sheath blight", "tanay par dhabbay", "tane par dhabbe", "تنے پر دھبے", "شیتھ بلائٹ"]},
    "Brown Spot": {"roman": "bhooray dhabbay (brown spot)", "ur": "بھورے دھبے (براؤن سپاٹ)", "alias": ["brown spot", "bhooray dhabbay", "bhure dhabbe", "بھورے دھبے", "براؤن سپاٹ"]},
    "False Smut": {"roman": "peelay golay daanon par (false smut)", "ur": "دانوں پر پیلے گولے (فالس سمٹ)", "alias": ["false smut", "peelay golay", "haldi rog", "پیلے گولے", "فالس سمٹ"]},
    "Leaf Folder": {"roman": "patta lapait sundi", "ur": "پتہ لپیٹ سنڈی", "alias": ["leaf folder", "leaf roller", "patta lapait sundi", "patta lapait", "پتہ لپیٹ سنڈی", "پتہ لپیٹ"]},
    "Leaf Blast": {"roman": "ankh jaise dhabbay (blast)", "ur": "آنکھ جیسے دھبے (بلاسٹ)", "alias": ["ankh jaise dhabbay", "aankh jaise dhabbe", "آنکھ جیسے دھبے", "blast", "leaf blast", "neck blast", "rice blast", "بلاسٹ"]},
    "Downy Mildew": {"roman": "rooeen daar phaphoondi", "ur": "روئیں دار پھپھوندی", "alias": ["downy mildew", "روئیں دار پھپھوندی"]},
    "Powdery Mildew": {"roman": "safoofi phaphoondi", "ur": "سفوفی پھپھوندی", "alias": ["powdery mildew", "safoofi phaphoondi", "سفوفی پھپھوندی"]},
    "Leaf Spot": {"roman": "pattay ke dhabbay", "ur": "پتوں کے دھبے", "alias": ["leaf spot", "leaf spots", "spots", "dhabbay", "dhabbe", "daagh", "دھبے", "داغ"]},
    "Root Rot": {"roman": "jar galna / sookha", "ur": "جڑ کا گلاؤ / سوکھا", "alias": ["root rot", "wilt", "damping off", "jar galna", "jar gal", "sokha", "sokra", "ukhera", "جڑ گل"]},
    "Red Rot": {"roman": "ratta rog", "ur": "رتہ روگ", "alias": ["red rot", "ratta rog", "رتہ روگ"]},
    "Smut": {"roman": "kangiari", "ur": "کانگیاری", "alias": ["smut", "flag smut", "kangiari", "کانگیاری"]},
    "Canker": {"roman": "canker (kohr)", "ur": "کینکر (کوڑھ)", "alias": ["canker", "kohr", "کینکر"]},
    "Anthracnose": {"roman": "anthracnose", "ur": "اینتھراکنوز", "alias": ["anthracnose", "اینتھراکنوز"]},
    "Yellowing": {"roman": "peelapan", "ur": "پیلا پن", "alias": ["yellowing", "peela", "peeli", "peele", "peelay", "pila", "pili", "pilay", "peelapan", "zard", "پیلا", "پیلی", "پیلے", "زرد"]},
    "Healthy": {"roman": "sehatmand", "ur": "صحت مند", "alias": ["healthy", "sehatmand", "صحت مند"]},
}

# The names we show on buttons must always be understood when they come back
for _table in (CROPS, PROBLEMS):
    for _info in _table.values():
        _info["alias"] = list(dict.fromkeys([*_info["alias"], _info["roman"], _info["ur"]]))  # type: ignore[misc]

# Words that say only "a fungus" or "an insect". Which one it is decides the medicine, so we ask.
KINDS: dict[str, list[str]] = {
    # "tela" is two insects: sust tela (aphid) and chust tela (jassid)
    "tela": ["tela", "taila", "telay", "تیلا", "تیلے"],
    "fungus": ["ulli", "uli", "ully", "phaphoondi", "phaphundi", "phaphoond", "phapoondi", "fungus", "fungal", "fangas", "fangus", "mold", "mould",
               "اُلی", "الی", "اولی", "پھپھوندی", "پھپھوند", "پھپھوندی", "فنگس"],
    "insect": ["keera", "keeray", "keere", "keray", "kera", "kira", "kiray", "keeron", "makora", "makoray", "insect", "insects", "pest", "کیڑا", "کیڑے", "کیڑوں", "مکوڑا"],
    # There are many worms, and each one is a different problem
    "worm": ["sundi", "sundiyan", "sundian", "sundiyaan", "soondi", "caterpillar", "caterpillars", "worm", "worms", "larva", "larvae", "سنڈی", "سنڈیاں", "سونڈی"],
    # A drying plant can be root rot, termite, a borer or thirst. Each needs something else.
    "drying": ["sookh", "sukh", "sookha", "sukha", "sookhi", "sukhi", "sookhna", "sookhne", "murjha", "murjhana", "murjhaya", "murjhai", "drying", "dried", "wilting",
               "سوکھ", "سوکھا", "سوکھی", "سوکھنے", "مرجھا", "مرجھانا", "مرجھائی"],
}

# Common spelling differences that the fuzzy match would treat as different words
_URDU_FIX = str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک", "ه": "ہ", "ة": "ہ", "أ": "ا", "إ": "ا", "ٱ": "ا", "ؤ": "و", "ۓ": "ے"})
_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def clean(text: str) -> str:
    text = unicodedata.normalize("NFKC", text or "").translate(_DIGITS).translate(_URDU_FIX).lower()
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = re.sub(r"(?<=\d),(?=\d{2,3}\b)", "", text)                 # 1,500 -> 1500
    text = re.sub(r"([a-z])\1{2,}", r"\1\1", text)                    # kapaaaas -> kapaas
    text = re.sub(r"(\d)([^\W\d_])", r"\1 \2", text)                  # 5killa -> 5 killa
    text = re.sub(r"[^\w\s.%/-]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _sound(word: str) -> str:
    """Rough sound of a Roman Urdu word, so sufaid / safed / sfed all match."""
    if not re.fullmatch(r"[a-z ]+", word):
        return word
    for a, b in (("kh", "k"), ("gh", "g"), ("ph", "f"), ("bh", "b"), ("dh", "d"), ("th", "t"), ("jh", "j"), ("ch", "c"),
                 ("sh", "s"), ("q", "k"), ("w", "v"), ("z", "s"), ("x", "ks"), ("y", "")):
        word = word.replace(a, b)
    first = word[:1]
    word = first + re.sub(r"[aeiouh]", "", word[1:])
    return re.sub(r"(.)\1+", r"\1", word)


def similar(a: str, b: str) -> float:
    """0-100. Exact is 100. Short words must be nearly exact, because aam / kaam are different things."""
    if a == b:
        return 100
    if min(len(a), len(b)) < 4 or abs(len(a) - len(b)) > 3:
        return 0
    score = fuzz.ratio(a, b)
    sa, sb = _sound(a), _sound(b)
    if len(sa.replace(" ", "")) >= 3 and sa == sb:
        score = max(score, 92)
    return score


_URDU_SOUND = {"ب": "b", "پ": "p", "ت": "t", "ٹ": "t", "ط": "t", "ث": "s", "س": "s", "ص": "s", "ش": "s", "ج": "j", "چ": "c", "ح": "h", "خ": "k", "د": "d", "ڈ": "d",
               "ذ": "s", "ز": "s", "ض": "s", "ظ": "s", "ژ": "s", "ر": "r", "ڑ": "r", "غ": "g", "گ": "g", "ف": "f", "ق": "k", "ک": "k", "ل": "l", "م": "m", "ن": "n"}


def _name_sound(word: str) -> str:
    """Consonants of a name in either script: کنفیڈور and Confidor both give knfdr."""
    if re.search(r"[\u0600-\u06FF]", word):
        out = "".join(_URDU_SOUND.get(ch, "") for ch in word if ch != "ح")
    else:
        out = _sound(re.sub(r"c(?!h)", "k", word))
        out = re.sub(r"[aeiouhv]", "", out)
    return re.sub(r"(.)\1+", r"\1", out)


def _name_letters(word: str) -> str:
    """Consonants with a repeated sound kept: بلال and Bilal both give bll, but بل (bill) gives bl."""
    if re.search(r"[\u0600-\u06FF]", word):
        return "".join(_URDU_SOUND.get(ch, "") for ch in word if ch != "ح")
    return re.sub(r"[aeiouhvwy]", "", re.sub(r"(.)\1+", r"\1", word))


@lru_cache(maxsize=100_000)
def same_name(a: str, b: str) -> float:
    """Like similar(), and also matches a product or person written in Urdu script."""
    score = similar(a, b)
    if score < 84 and bool(re.search(r"[\u0600-\u06FF]", a)) != bool(re.search(r"[\u0600-\u06FF]", b)):
        sa, sb = _name_sound(a), _name_sound(b)
        if sa and sa == sb and (len(sa) >= 3 or max(len(a), len(b)) <= 4):
            return 90
        la, lb = _name_letters(a), _name_letters(b)
        if len(la) >= 3 and la == lb:
            return 90
    return score


class Match(NamedTuple):
    name: str
    score: float
    start: int
    n: int


def find_all(text: str, table: dict[str, dict[str, object]], cutoff: float = 84) -> list[Match]:
    """Every name in the text. A longer name wins its words, so "gulabi sundi" is not also "sundi"."""
    words = clean(text).split()
    hits = []
    for name, info in table.items():
        for alias in info["alias"]:  # type: ignore[union-attr]
            alias = clean(alias)
            n = len(alias.split())
            for i in range(len(words) - n + 1):
                score = similar(" ".join(words[i:i + n]), alias)
                if score < 100 and n == 1 and words[i] in _COMMON | _ROMAN_HINTS | _ENGLISH_HINTS:
                    continue  # "haan" is yes, not a misspelled dhaan (rice)
                if score >= cutoff:
                    hits.append(Match(name, score, i, n))
    chosen: list[Match] = []
    for hit in sorted(hits, key=lambda m: (-m.n, -m.score)):
        if all(hit.start + hit.n <= c.start or c.start + c.n <= hit.start for c in chosen):
            chosen.append(hit)
    return chosen


def find_kind(text: str) -> str | None:
    """'fungus' or 'insect' when the text says only that, without naming the problem."""
    words = clean(text).split()
    for kind, names in KINDS.items():
        if any(similar(w, clean(n)) >= (100 if len(w) < 6 else 88) for w in words for n in names):
            return kind
    return None


_KIND_WORDS = {clean(n) for names in KINDS.values() for n in names}


def find_crop(text: str) -> str | None:
    # "keera" (insect) is one letter away from "kheera" (cucumber), so take such words out first
    found = find_all(" ".join(w for w in clean(text).split() if w not in _KIND_WORDS), CROPS)
    return found[0].name if found else None


def find_problem(text: str) -> str | None:
    found = find_all(text, PROBLEMS)
    return found[0].name if found else None


def local_name(table: dict[str, dict[str, object]], name: str, lang: str) -> str:
    info = table.get(name)
    if not info or lang == "en":
        return name
    text = str(info["ur" if lang == "ur" else "roman"])
    return text[:1].upper() + text[1:]


# ── Numbers and land ────────────────────────────────────────────────────────
NUMBER_WORDS = {
    "aadha": 0.5, "adha": 0.5, "half": 0.5, "آدھا": 0.5, "ek": 1, "aik": 1, "one": 1, "ایک": 1, "derh": 1.5, "dedh": 1.5, "ڈیڑھ": 1.5,
    "do": 2, "two": 2, "دو": 2, "dhai": 2.5, "ڈھائی": 2.5, "teen": 3, "tin": 3, "three": 3, "تین": 3, "char": 4, "chaar": 4, "four": 4, "چار": 4,
    "panch": 5, "paanch": 5, "five": 5, "پانچ": 5, "chay": 6, "che": 6, "chhe": 6, "six": 6, "چھ": 6, "saat": 7, "seven": 7, "سات": 7,
    "aath": 8, "ath": 8, "eight": 8, "آٹھ": 8, "nau": 9, "nine": 9, "نو": 9, "das": 10, "ten": 10, "دس": 10, "barah": 12, "بارہ": 12,
    "pandra": 15, "پندرہ": 15, "bees": 20, "بیس": 20, "pachees": 25, "پچیس": 25, "tees": 30, "تیس": 30, "chalis": 40, "چالیس": 40, "pachas": 50, "پچاس": 50,
}
MULTIPLIERS = {"sau": 100, "so": 100, "سو": 100, "hazar": 1000, "hazaar": 1000, "hazr": 1000, "thousand": 1000, "ہزار": 1000, "lakh": 100000, "lac": 100000, "لاکھ": 100000}
LAND = {
    "killa": ["killa", "kila", "kille", "killay", "killey", "killas", "kilay", "qilla", "qila", "qille", "qilay", "قلعہ", "کلہ", "کلے", "قلعے"],
    "acre": ["acre", "acres", "ekar", "aikar", "ایکڑ"],
    "kanal": ["kanal", "kanals", "کنال"],
    "marla": ["marla", "marlas", "marlay", "مرلہ", "مرلے"],
    "murabba": ["murabba", "murabbas", "muraba", "murabbay", "مربع", "مربعے"],
    "bigha": ["bigha", "bighas", "beegha", "بیگھہ"],
    "hectare": ["hectare", "hectares", "ہیکٹر"],
}
PACK_WORDS = ["bottle", "bottles", "botal", "botl", "bottal", "botlen", "botlein", "botlain", "packet", "packets", "pack", "packs", "bag", "bags", "bori", "borian",
              "pcs", "piece", "pieces", "dabba", "dabbay", "adad", "بوتل", "بوتلیں", "پیکٹ", "بوری", "بوریاں", "ڈبہ", "عدد"]
_LAND_WORDS = {clean(w): unit for unit, ws in LAND.items() for w in ws}
_PACK_WORDS = {clean(w) for w in PACK_WORDS}
_NUMS = {clean(k): v for k, v in NUMBER_WORDS.items()}
_MULTI = {clean(k): v for k, v in MULTIPLIERS.items()}


def _value(word: str) -> float | None:
    if re.fullmatch(r"\d+(?:\.\d+)?", word):
        return float(word)
    return _NUMS.get(word)


def read_numbers(text: str) -> list[dict[str, object]]:
    """Every number in the text and what it counts: land, packs or plain."""
    words = clean(text).split()
    found: list[dict[str, object]] = []
    i = 0
    while i < len(words):
        value = _value(words[i])
        if value is None:
            i += 1
            continue
        is_word, j = not words[i][0].isdigit(), i + 1
        while j < len(words) and words[j] in _MULTI:
            value *= _MULTI[words[j]]
            is_word = False
            j += 1
        nxt = words[j] if j < len(words) else ""
        kind = "land" if nxt in _LAND_WORDS else "pack" if nxt in _PACK_WORDS else "plain"
        # "kar do", "bana do", "bech do": here "do" means "please", not two
        if is_word and kind == "plain" and words[i] in ("do", "دو", "so", "نو", "che"):
            i += 1
            continue
        found.append({"value": value, "kind": kind, "unit": _LAND_WORDS.get(nxt, "")})
        i = j
    return found


def read_area(text: str) -> tuple[float, str] | None:
    for n in read_numbers(text):
        if n["kind"] == "land" and float(n["value"]) > 0:  # type: ignore[arg-type]
            return float(n["value"]), str(n["unit"])  # type: ignore[arg-type]
    return None


# ── Reply language ──────────────────────────────────────────────────────────
_ROMAN_HINTS = set("""hai hain ha he ho hy h ki ka ke k ko kya kia kiya kaise kese kitna kitni kitne kaun kon konsi konsa mein me main mai par pe per se say aur or
mujhe mujhay mujhko humein hamein sale sales sell bill price rate qeemat payment report hisab summary batao btao bata bta karo kro kar kr karna krna do dena dedo dikhao dikha bech becho bana banao bnao nahi nai nhi mera meri mere aap ap hum yeh ye wo woh is us abhi
aaj aj kal dawai dawa dwai spray khata udhar udhaar bacha bachi paisa paise rupay gaya gayi raha rahi rahe rha rhi rhe wala wali lag laga chahiye chaiye chahye
ne diye diya jama wasool hazar cheezein kholo naam zameen khet fasal patta pattay patte keera keeray beemari bimari ilaj salam assalam shukriya theek thik zyada kam sab sary saray masla kharab""".split())
_ENGLISH_HINTS = set("""the is are was what which how much many my your show tell give make create add sell sold today need for with and on of in to from please
who owes money customer list stock price best medicine crop has have does do can should me all any total""".split())


def detect_language(text: str, previous: str | None = None) -> str:
    """'ur' (Urdu script), 'roman' or 'en'. Keeps the previous language when the text gives no hint."""
    if len(re.findall(r"[\u0600-\u06FF]", text or "")) >= 2:
        return "ur"
    words = clean(text).split()
    roman = sum(w in _ROMAN_HINTS for w in words)
    english = sum(w in _ENGLISH_HINTS for w in words)
    if roman and roman >= english:
        return "roman"
    if english:
        return "en"
    if previous in ("ur", "roman", "en"):
        return previous
    if any(clean(str(i["roman"])) in clean(text) for i in (*CROPS.values(), *PROBLEMS.values()) if len(str(i["roman"])) > 3):
        return "roman"
    return "en" if len(words) >= 2 else "roman"


# ── Ordinary words ──────────────────────────────────────────────────────────
# Anything outside these lists, the names above and numbers is a word we do not know yet.
_COMMON = {clean(w) for w in """
yehi yahi wohi wahi isko usko isay usay isse usse inko unko sath saath wagera waghera sirf bas acha achha han haan bilkul sahi mtlb matlab lag lagi laga lage lagay lagne lg lgg lgi lga gyi gai gaye gae gya chuka chuki hua hui hue huay hogaya hogyi hogai hota hoti hote ho raha rahi rahay rahe hain hen
liye lye lia lie wala wali walay wale bhi hi to tou ab abhi phir fir jab tab agar lekin magar kyun kyu kab kahan kidhar koi kuch bohat bahut boht zyada ziada thora
thori kaafi pura poora puri poori sara sari aadha har aik ek do teen char problem masla masly maslay masail bemari beemari bimari bemariyan ilaj ilaaj dawa dawai dawaai
dawaiyan medicine spray sprey treatment solution dose dosage miqdaar miqdar khurak qeemat price rate bill botal packet kitna kitni kitne konsa konsi kaunsi kaunsa
batao bataen batayen btao btaen batain bta de dein den dedo dijiye chahiye chahye chaiye zaroorat madad help please plz sir bhai jaan saab sahib janab jee ji haan han
fasal fasl faslon crop crops khet kheton paudа pauda pauday paude poda poday podon plant plants patta pattay patte patton paton leaf leaves tana tanay tane jar jaron
phal phool daana daanay danay sitta sittay chhota chhoti chota bara bari naya nayi purana upar neeche andar bahar taraf jaisa jaisi jaise rang safed kala kali kalay
theek thik sahi ghalat galat kharab khrab khraab sakht halka tez bohot kal aaj subah shaam raat din dino hafte mahina pani paani khad mausam barish garmi sardi
zameen zamin rakba acre killa kanal marla mein main mn may meein mei men se say sy ko ka ki ke ky k par pr pe p aur or r ya na nahi nai ne ny
meri mera mere hamari hamara apni apna aap ap tum us is in un ye yeh wo woh jo kya kia kiya kr kar karo karun karen karein karna krna krun kren kro krta karta
kha rahe rha rhi rhe dekho dekhna dekha nazar aa aya aayi aye aata aati ata ati hy he ha h hai lagta lagti bana banao sakta sakti sakte par
the a an is are was were has have had having my your our it its this that there in on at of for with and or but i we you he she they what which how why when where
can could should would will do does did get got give me tell best good bad some any all very much many more most need want use used using also not no yes
problem issue disease pest attack attacked affected damaged damage found seen look looks looking turning turned becoming getting field farm farmer land acre acres
کی کا کے کو میں پر سے ہے ہیں ہو گئی گیا گئے لگ لگی لگا لگے رہی رہا رہے اور یا بھی تو اب کیا کون کونسی کونسا کیسے کتنی کتنا کتنے کیوں کب یہ وہ اس ان جو نہیں نہ
میری میرا میرے ہماری ہمارا اپنی فصل کھیت پودا پودے پتا پتے پتوں پتہ تنا تنے جڑ جڑیں دوا دوائی دوای سپرے علاج بیماری مسلہ مسیلہ بتاو بتاییں بتاییے دیں دو کریں کرو کرنا کروں
چاہیے ضرورت مدد بہت زیادہ کم تھوڑا سارا ساری پورا پوری آج کل صبح شام دن پانی کھاد زمین نے کچھ کوی ایک لیے والا والی والے جی ہاں نظر آ یہی وہی اسکو اسے ساتھ بس اچھا بالکل مطلب رہے ہوی ہوا ہوے جیسے جیسا
""".split()}


@lru_cache(maxsize=20_000)
def is_common_word(word: str) -> bool:
    if len(word) < 3 or not re.search(r"[^\W\d_]", word) or word in _LAND_WORDS or word in _PACK_WORDS or word in _NUMS or word in _MULTI:
        return True
    if word in _COMMON or word in _ROMAN_HINTS or word in _ENGLISH_HINTS:
        return True
    return len(word) >= 4 and any(similar(word, c) >= 88 for c in _COMMON)


# Product names that are also everyday words. A reply that says "root" is not talking about the product Root.
EVERYDAY_NAMES = set("""approach april battery beetle best bloom bundle cereals circle circuit click concept confirm consult contractor corner correlate cosmic
cure delta detox dominate evergreen every extra farm farmer field fighter fix focal foundation governor harvester high hunger hunter 
inspire junction latitude legend link margin melon military momentum new octopus power primer priority protector rabbit recall referee refine
relay release render restorate retain rhythm robust root scarp secure seeker select shaper shine shortcut shutter sideline smart soil spiral stark
super support task token top tension tri typical vertical vital wheat
اپروچ بیسٹ روٹ کلک کیور کنفرم کام کامیاب مزید برق سپورٹ سورج لنگر دھوم دوستی باپ ٹاسک""".split())
