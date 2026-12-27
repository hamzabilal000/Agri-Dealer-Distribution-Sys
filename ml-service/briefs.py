"""The short briefing shown before any medicine: how to recognise the problem, why it comes, what to do besides the medicine.

One sentence or two for each, so the shopman can read it out to the farmer. No medicine names and no doses here:
those come only from the shop's own products. An agriculture officer should read this file once.
"""
from __future__ import annotations

from agronomy_kb import GROUPS, problem_group

# problem: ((sign, cause, care) in English, Roman Urdu, Urdu)
_B: dict[str, tuple[tuple[str, str, str], tuple[str, str, str], tuple[str, str, str]]] = {
    "Whitefly": (
        ("Tiny white flies under the leaf that fly up when touched. Leaves become sticky, then black.", "Hot dry weather, weeds, and too much urea.", "Remove weeds, do not give extra urea, and put up yellow sticky cards."),
        ("Pattay ke neeche chhoti safed makhiyan, hilane par urti hain. Pattay chipchipay, phir kaale ho jate hain.", "Garm khushk mausam, jari bootiyan aur zyada urea.", "Jari bootiyan nikaalein, faltu urea na dein, peelay chipakne wale card lagayein."),
        ("پتے کے نیچے چھوٹی سفید مکھیاں، ہلانے پر اڑتی ہیں۔ پتے چپچپے، پھر کالے ہو جاتے ہیں۔", "گرم خشک موسم، جڑی بوٹیاں اور زیادہ یوریا۔", "جڑی بوٹیاں نکالیں، فالتو یوریا نہ دیں، پیلے چپکنے والے کارڈ لگائیں۔")),
    "Aphid": (
        ("Small green or black insects sit in groups on soft shoots. Leaves are sticky and curled.", "Cool cloudy weather and too much urea.", "Ladybirds eat this insect, so spray only when there are many. Remove weeds."),
        ("Chhote hare ya kaale keeray naram kompalon par jhund mein baithte hain. Pattay chipchipay aur murray hue.", "Thanda abr aalood mausam aur zyada urea.", "Laal bhoondi (ladybird) isay khati hai, is liye spray tab karein jab tela zyada ho. Jari bootiyan nikaalein."),
        ("چھوٹے ہرے یا کالے کیڑے نرم کونپلوں پر جھنڈ میں بیٹھتے ہیں۔ پتے چپچپے اور مڑے ہوئے۔", "ٹھنڈا ابر آلود موسم اور زیادہ یوریا۔", "لال بھونڈی اسے کھاتی ہے، اس لیے سپرے تب کریں جب تیلا زیادہ ہو۔ جڑی بوٹیاں نکالیں۔")),
    "Jassid": (
        ("Small green insects under the leaf that walk sideways. Leaf edges turn yellow, then red, and bend down.", "Hot humid weather, mostly in the monsoon.", "Remove weeds and do not give extra urea."),
        ("Pattay ke neeche chhote hare keeray jo tirchha chalte hain. Pattay ke kinare peelay, phir laal ho kar neeche mur jate hain.", "Garm aur nami wala mausam, zyada tar barsaat mein.", "Jari bootiyan nikaalein aur faltu urea na dein."),
        ("پتے کے نیچے چھوٹے ہرے کیڑے جو ترچھا چلتے ہیں۔ پتے کے کنارے پیلے، پھر لال ہو کر نیچے مڑ جاتے ہیں۔", "گرم اور نمی والا موسم، زیادہ تر برسات میں۔", "جڑی بوٹیاں نکالیں اور فالتو یوریا نہ دیں۔")),
    "Thrips": (
        ("Silver lines on the leaf, and leaves curl upward. The insect is very thin and small.", "Hot dry weather and dry soil.", "Give water on time and remove weeds."),
        ("Pattay par chandi jaisi lakeerein, pattay upar ko mur jate hain. Keera bohat bareek hota hai.", "Garm khushk mausam aur pani ki kami.", "Waqt par pani dein aur jari bootiyan nikaalein."),
        ("پتے پر چاندی جیسی لکیریں، پتے اوپر کو مڑ جاتے ہیں۔ کیڑا بہت باریک ہوتا ہے۔", "گرم خشک موسم اور پانی کی کمی۔", "وقت پر پانی دیں اور جڑی بوٹیاں نکالیں۔")),
    "Mealybug": (
        ("White cotton-like insects on stems and shoots. The plant is sticky and stops growing.", "It spreads from weeds and with ants, in hot dry weather.", "Pull out badly affected plants and burn them. Clean the weeds around the field."),
        ("Tanay aur kompal par rooi jaisa safed keera. Pauda chipchipa ho jata hai aur barhna ruk jata hai.", "Jari bootiyon aur cheentiyon se phailta hai, garm khushk mausam mein.", "Zyada mutasir pauday ukhaar kar jala dein. Khet ke ird gird jari bootiyan saaf karein."),
        ("تنے اور کونپل پر روئی جیسا سفید کیڑا۔ پودا چپچپا ہو جاتا ہے اور بڑھنا رک جاتا ہے۔", "جڑی بوٹیوں اور چیونٹیوں سے پھیلتا ہے، گرم خشک موسم میں۔", "زیادہ متاثر پودے اکھاڑ کر جلا دیں۔ کھیت کے ارد گرد جڑی بوٹیاں صاف کریں۔")),
    "Pink Bollworm": (
        ("The flower stays closed like a rosebud. Inside the boll there is a pink worm eating the seed.", "It lives in old bolls and cotton sticks from last year.", "Destroy leftover bolls, do not keep old sticks near the field, and use pheromone traps."),
        ("Phool gulab ki kali jaisa band rehta hai. Tinday ke andar gulabi sundi beej khati hai.", "Pichhle saal ke bachay tindon aur chhariyon mein zinda rehti hai.", "Bachay hue tinday zaya karein, purani chhariyan khet ke paas na rakhein, jinsi phanday (trap) lagayein."),
        ("پھول گلاب کی کلی جیسا بند رہتا ہے۔ ٹینڈے کے اندر گلابی سنڈی بیج کھاتی ہے۔", "پچھلے سال کے بچے ٹینڈوں اور چھڑیوں میں زندہ رہتی ہے۔", "بچے ہوئے ٹینڈے ضائع کریں، پرانی چھڑیاں کھیت کے پاس نہ رکھیں، جنسی پھندے لگائیں۔")),
    "American Bollworm": (
        ("Round holes in bolls or fruit. Often half of the worm is inside and half outside.", "A moth lays eggs at night on soft leaves, buds and fruit.", "Pick damaged fruit and worms by hand and destroy them. Check twice a week."),
        ("Tinday ya phal mein gol sooraakh. Aksar sundi aadhi andar aur aadhi bahar hoti hai.", "Parwana (moth) raat ko naram patton, kaliyon aur phal par anday deta hai.", "Kharab phal aur sundiyan haath se chun kar zaya karein. Haftay mein do dafa khet dekhein."),
        ("ٹینڈے یا پھل میں گول سوراخ۔ اکثر سنڈی آدھی اندر اور آدھی باہر ہوتی ہے۔", "پروانہ رات کو نرم پتوں، کلیوں اور پھل پر انڈے دیتا ہے۔", "خراب پھل اور سنڈیاں ہاتھ سے چن کر ضائع کریں۔ ہفتے میں دو دفعہ کھیت دیکھیں۔")),
    "Fall Armyworm": (
        ("Torn holes in the middle leaves, with wet sawdust-like dirt in the funnel. A light Y mark on the worm's head.", "The moth flies in from other maize fields, more in late sowing.", "Check twice a week and crush the egg groups. The spray must go into the funnel."),
        ("Beech ke patton mein phatay hue sooraakh aur kompal mein geela boora jaisa gand. Sundi ke sar par ulta Y ka nishan.", "Parwana doosray makai ke kheton se urh kar aata hai, late kaasht mein zyada.", "Haftay mein do dafa khet dekhein, andon ke guchhay masal dein. Spray kompal ke andar jana chahiye."),
        ("بیچ کے پتوں میں پھٹے ہوئے سوراخ اور کونپل میں گیلا بورا جیسا گند۔ سنڈی کے سر پر الٹا Y کا نشان۔", "پروانہ دوسرے مکئی کے کھیتوں سے اڑ کر آتا ہے، لیٹ کاشت میں زیادہ۔", "ہفتے میں دو دفعہ کھیت دیکھیں، انڈوں کے گچھے مسل دیں۔ سپرے کونپل کے اندر جانا چاہیے۔")),
    "Stem Borer": (
        ("The middle shoot dries and pulls out easily. There is a hole and a worm in the stem. In rice, the ears turn white and empty.", "A moth lays eggs on the leaf. The worm hides in old stubble after harvest.", "Pull out dried shoots and destroy them. Plough in the old stubble after harvest."),
        ("Beech ki kompal sookh jati hai aur kheenchne par nikal aati hai. Tanay mein sooraakh aur sundi hoti hai. Chawal mein sittay safed aur khali.", "Parwana pattay par anday deta hai. Kataai ke baad sundi purane mudhon mein chhup jati hai.", "Sookhi kompalein nikaal kar zaya karein. Kataai ke baad mudh hal chala kar daba dein."),
        ("بیچ کی کونپل سوکھ جاتی ہے اور کھینچنے پر نکل آتی ہے۔ تنے میں سوراخ اور سنڈی ہوتی ہے۔ چاول میں سٹے سفید اور خالی۔", "پروانہ پتے پر انڈے دیتا ہے۔ کٹائی کے بعد سنڈی پرانے مڈھوں میں چھپ جاتی ہے۔", "سوکھی کونپلیں نکال کر ضائع کریں۔ کٹائی کے بعد مڈھ ہل چلا کر دبا دیں۔")),
    "Pink Stem Borer": (
        ("A pink worm inside the stem, often near the bottom. The middle shoot dries, and later the ears are white and empty.", "It hides in old stubble and also comes from maize or sugarcane nearby.", "Split a dry stem and look for the worm. Pull out dried shoots, cut the crop close to the ground and plough in the stubble."),
        ("Tanay ke andar, aksar jar ke qareeb, gulabi sundi. Beech ki kompal sookh jati hai, baad mein sittay safed aur khali rehte hain.", "Purane mudhon mein chhupti hai aur qareeb ki makai ya ganne se bhi aati hai.", "Sookha tana cheer kar sundi dekh lein. Sookhi kompalein nikaalein, fasal zameen ke qareeb se kaatein aur mudh hal chala kar daba dein."),
        ("تنے کے اندر، اکثر جڑ کے قریب، گلابی سنڈی۔ بیچ کی کونپل سوکھ جاتی ہے، بعد میں سٹے سفید اور خالی رہتے ہیں۔", "پرانے مڈھوں میں چھپتی ہے اور قریب کی مکئی یا گنے سے بھی آتی ہے۔", "سوکھا تنا چیر کر سنڈی دیکھ لیں۔ سوکھی کونپلیں نکالیں، فصل زمین کے قریب سے کاٹیں اور مڈھ ہل چلا کر دبا دیں۔")),
    "Leaf Folder": (
        ("The leaf is folded lengthwise with a worm inside. White lines show on the leaf.", "Too much urea, shade and damp weather.", "Give less urea and clean the grass on the field edges."),
        ("Patta lambai mein lipta hota hai aur andar sundi hoti hai. Pattay par safed lakeerein nazar aati hain.", "Zyada urea, saaya aur nami wala mausam.", "Urea kam karein aur khet ki watton se ghaas saaf karein."),
        ("پتہ لمبائی میں لپٹا ہوتا ہے اور اندر سنڈی ہوتی ہے۔ پتے پر سفید لکیریں نظر آتی ہیں۔", "زیادہ یوریا، سایہ اور نمی والا موسم۔", "یوریا کم کریں اور کھیت کی وٹوں سے گھاس صاف کریں۔")),
    "Mite": (
        ("Tiny dots and fine web under the leaf. Leaves turn yellow or bronze.", "Hot dry weather and dust.", "Give water on time. Do not repeat the same spray again and again."),
        ("Pattay ke neeche bareek nuqtay aur jaala. Pattay peelay ya tambay jaise ho jate hain.", "Garm khushk mausam aur mitti dhool.", "Waqt par pani dein. Aik hi spray bar bar na karein."),
        ("پتے کے نیچے باریک نقطے اور جالا۔ پتے پیلے یا تانبے جیسے ہو جاتے ہیں۔", "گرم خشک موسم اور مٹی دھول۔", "وقت پر پانی دیں۔ ایک ہی سپرے بار بار نہ کریں۔")),
    "Termite": (
        ("The plant dries and pulls out easily. The root is eaten, with mud tunnels and small white insects on it.", "Dry soil and raw manure that is not rotted.", "Do not leave the field dry. Use only well-rotted manure and remove old roots."),
        ("Pauda sookh jata hai aur aasani se nikal aata hai. Jar khayi hui, us par mitti ki surang aur chhote safed keeray.", "Khushk zameen aur kachi gobar ki khad.", "Khet ko khushk na chhorein. Sirf gali sari khad dalein aur purani jarein nikaal dein."),
        ("پودا سوکھ جاتا ہے اور آسانی سے نکل آتا ہے۔ جڑ کھائی ہوئی، اس پر مٹی کی سرنگ اور چھوٹے سفید کیڑے۔", "خشک زمین اور کچی گوبر کی کھاد۔", "کھیت کو خشک نہ چھوڑیں۔ صرف گلی سڑی کھاد ڈالیں اور پرانی جڑیں نکال دیں۔")),
    "Yellow Rust": (
        ("Yellow powder in straight lines on the leaf. It comes off on your finger.", "Cool damp weather. It spreads with the wind.", "Look for the first patch and act at once. Next year sow a variety that resists rust."),
        ("Pattay par seedhi lakeeron mein peela powder. Ungli lagane par lag jata hai.", "Thanda aur nami wala mausam. Hawa se phailti hai.", "Pehla tukra nazar aate hi fauran ilaj karein. Aglay saal kungi bardasht karne wali qisam lagayein."),
        ("پتے پر سیدھی لکیروں میں پیلا پاؤڈر۔ انگلی لگانے پر لگ جاتا ہے۔", "ٹھنڈا اور نمی والا موسم۔ ہوا سے پھیلتی ہے۔", "پہلا ٹکڑا نظر آتے ہی فوراً علاج کریں۔ اگلے سال کنگی برداشت کرنے والی قسم لگائیں۔")),
    "Brown Rust": (
        ("Round orange-brown powder spots, scattered on the leaf.", "Mild damp weather. It spreads with the wind.", "Act when the first spots show. Next year sow a variety that resists rust."),
        ("Pattay par bikhray hue gol, bhooray narangi powder wale dhabbay.", "Halka garm aur nami wala mausam. Hawa se phailti hai.", "Pehle dhabbay nazar aate hi ilaj karein. Aglay saal kungi bardasht karne wali qisam lagayein."),
        ("پتے پر بکھرے ہوئے گول، بھورے نارنجی پاؤڈر والے دھبے۔", "ہلکا گرم اور نمی والا موسم۔ ہوا سے پھیلتی ہے۔", "پہلے دھبے نظر آتے ہی علاج کریں۔ اگلے سال کنگی برداشت کرنے والی قسم لگائیں۔")),
    "Rust": (
        ("Yellow, orange or brown powder on the leaf. It comes off on your finger.", "Damp weather. It spreads with the wind.", "Act when the first spots show. Next year sow a variety that resists rust."),
        ("Pattay par peela, narangi ya bhoora powder. Ungli lagane par lag jata hai.", "Nami wala mausam. Hawa se phailti hai.", "Pehle dhabbay nazar aate hi ilaj karein. Aglay saal kungi bardasht karne wali qisam lagayein."),
        ("پتے پر پیلا، نارنجی یا بھورا پاؤڈر۔ انگلی لگانے پر لگ جاتا ہے۔", "نمی والا موسم۔ ہوا سے پھیلتی ہے۔", "پہلے دھبے نظر آتے ہی علاج کریں۔ اگلے سال کنگی برداشت کرنے والی قسم لگائیں۔")),
    "Leaf Curl Virus": (
        ("Leaves curl, veins become thick, and the plant stays small.", "A virus carried by the whitefly.", "A sick plant does not get well. Pull it out early and control the whitefly."),
        ("Pattay mur jate hain, ragein moti ho jati hain aur pauda chhota reh jata hai.", "Yeh virus hai jo safed makhi phailati hai.", "Beemar pauda theek nahi hota. Isay jaldi ukhaar dein aur safed makhi ko rokein."),
        ("پتے مڑ جاتے ہیں، رگیں موٹی ہو جاتی ہیں اور پودا چھوٹا رہ جاتا ہے۔", "یہ وائرس ہے جو سفید مکھی پھیلاتی ہے۔", "بیمار پودا ٹھیک نہیں ہوتا۔ اسے جلدی اکھاڑ دیں اور سفید مکھی کو روکیں۔")),
    "Late Blight": (
        ("Dark wet-looking patches on the leaf, with white growth under it in the morning.", "Cool wet weather. It spreads very fast.", "Act the same day. Give less water, and remove and bury sick plants."),
        ("Pattay par kaale geelay jaise dhabbay, subah pattay ke neeche safed rooi si.", "Thanda aur geela mausam. Bohat tezi se phailta hai.", "Usi din ilaj karein. Pani kam karein, beemar pauday nikaal kar daba dein."),
        ("پتے پر کالے گیلے جیسے دھبے، صبح پتے کے نیچے سفید روئی سی۔", "ٹھنڈا اور گیلا موسم۔ بہت تیزی سے پھیلتا ہے۔", "اسی دن علاج کریں۔ پانی کم کریں، بیمار پودے نکال کر دبا دیں۔")),
    "Early Blight": (
        ("Brown spots with rings, like a target. Lower leaves first.", "Warm damp weather, weak plants and old crop waste.", "Remove the lower sick leaves. Do not grow the same crop in the same field every year."),
        ("Bhooray dhabbay jin mein gol daairay hote hain. Pehle neeche wale patton par.", "Garm aur nami wala mausam, kamzor pauday aur purani fasal ka kachra.", "Neeche ke beemar pattay hata dein. Har saal aik hi khet mein yehi fasal na lagayein."),
        ("بھورے دھبے جن میں گول دائرے ہوتے ہیں۔ پہلے نیچے والے پتوں پر۔", "گرم اور نمی والا موسم، کمزور پودے اور پرانی فصل کا کچرا۔", "نیچے کے بیمار پتے ہٹا دیں۔ ہر سال ایک ہی کھیت میں یہی فصل نہ لگائیں۔")),
    "Bacterial Leaf Blight": (
        ("The leaf dries from the tip and the edges, yellow like straw.", "Bacteria that spread with rain, wind and water. Too much urea makes it worse.", "Stop urea and drain the standing water. Do not let this water go to another field."),
        ("Patta nok aur kinaron se sookhta hai aur toori jaisa peela ho jata hai.", "Jaraseem hain jo barish, hawa aur pani se phailte hain. Zyada urea se barhta hai.", "Urea band karein aur khara pani nikaal dein. Yeh pani doosray khet mein na jane dein."),
        ("پتہ نوک اور کناروں سے سوکھتا ہے اور توڑی جیسا پیلا ہو جاتا ہے۔", "جراثیم ہیں جو بارش، ہوا اور پانی سے پھیلتے ہیں۔ زیادہ یوریا سے بڑھتا ہے۔", "یوریا بند کریں اور کھڑا پانی نکال دیں۔ یہ پانی دوسرے کھیت میں نہ جانے دیں۔")),
    "Sheath Blight": (
        ("Oval grey spots with a brown edge on the stem, near the water.", "Thick planting, too much urea and damp heat.", "Drain the water for a few days and stop extra urea."),
        ("Tanay par pani ke qareeb surmai baizvi dhabbay jin ka kinara bhoora hota hai.", "Ghani kaasht, zyada urea aur nami wali garmi.", "Kuch din pani nikaal dein aur faltu urea band karein."),
        ("تنے پر پانی کے قریب سرمئی بیضوی دھبے جن کا کنارہ بھورا ہوتا ہے۔", "گھنی کاشت، زیادہ یوریا اور نمی والی گرمی۔", "کچھ دن پانی نکال دیں اور فالتو یوریا بند کریں۔")),
    "Brown Spot": (
        ("Many small round brown spots on the leaf, like sesame seeds.", "Weak soil, lack of potash, dry spells or sick seed.", "Give balanced fertilizer and water on time. Use clean seed next year."),
        ("Pattay par til jaise bohat se chhote gol bhooray dhabbay.", "Kamzor zameen, potash ki kami, pani ki kami ya beemar beej.", "Mutawazan khad aur waqt par pani dein. Aglay saal saaf beej lagayein."),
        ("پتے پر تل جیسے بہت سے چھوٹے گول بھورے دھبے۔", "کمزور زمین، پوٹاش کی کمی، پانی کی کمی یا بیمار بیج۔", "متوازن کھاد اور وقت پر پانی دیں۔ اگلے سال صاف بیج لگائیں۔")),
    "False Smut": (
        ("Some grains turn into yellow or green velvet balls.", "Rain and damp weather at flowering, and too much urea.", "Spray helps only before flowering. After the balls form, remove them and do not keep this seed."),
        ("Kuch daanay peelay ya hare makhmali golay ban jate hain.", "Phool ke waqt barish aur nami, aur zyada urea.", "Spray sirf phool aane se pehle faida deta hai. Golay ban jayein to nikaal dein aur yeh beej na rakhein."),
        ("کچھ دانے پیلے یا ہرے مخملی گولے بن جاتے ہیں۔", "پھول کے وقت بارش اور نمی، اور زیادہ یوریا۔", "سپرے صرف پھول آنے سے پہلے فائدہ دیتا ہے۔ گولے بن جائیں تو نکال دیں اور یہ بیج نہ رکھیں۔")),
    "Leaf Blast": (
        ("Eye-shaped spots, grey inside with a brown edge. Later the neck of the ear can turn black and break.", "Cool nights, dew and too much urea.", "Stop urea and do not let the field dry out."),
        ("Ankh jaise dhabbay, andar se surmai aur kinara bhoora. Baad mein sittay ki gardan kaali ho kar toot sakti hai.", "Thandi raatein, os (shabnam) aur zyada urea.", "Urea band karein aur khet ko khushk na hone dein."),
        ("آنکھ جیسے دھبے، اندر سے سرمئی اور کنارہ بھورا۔ بعد میں سٹے کی گردن کالی ہو کر ٹوٹ سکتی ہے۔", "ٹھنڈی راتیں، اوس اور زیادہ یوریا۔", "یوریا بند کریں اور کھیت کو خشک نہ ہونے دیں۔")),
    "Downy Mildew": (
        ("Yellow patches on top of the leaf, grey-white growth under it.", "Cool damp weather and wet leaves.", "Remove sick leaves. Give water in the morning and leave space for air."),
        ("Pattay ke upar peelay dhabbay aur neeche safed surmai rooi.", "Thanda nami wala mausam aur geelay pattay.", "Beemar pattay hata dein. Pani subah dein aur paudon mein hawa ka rasta rakhein."),
        ("پتے کے اوپر پیلے دھبے اور نیچے سفید سرمئی روئی۔", "ٹھنڈا نمی والا موسم اور گیلے پتے۔", "بیمار پتے ہٹا دیں۔ پانی صبح دیں اور پودوں میں ہوا کا راستہ رکھیں۔")),
    "Powdery Mildew": (
        ("White powder like flour on leaves, flowers or fruit.", "Dry days with cool nights, shade and thick growth.", "Cut thick branches so that air and sun come in. Remove badly affected leaves."),
        ("Pattay, phool ya phal par aatay jaisa safed powder.", "Khushk din aur thandi raatein, saaya aur ghana pauda.", "Ghani shaakhein kaatein taake hawa aur dhoop lage. Zyada kharab pattay hata dein."),
        ("پتے، پھول یا پھل پر آٹے جیسا سفید پاؤڈر۔", "خشک دن اور ٹھنڈی راتیں، سایہ اور گھنا پودا۔", "گھنی شاخیں کاٹیں تاکہ ہوا اور دھوپ لگے۔ زیادہ خراب پتے ہٹا دیں۔")),
    "Leaf Spot": (
        ("Brown or black spots on the leaf that slowly grow and join.", "Damp weather and old fallen leaves in the field.", "Remove badly spotted leaves and clean the old crop waste."),
        ("Pattay par bhooray ya kaale dhabbay jo barh kar mil jate hain.", "Nami wala mausam aur khet mein purane giray hue pattay.", "Zyada dhabbon wale pattay hata dein aur purana kachra saaf karein."),
        ("پتے پر بھورے یا کالے دھبے جو بڑھ کر مل جاتے ہیں۔", "نمی والا موسم اور کھیت میں پرانے گرے ہوئے پتے۔", "زیادہ دھبوں والے پتے ہٹا دیں اور پرانا کچرا صاف کریں۔")),
    "Root Rot": (
        ("Plants dry up in patches. The root is brown and soft, and its skin comes off easily.", "A fungus in the soil. Standing water or strong heat makes it worse.", "Pull out dead plants and stop extra water. Next year change the crop and treat the seed."),
        ("Pauday tukriyon mein sookhte hain. Jar bhoori aur naram, chhilka aasani se utar jata hai.", "Zameen mein phaphoondi. Khara pani ya sakht garmi se barhti hai.", "Mari hue pauday ukhaar dein aur zyada pani band karein. Aglay saal fasal badlein aur beej ko dawai laga kar lagayein."),
        ("پودے ٹکڑیوں میں سوکھتے ہیں۔ جڑ بھوری اور نرم، چھلکا آسانی سے اتر جاتا ہے۔", "زمین میں پھپھوندی۔ کھڑا پانی یا سخت گرمی سے بڑھتی ہے۔", "مرے ہوئے پودے اکھاڑ دیں اور زیادہ پانی بند کریں۔ اگلے سال فصل بدلیں اور بیج کو دوا لگا کر لگائیں۔")),
    "Red Rot": (
        ("Split the cane: it is red inside with white bands and smells sour. The top leaves dry.", "Sick seed cane, and water that carries it.", "A sick cane cannot be saved. Pull it out and burn it, keep no ratoon crop, and plant healthy seed."),
        ("Ganna cheer kar dekhein: andar laal, beech mein safed pattiyan aur khatti boo. Upar ke pattay sookh jate hain.", "Beemar beej (sama) aur pani se phailta hai.", "Beemar ganna theek nahi hota. Ukhaar kar jala dein, moodhi fasal na rakhein aur sehatmand beej lagayein."),
        ("گنا چیر کر دیکھیں: اندر لال، بیچ میں سفید پٹیاں اور کھٹی بو۔ اوپر کے پتے سوکھ جاتے ہیں۔", "بیمار بیج (سمہ) اور پانی سے پھیلتا ہے۔", "بیمار گنا ٹھیک نہیں ہوتا۔ اکھاڑ کر جلا دیں، مونڈھی فصل نہ رکھیں اور صحت مند بیج لگائیں۔")),
    "Smut": (
        ("Black powder in place of the grain. In sugarcane, a long black whip at the top.", "It comes with sick seed.", "Spray now does not bring the grain back. Put sick plants in a bag and burn them. Treat the seed next year."),
        ("Daanay ki jagah kaala powder. Ganne mein upar lambi kaali chhari si nikalti hai.", "Beemar beej ke saath aati hai.", "Ab spray se daana wapis nahi aata. Beemar pauday thailay mein daal kar jala dein. Aglay saal beej ko dawai laga kar lagayein."),
        ("دانے کی جگہ کالا پاؤڈر۔ گنے میں اوپر لمبی کالی چھڑی سی نکلتی ہے۔", "بیمار بیج کے ساتھ آتی ہے۔", "اب سپرے سے دانہ واپس نہیں آتا۔ بیمار پودے تھیلے میں ڈال کر جلا دیں۔ اگلے سال بیج کو دوا لگا کر لگائیں۔")),
    "Canker": (
        ("Raised rough brown spots with a yellow ring on leaves and fruit.", "Bacteria that spread with rain and wind, and enter where insects cut the leaf.", "Cut sick twigs in dry weather and burn them. Clean the cutter after each tree."),
        ("Pattay aur phal par ubhray hue khurdaray bhooray dhabbay jin ke gird peela daaira.", "Jaraseem hain jo barish aur hawa se phailte hain aur keeray ke zakhm se andar jate hain.", "Khushk mausam mein beemar tehniyan kaat kar jala dein. Har darakht ke baad qainchi saaf karein."),
        ("پتے اور پھل پر ابھرے ہوئے کھردرے بھورے دھبے جن کے گرد پیلا دائرہ۔", "جراثیم ہیں جو بارش اور ہوا سے پھیلتے ہیں اور کیڑے کے زخم سے اندر جاتے ہیں۔", "خشک موسم میں بیمار ٹہنیاں کاٹ کر جلا دیں۔ ہر درخت کے بعد قینچی صاف کریں۔")),
    "Anthracnose": (
        ("Black sunken spots on leaves, flowers and fruit. Twigs dry from the tip.", "Rain and damp weather, and old dead twigs on the tree.", "Cut and burn dead twigs and remove fallen fruit."),
        ("Pattay, phool aur phal par kaale dhansay hue dhabbay. Tehniyan sire se sookhti hain.", "Barish aur nami, aur darakht par purani sookhi tehniyan.", "Sookhi tehniyan kaat kar jala dein aur gira hua phal uthayein."),
        ("پتے، پھول اور پھل پر کالے دھنسے ہوئے دھبے۔ ٹہنیاں سرے سے سوکھتی ہیں۔", "بارش اور نمی، اور درخت پر پرانی سوکھی ٹہنیاں۔", "سوکھی ٹہنیاں کاٹ کر جلا دیں اور گرا ہوا پھل اٹھائیں۔")),
    "Yellowing": (
        ("Leaves are yellow, but there is no insect, spot or powder on them.", "Lack of plant food, standing water or too little water.", "Look under the leaves for insects first. Correct the water, then give plant food."),
        ("Pattay peelay hain, lekin un par keera, dhabba ya powder nahi.", "Khurak ki kami, khara pani ya pani ki kami.", "Pehle pattay ke neeche keera dekh lein. Pani theek karein, phir khurak dein."),
        ("پتے پیلے ہیں، لیکن ان پر کیڑا، دھبہ یا پاؤڈر نہیں۔", "خوراک کی کمی، کھڑا پانی یا پانی کی کمی۔", "پہلے پتے کے نیچے کیڑا دیکھ لیں۔ پانی ٹھیک کریں، پھر خوراک دیں۔")),
}
_LANGS = ("en", "roman", "ur")


