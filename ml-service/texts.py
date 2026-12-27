"""Every fixed sentence the assistant can say, in English, Roman Urdu and Urdu."""
from __future__ import annotations

T: dict[str, dict[str, str]] = {
    "help": {
        "en": "I can help with crops, medicine, stock, bills and khata. What do you need?",
        "roman": "Main fasal, dawai, stock, bill aur khata mein madad kar sakta hoon. Aap ko kya chahiye?",
        "ur": "میں فصل، دوا، سٹاک، بل اور کھاتے میں مدد کر سکتا ہوں۔ آپ کو کیا چاہیے؟"},
    "unclear": {
        "en": "I did not understand that. Please choose one, or write it again in a few words.",
        "roman": "Mujhe yeh baat samajh nahi aayi. Neeche se chunein, ya thoday alfaz mein dobara likhein.",
        "ur": "مجھے یہ بات سمجھ نہیں آئی۔ نیچے سے چنیں، یا تھوڑے الفاظ میں دوبارہ لکھیں۔"},
    "ask_crop": {"en": "Which crop is it?", "roman": "Yeh kaun si fasal hai?", "ur": "یہ کون سی فصل ہے؟"},
    "ask_crop_photo": {
        "en": "Which crop is in this photo? Tell me first, so I do not give a wrong medicine.",
        "roman": "Is photo mein kaun si fasal hai? Pehle yeh batayein, taake main ghalat dawai na bataun.",
        "ur": "اس تصویر میں کون سی فصل ہے؟ پہلے یہ بتائیں، تاکہ میں غلط دوا نہ بتاؤں۔"},
    "ask_problem": {
        "en": "What do you see on the {crop}?",
        "roman": "{crop} par kya nazar aa raha hai?",
        "ur": "{crop} پر کیا نظر آ رہا ہے؟"},
    "ask_problem_photo": {
        "en": "I am not sure from this photo. What do you see on the {crop}?",
        "roman": "Is photo se pakka pata nahi chal raha. {crop} par kya nazar aa raha hai?",
        "ur": "اس تصویر سے پکا پتا نہیں چل رہا۔ {crop} پر کیا نظر آ رہا ہے؟"},
    "ask_fungus": {
        "en": "There are different kinds of fungus, and each needs its own medicine. What do you see on the {crop}?",
        "roman": "Ulli (phaphoondi) kai qisam ki hoti hai aur har aik ki dawai alag hai. {crop} par kya nazar aa raha hai?",
        "ur": "اُلی (پھپھوندی) کئی قسم کی ہوتی ہے اور ہر ایک کی دوا الگ ہے۔ {crop} پر کیا نظر آ رہا ہے؟"},
    "ask_unknown": {
        "en": "I do not know the word \"{word}\". What do you see on the {crop}?",
        "roman": "Mujhe \"{word}\" ka matlab nahi pata. {crop} par kya nazar aa raha hai?",
        "ur": "مجھے \"{word}\" کا مطلب نہیں پتا۔ {crop} پر کیا نظر آ رہا ہے؟"},
    "ask_which": {
        "en": "You wrote more than one. Which one first?",
        "roman": "Aap ne aik se zyada likhe hain. Pehle kaun sa?",
        "ur": "آپ نے ایک سے زیادہ لکھے ہیں۔ پہلے کون سا؟"},
    "check": {
        "en": "I want to be sure before I give a medicine. Is this what you mean?",
        "roman": "Dawai batane se pehle pakka kar loon. Kya aap ka matlab yeh hai?",
        "ur": "دوا بتانے سے پہلے پکا کر لوں۔ کیا آپ کا مطلب یہ ہے؟"},
    "check_photo": {
        "en": "From the photo it looks like this, but I am not sure. Do you see the same in the field?",
        "roman": "Photo se yeh lagta hai, lekin pakka nahi. Kya khet mein bhi yehi nazar aa raha hai?",
        "ur": "تصویر سے یہ لگتا ہے، لیکن پکا نہیں۔ کیا کھیت میں بھی یہی نظر آ رہا ہے؟"},
    "ask_insect": {
        "en": "Which insect is on the {crop}?",
        "roman": "{crop} par kaun sa keera hai?",
        "ur": "{crop} پر کون سا کیڑا ہے؟"},
    "ask_worm": {
        "en": "There are different worms, and each needs its own medicine. Which one is on the {crop}?",
        "roman": "Sundi kai qisam ki hoti hai aur har aik ka ilaj alag hai. {crop} par kaun si hai?",
        "ur": "سنڈی کئی قسم کی ہوتی ہے اور ہر ایک کا علاج الگ ہے۔ {crop} پر کون سی ہے؟"},
    "ask_tela": {
        "en": "Tela is two different insects. Look under a leaf of the {crop} and touch it.\nJassid: green, runs sideways when touched. Leaf edges turn yellow, then red.\nAphid: sits in groups and hardly moves. Leaves are sticky.\nWhich one is it?",
        "roman": "Tela do tarah ka hota hai. {crop} ka patta ulta kar ke keeray ko chhoo kar dekhein.\nChust tela: hara rang, chhoone par tirchha bhagta hai. Pattay ke kinare peelay, phir laal.\nSust tela: jhund mein baitha rehta hai, kam hilta hai. Pattay chipchipay.\nAap ke khet mein kaun sa hai?",
        "ur": "تیلا دو طرح کا ہوتا ہے۔ {crop} کا پتا الٹا کر کے کیڑے کو چھو کر دیکھیں۔\nچست تیلا: ہرا رنگ، چھونے پر ترچھا بھاگتا ہے۔ پتے کے کنارے پیلے، پھر لال۔\nسست تیلا: جھنڈ میں بیٹھا رہتا ہے، کم ہلتا ہے۔ پتے چپچپے۔\nآپ کے کھیت میں کون سا ہے؟"},
    "ask_drying": {
        "en": "The {crop} can dry up for different reasons. Pull out one plant and look at the root. What do you see? If the soil is only dry, give water first.",
        "roman": "{crop} sookhne ki wajah alag alag ho sakti hai. Aik pauda ukhaar kar jar dekhein. Kya nazar aa raha hai? Agar zameen sirf khushk hai to pehle pani dein.",
        "ur": "{crop} سوکھنے کی وجہ الگ الگ ہو سکتی ہے۔ ایک پودا اکھاڑ کر جڑ دیکھیں۔ کیا نظر آ رہا ہے؟ اگر زمین صرف خشک ہے تو پہلے پانی دیں۔"},
    "ask_area": {"en": "How much land?", "roman": "Zameen kitni hai?", "ur": "زمین کتنی ہے؟"},
    "not_plant": {
        "en": "This is not a crop photo. Please send a close, clear photo of the leaf, stem or insect.",
        "roman": "Yeh fasal ki photo nahi hai. Pattay, tanay ya keeray ki qareeb se saaf photo bhejein.",
        "ur": "یہ فصل کی تصویر نہیں ہے۔ پتے، تنے یا کیڑے کی قریب سے صاف تصویر بھیجیں۔"},
    "other_plant": {
        "en": "This looks like a tree or another plant, not a farm crop. So I will not suggest any medicine.",
        "roman": "Yeh darakht ya koi aur pauda lagta hai, khet ki fasal nahi. Is liye main koi dawai nahi bataunga.",
        "ur": "یہ درخت یا کوئی اور پودا لگتا ہے، کھیت کی فصل نہیں۔ اس لیے میں کوئی دوا نہیں بتاؤں گا۔"},
    "bad_photo": {
        "en": "The photo is not clear. Take it again in daylight, about one hand away from the leaf.",
        "roman": "Photo saaf nahi hai. Din ki roshni mein, pattay se aik haath door se dobara khenchein.",
        "ur": "تصویر صاف نہیں ہے۔ دن کی روشنی میں، پتے سے ایک ہاتھ دور سے دوبارہ کھینچیں۔"},
    "broken_photo": {
        "en": "This photo did not open. Please send it again as a normal photo (JPG or PNG).",
        "roman": "Yeh photo khul nahi rahi. Dobara aam photo (JPG ya PNG) bhejein.",
        "ur": "یہ تصویر کھل نہیں رہی۔ دوبارہ عام تصویر (JPG یا PNG) بھیجیں۔"},
    "healthy": {
        "en": "The {crop} looks healthy. No spray is needed.",
        "roman": "{crop} theek lag rahi hai. Kisi spray ki zaroorat nahi.",
        "ur": "{crop} ٹھیک لگ رہی ہے۔ کسی سپرے کی ضرورت نہیں۔"},
    "treat_ok": {
        "en": "{crop}: {problem}. First match the signs. If they are the same, the medicine is below.",
        "roman": "{crop}: {problem}. Pehle pehchan mila lein. Agar yehi hai to dawai neeche hai.",
        "ur": "{crop}: {problem}۔ پہلے پہچان ملا لیں۔ اگر یہی ہے تو دوا نیچے ہے۔"},
    "treat_again": {
        "en": "{crop}: {problem}. Here is the amount.",
        "roman": "{crop}: {problem}. Yeh rahi miqdaar.",
        "ur": "{crop}: {problem}۔ یہ رہی مقدار۔"},
    "treat_none": {
        "en": "{crop}: {problem}. The right medicine is not in your shop right now.",
        "roman": "{crop}: {problem}. Is ki sahi dawai abhi aap ki dukan mein nahi hai.",
        "ur": "{crop}: {problem}۔ اس کی صحیح دوا ابھی آپ کی دکان میں نہیں ہے۔"},
    "unknown_problem": {
        "en": "I do not have a safe medicine for this problem. Please ask an agriculture officer.",
        "roman": "Is maslay ki mehfooz dawai mere paas nahi hai. Zaraat ke afsar se poochein.",
        "ur": "اس مسئلے کی محفوظ دوا میرے پاس نہیں ہے۔ زراعت کے افسر سے پوچھیں۔"},
    "warning": {
        "en": "Wear a mask and gloves. Read the label before spraying.",
        "roman": "Mask aur dastanay pehnein. Spray se pehle label parhein.",
        "ur": "ماسک اور دستانے پہنیں۔ سپرے سے پہلے لیبل پڑھیں۔"},
    "warning_phi": {
        "en": "Wear a mask and gloves. Do not harvest for {days} days after the spray. Read the label first.",
        "roman": "Mask aur dastanay pehnein. Spray ke baad {days} din tak fasal na kaatein. Pehle label parhein.",
        "ur": "ماسک اور دستانے پہنیں۔ سپرے کے بعد {days} دن تک فصل نہ کاٹیں۔ پہلے لیبل پڑھیں۔"},
    "crop_not_listed": {
        "en": "{crop} is not written on this product in your stock. Check the label before you sell it.",
        "roman": "Is dawai par {crop} nahi likhi hui. Bechne se pehle label dekh lein.",
        "ur": "اس دوا پر {crop} نہیں لکھی ہوئی۔ بیچنے سے پہلے لیبل دیکھ لیں۔"},
    "no_dose": {
        "en": "No dose is saved for this product. See the label.",
        "roman": "Is dawai ki miqdaar save nahi hai. Label dekhein.",
        "ur": "اس دوا کی مقدار محفوظ نہیں ہے۔ لیبل دیکھیں۔"},
    "short_stock": {
        "en": "You need {need}, but only {have} are in stock.",
        "roman": "{need} chahiye, lekin stock mein sirf {have} hain.",
        "ur": "{need} چاہیے، لیکن سٹاک میں صرف {have} ہیں۔"},
    "no_product": {
        "en": "I could not find \"{name}\" in your stock.",
        "roman": "\"{name}\" aap ke stock mein nahi mila.",
        "ur": "\"{name}\" آپ کے سٹاک میں نہیں ملا۔"},
    "which_product": {"en": "Which one?", "roman": "Kaun si?", "ur": "کون سی؟"},
    "expired_product": {
        "en": "{name} has expired ({date}). It must not be sold.",
        "roman": "{name} expire ho chuki hai ({date}). Isay na bechein.",
        "ur": "{name} کی میعاد ختم ہو چکی ہے ({date})۔ اسے نہ بیچیں۔"},
    "ask_quantity": {
        "en": "How many {name}?", "roman": "{name} kitni chahiye?", "ur": "{name} کتنی چاہیے؟"},
    "stock_less": {
        "en": "Only {have} {name} in stock.",
        "roman": "{name} stock mein sirf {have} hain.",
        "ur": "{name} سٹاک میں صرف {have} ہیں۔"},
    "no_price": {
        "en": "{name} has no sale price yet. Set it in Inventory first.",
        "roman": "{name} ki qeemat abhi nahi likhi. Pehle Inventory mein qeemat likhein.",
        "ur": "{name} کی قیمت ابھی نہیں لکھی۔ پہلے Inventory میں قیمت لکھیں۔"},
    "which_customer": {
        "en": "Which customer?", "roman": "Kaun sa customer?", "ur": "کون سا گاہک؟"},
    "no_customer": {
        "en": "\"{name}\" is not in your customer list. Add this customer first.",
        "roman": "\"{name}\" aap ki customer list mein nahi hai. Pehle isay add karein.",
        "ur": "\"{name}\" آپ کی گاہکوں کی فہرست میں نہیں ہے۔ پہلے اسے شامل کریں۔"},
    "credit_needs_customer": {
        "en": "Udhaar needs a customer name. Who is it for?",
        "roman": "Udhaar ke liye customer ka naam chahiye. Kis ke naam par?",
        "ur": "ادھار کے لیے گاہک کا نام چاہیے۔ کس کے نام پر؟"},
    "ask_amount": {
        "en": "How much money did {name} give?", "roman": "{name} ne kitne paise diye?", "ur": "{name} نے کتنے پیسے دیے؟"},
    "owes_nothing": {
        "en": "{name} does not owe any money.", "roman": "{name} ke zimmay koi paisa nahi hai.", "ur": "{name} کے ذمے کوئی پیسہ نہیں ہے۔"},
    "owes_less": {
        "en": "{name} owes only {owed}. You wrote {amount}.",
        "roman": "{name} ke zimmay sirf {owed} hain. Aap ne {amount} likha hai.",
        "ur": "{name} کے ذمے صرف {owed} ہیں۔ آپ نے {amount} لکھا ہے۔"},
    "bad_discount": {
        "en": "The discount is more than the bill.", "roman": "Discount bill se zyada hai.", "ur": "رعایت بل سے زیادہ ہے۔"},
    "bad_value": {"en": "Please write a correct number.", "roman": "Sahi number likhein.", "ur": "صحیح نمبر لکھیں۔"},
    "ask_price": {
        "en": "What is the new price of {name}?", "roman": "{name} ki nayi qeemat kya hai?", "ur": "{name} کی نئی قیمت کیا ہے؟"},
    "ask_bill_price": {
        "en": "What price for one {name} in this bill? Write only the number.",
        "roman": "Is bill mein aik {name} kitne ka lagana hai? Sirf number likhein.",
        "ur": "اس بل میں ایک {name} کتنے کا لگانا ہے؟ صرف نمبر لکھیں۔"},
    "bill_price_only": {
        "en": "I changed the price only in this bill. The price in your shop is the same as before. Check it and press Confirm.",
        "roman": "Qeemat sirf is bill mein badli hai. Dukan ki qeemat wohi hai. Check kar ke Confirm dabayein.",
        "ur": "قیمت صرف اس بل میں بدلی ہے۔ دکان کی قیمت وہی ہے۔ چیک کر کے تصدیق دبائیں۔"},
    "price_for_which_bill": {
        "en": "I did not change the shop price, because this is for one customer. How many {name} should I put in the bill?",
        "roman": "Dukan ki qeemat nahi badli, kyun ke yeh aik customer ke liye hai. Bill mein {name} kitni likhun?",
        "ur": "دکان کی قیمت نہیں بدلی، کیونکہ یہ ایک گاہک کے لیے ہے۔ بل میں {name} کتنی لکھوں؟"},
    "confirm": {
        "en": "Please check and press Confirm. Nothing is saved before that.",
        "roman": "Check kar ke Confirm dabayein. Us se pehle kuch save nahi hoga.",
        "ur": "چیک کر کے تصدیق دبائیں۔ اس سے پہلے کچھ محفوظ نہیں ہوگا۔"},
    "stock_found": {"en": "Here is your stock.", "roman": "Yeh aap ka stock hai.", "ur": "یہ آپ کا سٹاک ہے۔"},
    "stock_low": {"en": "These items are running low.", "roman": "Yeh cheezein kam reh gayi hain.", "ur": "یہ چیزیں کم رہ گئی ہیں۔"},
    "stock_low_none": {"en": "Nothing is running low.", "roman": "Koi cheez kam nahi hai.", "ur": "کوئی چیز کم نہیں ہے۔"},
    "stock_exp": {
        "en": "These items are expired or will expire within 30 days.",
        "roman": "Yeh cheezein expire ho gayi hain ya 30 din mein ho jayengi.",
        "ur": "یہ چیزیں ایکسپائر ہو گئی ہیں یا 30 دن میں ہو جائیں گی۔"},
    "stock_exp_none": {
        "en": "Nothing is expired or close to expiry.", "roman": "Koi cheez expire nahi hai.", "ur": "کوئی چیز ایکسپائر نہیں ہے۔"},
    "stock_none": {"en": "Nothing found in stock.", "roman": "Stock mein kuch nahi mila.", "ur": "سٹاک میں کچھ نہیں ملا۔"},
    "khata_all": {"en": "Total udhaar to collect: {total}.", "roman": "Kul udhaar lena hai: {total}.", "ur": "کل ادھار لینا ہے: {total}۔"},
    "khata_none": {"en": "Nobody owes you money.", "roman": "Kisi ke zimmay udhaar nahi hai.", "ur": "کسی کے ذمے ادھار نہیں ہے۔"},
    "khata_one": {"en": "{name} owes {owed}.", "roman": "{name} ke zimmay {owed} hain.", "ur": "{name} کے ذمے {owed} ہیں۔"},
    "summary": {"en": "Today at your shop:", "roman": "Aaj ki dukan:", "ur": "آج کی دکان:"},
}

