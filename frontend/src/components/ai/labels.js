// Words on the AI Help screen: English, Roman Urdu and Urdu
const L = {
  en: {
    wrong: 'This is wrong', sign: 'Signs', cause: 'Why it comes', care: 'What to do', medicine: 'Medicine from your shop', inStock: 'in stock', land: 'Land', take: 'Give', price: 'Price',
    mix: 'Mix', water: 'water', tanks: 'tanks of 20 L', how: 'How to use', warning: 'Be careful', bill: 'Make bill', others: 'Other medicines in your shop',
    noMedicine: 'Not in your shop. You can order:', seeLabel: 'See label', perPack: 'each', expires: 'Expires', guide: 'Standard dose. Match it with the label.',
    confirm: 'Confirm', cancel: 'Cancel', saving: 'Saving...', saved: 'Saved', cancelled: 'Cancelled. Nothing was saved.', replaced: 'Replaced by the new one below.', normalPrice: 'Shop price', onlyHere: 'Special price, only in this bill',
    noAnswer: 'No answer came. Press Confirm again. It will not save twice.',
    owes: 'Owes', nobody: 'Nothing due', more: 'more', status: { expired: 'Expired', expiring: 'Expiring', low: 'Low', ok: '' },
  },
  roman: {
    wrong: 'Yeh ghalat hai', sign: 'Pehchan', cause: 'Wajah', care: 'Ilaj', medicine: 'Aap ki dukan ki dawai', inStock: 'stock mein', land: 'Zameen', take: 'Kitni dein', price: 'Qeemat',
    mix: 'Milayein', water: 'pani', tanks: 'tanki (20 L)', how: 'Istemal', warning: 'Ehtiyat', bill: 'Bill banayein', others: 'Dukan mein doosri dawai',
    noMedicine: 'Dukan mein nahi hai. Yeh mangwa sakte hain:', seeLabel: 'Label dekhein', perPack: 'fi', expires: 'Expiry', guide: 'Aam miqdaar hai. Label se mila lein.',
    confirm: 'Confirm', cancel: 'Cancel', saving: 'Save ho raha hai...', saved: 'Save ho gaya', cancelled: 'Cancel ho gaya. Kuch save nahi hua.', replaced: 'Neeche naya bana hai.', normalPrice: 'Dukan ki qeemat', onlyHere: 'Khaas qeemat, sirf is bill mein',
    noAnswer: 'Jawab nahi aaya. Confirm dobara dabayein. Do dafa save nahi hoga.',
    owes: 'Udhaar', nobody: 'Koi udhaar nahi', more: 'aur', status: { expired: 'Expire', expiring: 'Expire hone wali', low: 'Kam', ok: '' },
  },
  ur: {
    wrong: 'یہ غلط ہے', sign: 'پہچان', cause: 'وجہ', care: 'علاج', medicine: 'آپ کی دکان کی دوا', inStock: 'سٹاک میں', land: 'زمین', take: 'کتنی دیں', price: 'قیمت',
    mix: 'ملائیں', water: 'پانی', tanks: 'ٹینکی (20 لیٹر)', how: 'استعمال', warning: 'احتیاط', bill: 'بل بنائیں', others: 'دکان میں دوسری دوا',
    noMedicine: 'دکان میں نہیں ہے۔ یہ منگوا سکتے ہیں:', seeLabel: 'لیبل دیکھیں', perPack: 'فی', expires: 'میعاد', guide: 'عام مقدار ہے۔ لیبل سے ملا لیں۔',
    confirm: 'تصدیق', cancel: 'منسوخ', saving: 'محفوظ ہو رہا ہے...', saved: 'محفوظ ہو گیا', cancelled: 'منسوخ ہو گیا۔ کچھ محفوظ نہیں ہوا۔', replaced: 'نیچے نیا بنا ہے۔', normalPrice: 'دکان کی قیمت', onlyHere: 'خاص قیمت، صرف اس بل میں',
    noAnswer: 'جواب نہیں آیا۔ تصدیق دوبارہ دبائیں۔ دو دفعہ محفوظ نہیں ہوگا۔',
    owes: 'ادھار', nobody: 'کوئی ادھار نہیں', more: 'اور', status: { expired: 'ایکسپائر', expiring: 'ایکسپائر ہونے والی', low: 'کم', ok: '' },
  },
}

const UNITS = {
  roman: { bottles: 'botal', packets: 'packet', bags: 'bori', pcs: 'adad', killa: 'killa', acre: 'acre', kanal: 'kanal', marla: 'marla', murabba: 'murabba', bigha: 'bigha', hectare: 'hectare' },
  ur: { bottles: 'بوتل', packets: 'پیکٹ', bags: 'بوری', pcs: 'عدد', kg: 'کلو', grams: 'گرام', ltr: 'لیٹر', ml: 'ملی لیٹر', killa: 'کلہ', acre: 'ایکڑ', kanal: 'کنال', marla: 'مرلہ', murabba: 'مربع', bigha: 'بیگھہ', hectare: 'ہیکٹر' },
}

export const words = (lang) => L[lang] || L.en
export const unitName = (unit, lang, count = 2) => UNITS[lang]?.[unit] || (count === 1 && unit?.length > 3 ? unit.replace(/s$/, '') : unit)
export const money = (n) => `Rs ${Math.round(Number(n) || 0).toLocaleString()}`
export const textDir = (lang) => (lang === 'ur' ? { dir: 'rtl', lang: 'ur', className: 'font-urdu' } : { dir: 'ltr', className: '' })