def brief(problem: str, lang: str) -> dict[str, str]:
    """{'sign', 'cause', 'care'}. For a rare problem from the photo model only the general sign is known."""
    row = _B.get(problem)
    if row:
        return dict(zip(("sign", "cause", "care"), row[_LANGS.index(lang)]))
    return {"sign": GROUPS[problem_group(problem)]["what"][lang], "cause": "", "care": ""}


# Pests and diseases that live only on some crops. Anything else is asked about first.
HOSTS: dict[str, set[str]] = {
    "Pink Bollworm": {"Cotton", "Okra"},
    "Stem Borer": {"Rice", "Maize", "Sugarcane", "Wheat"}, "Pink Stem Borer": {"Rice", "Maize", "Sugarcane", "Wheat"},
    "Leaf Folder": {"Rice", "Cotton", "Okra"},
    "Yellow Rust": {"Wheat"}, "Brown Rust": {"Wheat"},
    "Leaf Blast": {"Rice", "Wheat"}, "Brown Spot": {"Rice", "Maize"}, "Sheath Blight": {"Rice", "Maize"}, "False Smut": {"Rice", "Maize"},
    "Red Rot": {"Sugarcane"}, "Canker": {"Citrus", "Mango"},
    "Late Blight": {"Potato", "Tomato"}, "Early Blight": {"Potato", "Tomato", "Chili", "Eggplant"},
}


# On these crops "tela" can be aphid or jassid, so we ask. On wheat, mustard and the others it is the aphid.
TWO_TELA = {"Cotton", "Okra", "Eggplant", "Potato", "Rice"}


def on_this_crop(crop: str, problem: str) -> str:
    """'Pink worm' is the bollworm on cotton, but the pink stem borer on rice, wheat, maize and sugarcane."""
    return "Pink Stem Borer" if problem == "Pink Bollworm" and crop in HOSTS["Pink Stem Borer"] else problem


def lives_on(crop: str, problem: str) -> bool:
    return problem not in HOSTS or crop in HOSTS[problem]