LABELS: dict[str, dict[str, str]] = {
    "customer": {"en": "Customer", "roman": "Customer", "ur": "گاہک"},
    "walkin": {"en": "Walk-in customer", "roman": "Aam customer", "ur": "عام گاہک"},
    "total": {"en": "Total", "roman": "Kul raqam", "ur": "کل رقم"},
    "discount": {"en": "Discount", "roman": "Discount", "ur": "رعایت"},
    "paid": {"en": "Paid now", "roman": "Abhi diye", "ur": "ابھی دیے"},
    "udhaar": {"en": "Udhaar", "roman": "Udhaar", "ur": "ادھار"},
    "payment": {"en": "Payment", "roman": "Payment", "ur": "ادائیگی"},
    "cash": {"en": "Cash", "roman": "Naqad", "ur": "نقد"},
    "credit": {"en": "Udhaar", "roman": "Udhaar", "ur": "ادھار"},
    "partial": {"en": "Part cash, part udhaar", "roman": "Kuch naqad, kuch udhaar", "ur": "کچھ نقد، کچھ ادھار"},
    "bank_transfer": {"en": "Bank", "roman": "Bank", "ur": "بینک"},
    "owes_now": {"en": "Owes now", "roman": "Abhi udhaar", "ur": "ابھی ادھار"},
    "receiving": {"en": "Receiving", "roman": "Mil rahe hain", "ur": "مل رہے ہیں"},
    "left": {"en": "Left after this", "roman": "Baad mein bacha", "ur": "بعد میں بچا"},
    "product": {"en": "Product", "roman": "Cheez", "ur": "چیز"},
    "old_price": {"en": "Old price", "roman": "Purani qeemat", "ur": "پرانی قیمت"},
    "new_price": {"en": "New price", "roman": "Nayi qeemat", "ur": "نئی قیمت"},
    "stock_now": {"en": "Stock now", "roman": "Abhi stock", "ur": "ابھی سٹاک"},
    "stock_new": {"en": "Stock after", "roman": "Baad mein stock", "ur": "بعد میں سٹاک"},
    "name": {"en": "Name", "roman": "Naam", "ur": "نام"},
    "phone": {"en": "Phone", "roman": "Phone", "ur": "فون"},
    "address": {"en": "Address", "roman": "Pata", "ur": "پتہ"},
    "title_sale": {"en": "New bill", "roman": "Naya bill", "ur": "نیا بل"},
    "title_payment": {"en": "Udhaar received", "roman": "Udhaar wasooli", "ur": "ادھار وصولی"},
    "title_price": {"en": "Change shop price, for all customers", "roman": "Dukan ki qeemat badlein, sab ke liye", "ur": "دکان کی قیمت بدلیں، سب کے لیے"},
    "title_stock": {"en": "Change stock", "roman": "Stock badlein", "ur": "سٹاک بدلیں"},
    "title_customer": {"en": "New customer", "roman": "Naya customer", "ur": "نیا گاہک"},
    "sales": {"en": "Today's sale", "roman": "Aaj ki sale", "ur": "آج کی سیل"},
    "bills": {"en": "Bills today", "roman": "Aaj ke bill", "ur": "آج کے بل"},
    "to_receive": {"en": "Udhaar to collect", "roman": "Udhaar lena hai", "ur": "ادھار لینا ہے"},
    "to_pay": {"en": "To pay companies", "roman": "Companies ko dena hai", "ur": "کمپنیوں کو دینا ہے"},
    "stock_value": {"en": "Stock value", "roman": "Stock ki qeemat", "ur": "سٹاک کی قیمت"},
    "low": {"en": "Running low", "roman": "Kam stock", "ur": "کم سٹاک"},
    "expired": {"en": "Expired", "roman": "Expire", "ur": "ایکسپائر"},
    "chip_photo": {"en": "Check a crop photo", "roman": "Fasal ki photo check karein", "ur": "فصل کی تصویر چیک کریں"},
    "chip_problem": {"en": "Crop problem", "roman": "Fasal ka masla", "ur": "فصل کا مسئلہ"},
    "chip_summary": {"en": "Today's sale", "roman": "Aaj ki sale", "ur": "آج کی سیل"},
    "chip_khata": {"en": "Who owes money?", "roman": "Udhar kis ne dena hai?", "ur": "ادھار کس نے دینا ہے؟"},
    "chip_low": {"en": "Low stock", "roman": "Kam stock dikhao", "ur": "کم سٹاک دکھاؤ"},
    "chip_not_crop": {"en": "Not a crop", "roman": "Fasal nahi hai", "ur": "فصل نہیں ہے"},
    "chip_yes": {"en": "Yes, this", "roman": "Haan, yehi hai", "ur": "ہاں، یہی ہے"},
    "chip_no": {"en": "No", "roman": "Nahi", "ur": "نہیں"},
    "chip_other_crop": {"en": "Different crop", "roman": "Fasal aur hai", "ur": "فصل اور ہے"},
    "chip_other": {"en": "Something else", "roman": "Kuch aur", "ur": "کچھ اور"},
}


def say(key: str, lang: str, **values: object) -> str:
    return T[key].get(lang, T[key]["en"]).format(**values)


def label(key: str, lang: str) -> str:
    return LABELS[key].get(lang, LABELS[key]["en"])


def money(value: float) -> str:
    return f"Rs {round(float(value or 0)):,}"
