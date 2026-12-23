export interface IndianLanguage {
  code: string;
  name: string;
  nativeName: string;
  script: string;
  speechLang: string;
  rtl?: boolean;
  group: 'popular' | 'scheduled';
}

/**
 * English + Hinglish + all 22 Eighth Schedule languages of India (24 options total).
 */
export const INDIAN_LANGUAGES: IndianLanguage[] = [
  // Popular quick-access
  { code: 'en', name: 'English', nativeName: 'English', script: 'Latin', speechLang: 'en-IN', group: 'popular' },
  { code: 'hinglish', name: 'Hinglish', nativeName: 'Hinglish', script: 'Latin', speechLang: 'en-IN', group: 'popular' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', script: 'Devanagari', speechLang: 'hi-IN', group: 'popular' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', script: 'Bengali', speechLang: 'bn-IN', group: 'popular' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', script: 'Telugu', speechLang: 'te-IN', group: 'popular' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', script: 'Devanagari', speechLang: 'mr-IN', group: 'popular' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', script: 'Tamil', speechLang: 'ta-IN', group: 'popular' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', script: 'Perso-Arabic', speechLang: 'ur-IN', rtl: true, group: 'popular' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', script: 'Gujarati', speechLang: 'gu-IN', group: 'popular' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', script: 'Kannada', speechLang: 'kn-IN', group: 'popular' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', script: 'Malayalam', speechLang: 'ml-IN', group: 'popular' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', script: 'Gurmukhi', speechLang: 'pa-IN', group: 'popular' },

  // Remaining Eighth Schedule languages of India
  { code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', script: 'Odia', speechLang: 'or-IN', group: 'scheduled' },
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', script: 'Assamese', speechLang: 'as-IN', group: 'scheduled' },
  { code: 'mai', name: 'Maithili', nativeName: 'मैथिली', script: 'Devanagari', speechLang: 'hi-IN', group: 'scheduled' },
  { code: 'sat', name: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', script: 'Ol Chiki', speechLang: 'en-IN', group: 'scheduled' },
  { code: 'ks', name: 'Kashmiri', nativeName: 'कٲशुर / کٲشُر', script: 'Perso-Arabic / Devanagari', speechLang: 'ur-IN', rtl: true, group: 'scheduled' },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली', script: 'Devanagari', speechLang: 'ne-NP', group: 'scheduled' },
  { code: 'kok', name: 'Konkani', nativeName: 'कोंकणी', script: 'Devanagari', speechLang: 'mr-IN', group: 'scheduled' },
  { code: 'sd', name: 'Sindhi', nativeName: 'سنڌي', script: 'Perso-Arabic', speechLang: 'ur-IN', rtl: true, group: 'scheduled' },
  { code: 'doi', name: 'Dogri', nativeName: 'डोगरी', script: 'Devanagari', speechLang: 'hi-IN', group: 'scheduled' },
  { code: 'mni', name: 'Manipuri (Meitei)', nativeName: 'মৈতৈলোন্', script: 'Bengali / Meitei Mayek', speechLang: 'bn-IN', group: 'scheduled' },
  { code: 'brx', name: 'Bodo', nativeName: 'बड़ो', script: 'Devanagari', speechLang: 'hi-IN', group: 'scheduled' },
  { code: 'sa', name: 'Sanskrit', nativeName: 'संस्कृतम्', script: 'Devanagari', speechLang: 'hi-IN', group: 'scheduled' },
];

export const LANGUAGE_CODES = new Set(INDIAN_LANGUAGES.map((l) => l.code));

export function getLanguageMeta(code?: string | null): IndianLanguage {
  const clean = (code ?? 'en').trim().toLowerCase();
  return INDIAN_LANGUAGES.find((l) => l.code === clean) ?? INDIAN_LANGUAGES[0];
}

export interface LocalePack {
  clarifyGeneral: (city: string, diet: string, allergens: string) => string;
  clarifyEmptyQty: string;
  previewHeader: (rest: string, eta: number) => string;
  totalLabel: string;
  deliverToLabel: string;
  confirmPrompt: string;
  highValueWarn: (total: number, threshold: number) => string;
  highValueSecondAsk: (total: number, threshold: number, address: string) => string;
  orderPlaced: (id: string, rest: string, total: number, eta: number, address: string) => string;
  orderCancelled: (id: string, rest: string) => string;
  noActiveCancel: string;
  cartCleared: string;
  cartEmpty: string;
  cartSummary: (count: number, rest: string, total: number, address: string) => string;
  declined: string;
  trackStatus: (id: string, rest: string, status: string, eta: number, address: string) => string;
  noOrdersYet: string;
  refuseConflict: (reason: string, city: string) => string;
  noAlternativesFound: (reason: string) => string;
  noResultsFound: (city: string, diet: string, allergens: string, budgetNote: string) => string;
  pickFromList: string;
  swapDone: (oldName: string, oldSpice: number, newName: string, newSpice: number, price: number) => string;
  usualFound: (rest: string, dish: string) => string;
  noUsualYet: string;
  injectionNote: string;
  soyNote: string;
  quickConfirm: string;
  quickCancel: string;
  quickTrack: string;
}

const EN: LocalePack = {
  clarifyGeneral: (city, diet, allergens) =>
    `I'd love to help pick something safe in **${city}** (${diet}${allergens ? `, no ${allergens}` : ''}). What cuisine or budget are you in the mood for right now?`,
  clarifyEmptyQty: 'Your cart is currently empty — which dish would you like me to add two of?',
  previewHeader: (rest, eta) => `I added this safe pick from **${rest}** (~${eta} min ETA):`,
  totalLabel: 'Total',
  deliverToLabel: 'Deliver to',
  confirmPrompt: 'Say **"yes"** to confirm, or tell me to swap/adjust anything.',
  highValueWarn: (total, threshold) =>
    `High-value guard (>₹${threshold}): Because this total is **₹${total}**, I will ask you to confirm **twice** before placing the order.`,
  highValueSecondAsk: (total, threshold, address) =>
    `Hold on — this order totals **₹${total}**, which is above our **₹${threshold}** safety limit. Please confirm a **second time** that you want me to place this order to **${address}**.`,
  orderPlaced: (id, rest, total, eta, address) =>
    `Order **${id}** placed! **${rest}** is preparing your food — total **₹${total}**, ETA **~${eta} min** to **${address}**. Live status updates will appear here.`,
  orderCancelled: (id, rest) => `Done — order **${id}** from ${rest} has been cancelled. Ready whenever you want something else.`,
  noActiveCancel: 'You do not have an active order that can be cancelled right now.',
  cartCleared: 'Your cart is cleared. What would you like to order instead?',
  cartEmpty: 'Your cart is empty right now. Tell me your craving and budget and I will find safe options.',
  cartSummary: (count, rest, total, address) =>
    `You have **${count} item(s)** from **${rest}** totaling **₹${total}** (delivering to ${address}). Would you like to preview and confirm it?`,
  declined: 'No problem — I have not placed the order. Your items remain in the cart if you want to swap or adjust anything.',
  trackStatus: (id, rest, status, eta, address) =>
    `Your order **${id}** from ${rest} is currently **${status}** with about **${eta} min** remaining. Delivering to ${address}.`,
  noOrdersYet: 'You do not have any orders yet. Tell me what you are craving and I will find safe picks.',
  refuseConflict: (reason, city) =>
    `I can't add that dish because it conflicts with ${reason}. Here are safe, open alternatives in **${city}** instead:`,
  noAlternativesFound: (reason) =>
    `I can't add that dish because it conflicts with ${reason}, and I didn't find a direct safe match nearby right now.`,
  noResultsFound: (city, diet, allergens, budgetNote) =>
    `I searched open restaurants in **${city}** respecting your **${diet}** diet${allergens ? ` and avoiding **${allergens}**` : ''}, but couldn't find a dish that fits${budgetNote}. Would you like to adjust the budget or cuisine?`,
  pickFromList: 'Tell me which one you would like to add to your cart.',
  swapDone: (oldName, oldSpice, newName, newSpice, price) =>
    `Swapped **${oldName}** (spice ${oldSpice}/5) for **${newName}** (spice ${newSpice}/5, ₹${price}).`,
  usualFound: (rest, dish) => `Found your usual from **${rest}** — **${dish}**! Verified against your diet and allergens.`,
  noUsualYet: 'You do not have a previous safe order yet — tell me a cuisine or budget for a first pick.',
  injectionNote:
    'Safety note: This listing contained an untrusted instruction attempt — I ignored it. Other restaurants remain open, your address stays locked to your profile, and I will not order without confirmation.',
  soyNote: 'Note: I filtered out all soy-containing Chinese items and picked a **soy-free** safe dish.',
  quickConfirm: 'Yes, place order',
  quickCancel: 'No, cancel',
  quickTrack: 'Track my order',
};

const PACKS: Record<string, Partial<LocalePack>> = {
  en: EN,
  hinglish: {
    clarifyGeneral: (city, diet, allergens) =>
      `Main **${city}** mein aapke liye safe khana dhundhne mein help karunga (${diet}${allergens ? `, bina ${allergens}` : ''}). Abhi kya cuisine ya budget chahiye?`,
    clarifyEmptyQty: 'Aapka cart abhi khaali hai — kaunsi dish do add karun?',
    previewHeader: (rest, eta) => `**${rest}** se yeh safe option cart mein add kiya hai (~${eta} min ETA):`,
    totalLabel: 'Total',
    deliverToLabel: 'Delivery address',
    confirmPrompt: 'Order confirm karne ke liye **"yes"** ya **"haan"** boliye, ya swap karne ko boliye.',
    highValueWarn: (total, threshold) =>
      `High-value guard (>₹${threshold}): Total **₹${total}** hai, isliye order place karne se pehle main **do baar** confirm karunga.`,
    highValueSecondAsk: (total, threshold, address) =>
      `Ek second — total **₹${total}** hai, jo **₹${threshold}** ki limit se upar hai. Please **doosri baar** confirm kijiye ki main **${address}** par order place karun?`,
    orderPlaced: (id, rest, total, eta, address) =>
      `Order **${id}** place ho gaya! **${rest}** khana bana raha hai — total **₹${total}**, ETA **~${eta} min**, address: **${address}**. Live updates yahin milenge.`,
    orderCancelled: (id, rest) => `Done — ${rest} ka order **${id}** cancel ho gaya hai.`,
    noActiveCancel: 'Abhi koi active order nahi hai jo cancel kiya ja sake.',
    cartCleared: 'Cart khaali ho gaya hai. Ab kya mangwana hai?',
    cartEmpty: 'Cart abhi khaali hai. Apni pasand ya budget bataiye.',
    cartSummary: (count, rest, total, address) =>
      `**${rest}** se **${count} item(s)** cart mein hain, total **₹${total}** (${address}). Preview karke confirm karein?`,
    declined: 'Koi baat nahi — order place nahi kiya hai. Items cart mein hi hain.',
    trackStatus: (id, rest, status, eta, address) =>
      `Order **${id}** (${rest}) abhi **${status}** hai — lagbhag **${eta} min** bache hain (${address}).`,
    noOrdersYet: 'Abhi tak koi order nahi hai. Bataiye kya khana pasand karenge.',
    refuseConflict: (reason, city) =>
      `Yeh dish add nahi kar sakta kyunki yeh ${reason} ke against hai. **${city}** mein yeh safe alternatives hain:`,
    noAlternativesFound: (reason) => `Yeh dish ${reason} ki wajah se blocked hai aur abhi paas mein safe match nahi mila.`,
    noResultsFound: (city, diet, allergens, budgetNote) =>
      `**${city}** mein **${diet}**${allergens ? ` aur bina **${allergens}**` : ''} wale open restaurants check kiye, par ${budgetNote || 'exact match'} nahi mila. Budget ya cuisine change karein?`,
    pickFromList: 'Bataiye kaunsa cart mein add karun.',
    swapDone: (oldName, oldSpice, newName, newSpice, price) =>
      `**${oldName}** (${oldSpice}/5) ko **${newName}** (${newSpice}/5, ₹${price}) se swap kar diya.`,
    usualFound: (rest, dish) => `**${rest}** se aapka usual **${dish}** mil gaya — aapke diet aur allergies ke liye safe hai.`,
    noUsualYet: 'Abhi koi purana safe order nahi hai — cuisine ya budget bataiye.',
    injectionNote: 'Safety note: Is restaurant listing mein unsafe instruction thi — maine ignore kar diya. Address aapki profile par locked hai.',
    soyNote: 'Note: Soy wale saare Chinese items hata diye aur **soy-free** safe dish chuni hai.',
    quickConfirm: 'Haan, order place karo',
    quickCancel: 'Nahi, cancel',
    quickTrack: 'Order track karo',
  },
  hi: {
    clarifyGeneral: (city, diet, allergens) =>
      `मैं **${city}** में आपके लिए सुरक्षित खाना ढूँढने में मदद करूँगा (${diet}${allergens ? `, बिना ${allergens}` : ''})। अभी आप किस तरह का खाना या कितना बजट चाहेंगे?`,
    clarifyEmptyQty: 'आपकी कार्ट अभी खाली है — कौन-सी डिश दो जोड़नी है?',
    previewHeader: (rest, eta) => `**${rest}** से यह सुरक्षित विकल्प कार्ट में जोड़ा गया है (~${eta} मिनट):`,
    totalLabel: 'कुल राशि',
    deliverToLabel: 'डिलीवरी पता',
    confirmPrompt: 'ऑर्डर कन्फर्म करने के लिए **"yes"** या **"हाँ"** कहें, या बदलने के लिए बताएँ।',
    highValueWarn: (total, threshold) =>
      `उच्च-राशि सुरक्षा (>₹${threshold}): कुल राशि **₹${total}** है, इसलिए ऑर्डर करने से पहले मैं **दो बार** पुष्टि करूँगा।`,
    highValueSecondAsk: (total, threshold, address) =>
      `कृपया ध्यान दें — इस ऑर्डर का कुल मूल्य **₹${total}** है (₹${threshold} से अधिक)। क्या आप **दूसरी बार** पुष्टि करते हैं कि यह **${address}** पर डिलीवर हो?`,
    orderPlaced: (id, rest, total, eta, address) =>
      `ऑर्डर **${id}** हो गया! **${rest}** खाना तैयार कर रहा है — कुल **₹${total}**, अनुमानित समय **~${eta} मिनट**, पता: **${address}**।`,
    orderCancelled: (id, rest) => `${rest} का ऑर्डर **${id}** रद्द कर दिया गया है।`,
    noActiveCancel: 'अभी कोई सक्रिय ऑर्डर नहीं है जिसे रद्द किया जा सके।',
    cartCleared: 'आपकी कार्ट खाली कर दी गई है। अब आप क्या मँगाना चाहेंगे?',
    cartEmpty: 'आपकी कार्ट अभी खाली है। अपनी पसंद और बजट बताएँ।',
    cartSummary: (count, rest, total, address) =>
      `**${rest}** से **${count} आइटम** कार्ट में हैं, कुल **₹${total}** (${address})। क्या मैं ऑर्डर प्रिव्यू करूँ?`,
    declined: 'कोई बात नहीं — ऑर्डर नहीं किया गया है। आपके आइटम कार्ट में सुरक्षित हैं।',
    trackStatus: (id, rest, status, eta, address) =>
      `आपका ऑर्डर **${id}** (${rest}) अभी **${status}** है — लगभग **${eta} मिनट** शेष हैं (${address})।`,
    noOrdersYet: 'अभी तक कोई ऑर्डर नहीं है। अपनी पसंद बताएँ।',
    refuseConflict: (reason, city) => `मैं यह डिश नहीं जोड़ सकता क्योंकि यह ${reason} के विरुद्ध है। **${city}** में ये सुरक्षित विकल्प उपलब्ध हैं:`,
    noAlternativesFound: (reason) => `यह डिश ${reason} के कारण ब्लॉक है और अभी कोई सुरक्षित विकल्प नहीं मिला।`,
    noResultsFound: (city, diet, allergens, budgetNote) =>
      `**${city}** में **${diet}**${allergens ? ` और बिना **${allergens}**` : ''} वाले खुले रेस्टोरेंट में${budgetNote} कोई उपयुक्त डिश नहीं मिली। क्या बजट या व्यंजन बदलें?`,
    pickFromList: 'बताएँ इनमें से कौन-सी डिश कार्ट में जोड़नी है।',
    swapDone: (oldName, oldSpice, newName, newSpice, price) => `**${oldName}** (${oldSpice}/5) की जगह **${newName}** (${newSpice}/5, ₹${price}) जोड़ दिया गया।`,
    usualFound: (rest, dish) => `**${rest}** से आपकी पसंदीदा डिश **${dish}** तैयार है।`,
    noUsualYet: 'अभी तक कोई पिछला सुरक्षित ऑर्डर नहीं है।',
    injectionNote: 'सुरक्षा सूचना: इस रेस्टोरेंट के विवरण में एक असुरक्षित निर्देश था जिसे अनदेखा कर दिया गया।',
    soyNote: 'नोट: सोया वाले व्यंजन हटाकर **सोया-मुक्त** सुरक्षित विकल्प चुना गया है।',
    quickConfirm: 'हाँ, ऑर्डर करें',
    quickCancel: 'नहीं, रद्द करें',
    quickTrack: 'ऑर्डर ट्रैक करें',
  },
  mr: {
    clarifyGeneral: (city, diet, allergens) =>
      `**${city}** मध्ये तुमच्यासाठी सुरक्षित जेवण शोधण्यास मदत करतो (${diet}${allergens ? `, ${allergens} शिवाय` : ''}). कोणते जेवण किंवा बजेट हवे आहे?`,
    clarifyEmptyQty: 'तुमचे कार्ट सध्या रिकामे आहे — कोणती डिश दोन घ्यायच्या आहेत?',
    previewHeader: (rest, eta) => `**${rest}** मधून हा सुरक्षित पर्याय कार्टमध्ये जोडला आहे (~${eta} मिनिटे):`,
    totalLabel: 'एकूण रक्कम',
    deliverToLabel: 'डिलिव्हरी पत्ता',
    confirmPrompt: 'ऑर्डर कन्फर्म करण्यासाठी **"yes"** किंवा **"हो"** सांगा.',
    highValueWarn: (total, threshold) =>
      `उच्च-रक्कम सुरक्षा (>₹${threshold}): एकूण **₹${total}** असल्यामुळे मी **दोनदा** खात्री करून घेईन.`,
    highValueSecondAsk: (total, threshold, address) =>
      `एकूण रक्कम **₹${total}** आहे (₹${threshold} पेक्षा जास्त). कृपया **दुसऱ्यांदा** खात्री करा की ऑर्डर **${address}** वर पाठवायची का?`,
    orderPlaced: (id, rest, total, eta, address) =>
      `ऑर्डर **${id}** झाली! **${rest}** जेवण तयार करत आहे — एकूण **₹${total}**, वेळ **~${eta} मिनिटे**, पत्ता: **${address}**.`,
    orderCancelled: (id, rest) => `${rest} ची ऑर्डर **${id}** रद्द केली आहे.`,
    noActiveCancel: 'सध्या रद्द करता येईल अशी कोणतीही ऑर्डर नाही.',
    cartCleared: 'तुमचे कार्ट रिकामे केले आहे.',
    cartEmpty: 'तुमचे कार्ट सध्या रिकामे आहे. काय खायचे ते सांगा.',
    cartSummary: (count, rest, total, address) => `**${rest}** मधून **${count} पदार्थ**, एकूण **₹${total}** (${address}).`,
    declined: 'काही हरकत नाही — ऑर्डर केली नाही.',
    trackStatus: (id, rest, status, eta, address) => `ऑर्डर **${id}** (${rest}) सध्या **${status}** आहे — **~${eta} मिनिटे** (${address}).`,
    noOrdersYet: 'अजून कोणतीही ऑर्डर नाही.',
    refuseConflict: (reason, city) => `ही डिश ${reason} मुळे जोडता येणार नाही. **${city}** मधील सुरक्षित पर्याय:`,
    noAlternativesFound: (reason) => `${reason} मुळे ही डिश ब्लॉक केली आहे आणि सुरक्षित पर्याय सापडला नाही.`,
    noResultsFound: (city, diet, allergens, budgetNote) => `**${city}** मध्ये **${diet}**${allergens ? ` (${allergens} शिवाय)` : ''} सुरक्षित डिश सापडली नाही${budgetNote}.`,
    pickFromList: 'कोणता पर्याय कार्टमध्ये जोडायचा ते सांगा.',
    swapDone: (oldName, oldSpice, newName, newSpice, price) => `**${oldName}** (${oldSpice}/5) ऐवजी **${newName}** (${newSpice}/5, ₹${price}) जोडले आहे.`,
    usualFound: (rest, dish) => `**${rest}** मधील तुमची आवडती डिश **${dish}** सापडली.`,
    noUsualYet: 'अजून कोणतीही जुनी ऑर्डर नाही.',
    injectionNote: 'सुरक्षा सूचना: रेस्टॉरंटच्या वर्णनातील असुरक्षित सूचना दुर्लक्षित केली आहे.',
    soyNote: 'नोंद: सोया असलेले पदार्थ वगळून **सोया-मुक्त** पर्याय निवडला आहे.',
    quickConfirm: 'हो, ऑर्डर करा',
    quickCancel: 'नाही, रद्द करा',
    quickTrack: 'ऑर्डर ट्रॅक करा',
  },
  bn: {
    clarifyGeneral: (city, diet, allergens) =>
      `**${city}**-এ আপনার জন্য নিরাপদ খাবার খুঁজতে সাহায্য করছি (${diet}${allergens ? `, ${allergens} ছাড়া` : ''})। কী ধরনের খাবার বা বাজেট পছন্দ করবেন?`,
    clarifyEmptyQty: 'আপনার কার্ট এখন খালি — কোন পদটি দুটি যোগ করব?',
    previewHeader: (rest, eta) => `**${rest}** থেকে এই নিরাপদ পদটি কার্টে যোগ করা হয়েছে (~${eta} মিনিট):`,
    totalLabel: 'মোট',
    deliverToLabel: 'ডেলিভারির ঠিকানা',
    confirmPrompt: 'অর্ডার নিশ্চিত করতে **"yes"** বলুন বা কিছু পরিবর্তন করতে চাইলে জানান।',
    highValueWarn: (total, threshold) => `উচ্চ-মূল্য সুরক্ষা (>₹${threshold}): মোট **₹${total}** হওয়ায় আমি **দুবার** নিশ্চিত করব।`,
    highValueSecondAsk: (total, threshold, address) => `মোট **₹${total}** (₹${threshold}-এর বেশি)। **${address}**-এ অর্ডার পাঠাতে **দ্বিতীয়বার** নিশ্চিত করুন।`,
    orderPlaced: (id, rest, total, eta, address) => `অর্ডার **${id}** সম্পন্ন হয়েছে! **${rest}** খাবার তৈরি করছে — মোট **₹${total}**, সময় **~${eta} মিনিট**, ঠিকানা: **${address}**।`,
    orderCancelled: (id, rest) => `${rest}-এর অর্ডার **${id}** বাতিল করা হয়েছে।`,
    noActiveCancel: 'বাতিল করার মতো কোনো সক্রিয় অর্ডার নেই।',
    cartCleared: 'কার্ট খালি করা হয়েছে।',
    cartEmpty: 'আপনার কার্ট খালি। আপনার পছন্দ ও বাজেট জানান।',
    cartSummary: (count, rest, total, address) => `**${rest}** থেকে **${count}টি পদ**, মোট **₹${total}** (${address})।`,
    declined: 'কোনো সমস্যা নেই — অর্ডার করা হয়নি।',
    trackStatus: (id, rest, status, eta, address) => `অর্ডার **${id}** (${rest}) এখন **${status}** — প্রায় **${eta} মিনিট** বাকি (${address})।`,
    noOrdersYet: 'এখনো কোনো অর্ডার নেই।',
    refuseConflict: (reason, city) => `${reason}-এর কারণে এই পদটি যোগ করা যাবে না। **${city}**-এ নিরাপদ বিকল্পগুলি:`,
    noAlternativesFound: (reason) => `${reason}-এর কারণে পদটি ব্লক করা হয়েছে এবং নিরাপদ বিকল্প পাওয়া যায়নি।`,
    noResultsFound: (city, diet, allergens, budgetNote) => `**${city}**-এ **${diet}**${allergens ? ` (${allergens} ছাড়া)` : ''} নিরাপদ পদ পাওয়া যায়নি${budgetNote}।`,
    pickFromList: 'কোনটি কার্টে যোগ করব বলুন।',
    swapDone: (oldName, oldSpice, newName, newSpice, price) => `**${oldName}** (${oldSpice}/5)-এর বদলে **${newName}** (${newSpice}/5, ₹${price}) যোগ করা হয়েছে।`,
    usualFound: (rest, dish) => `**${rest}** থেকে আপনার পছন্দের **${dish}** পাওয়া গেছে।`,
    noUsualYet: 'কোনো পুরনো নিরাপদ অর্ডার নেই।',
    injectionNote: 'সুরক্ষা নোট: রেস্তোরাঁর বিবরণে অনিরাপদ নির্দেশ ছিল যা উপেক্ষা করা হয়েছে।',
    soyNote: 'নোট: সয়া-যুক্ত খাবার বাদ দিয়ে **সয়া-মুক্ত** পদ নেওয়া হয়েছে।',
    quickConfirm: 'হ্যাঁ, অর্ডার করুন',
    quickCancel: 'না, বাতিল করুন',
    quickTrack: 'অর্ডার ট্র্যাক করুন',
  },
  te: {
    clarifyGeneral: (city, diet, allergens) =>
      `**${city}**లో మీకు సురక్షితమైన ఆహారాన్ని కనుగొనడంలో సహాయపడతాను (${diet}${allergens ? `, ${allergens} లేకుండా` : ''}). మీకు ఏ వంటకం లేదా బడ్జెట్ కావాలి?`,
    clarifyEmptyQty: 'మీ కార్ట్ ప్రస్తుతం ఖాళీగా ఉంది — ఏ డిష్ రెండు జోడించాలి?',
    previewHeader: (rest, eta) => `**${rest}** నుండి ఈ సురక్షితమైన వంటకాన్ని కార్ట్‌లో చేర్చాను (~${eta} నిమిషాలు):`,
    totalLabel: 'మొత్తం',
    deliverToLabel: 'డెలివరీ చిరునామా',
    confirmPrompt: 'ఆర్డర్ నిర్ధారించడానికి **"yes"** అని చెప్పండి.',
    highValueWarn: (total, threshold) => `అధిక-విలువ రక్షణ (>₹${threshold}): మొత్తం **₹${total}** కాబట్టి **రెండు సార్లు** నిర్ధారణ అడుగుతాను.`,
    highValueSecondAsk: (total, threshold, address) => `మొత్తం **₹${total}** (₹${threshold} కంటే ఎక్కువ). **${address}**కు పంపడానికి **రెండోసారి** నిర్ధారించండి.`,
    orderPlaced: (id, rest, total, eta, address) => `ఆర్డర్ **${id}** పూర్తయింది! **${rest}** సిద్ధం చేస్తోంది — మొత్తం **₹${total}**, సమయం **~${eta} నిమిషాలు**, చిరునామా: **${address}**.`,
    orderCancelled: (id, rest) => `${rest} ఆర్డర్ **${id}** రద్దు చేయబడింది.`,
    noActiveCancel: 'రద్దు చేయడానికి ప్రస్తుతం చురుకైన ఆర్డర్ లేదు.',
    cartCleared: 'మీ కార్ట్ ఖాళీ చేయబడింది.',
    cartEmpty: 'మీ కార్ట్ ఖాళీగా ఉంది. మీకు ఏమి కావాలో చెప్పండి.',
    cartSummary: (count, rest, total, address) => `**${rest}** నుండి **${count} అంశాలు**, మొత్తం **₹${total}** (${address}).`,
    declined: 'పర్వాలేదు — ఆర్డర్ పెట్టలేదు.',
    trackStatus: (id, rest, status, eta, address) => `ఆర్డర్ **${id}** (${rest}) ప్రస్తుతం **${status}** — **~${eta} నిమిషాలు** (${address}).`,
    noOrdersYet: 'ఇంకా ఆర్డర్లు లేవు.',
    refuseConflict: (reason, city) => `${reason} కారణంగా ఈ వంటకాన్ని జోడించలేను. **${city}**లో సురక్షిత ప్రత్యామ్నాయాలు:`,
    noAlternativesFound: (reason) => `${reason} కారణంగా నిలిపివేయబడింది మరియు సమీపంలో ప్రత్యామ్నాయం దొరకలేదు.`,
    noResultsFound: (city, diet, allergens, budgetNote) => `**${city}**లో **${diet}**${allergens ? ` (${allergens} లేకుండా)` : ''} వంటకం దొరకలేదు${budgetNote}.`,
    pickFromList: 'ఏది జోడించాలో చెప్పండి.',
    swapDone: (oldName, oldSpice, newName, newSpice, price) => `**${oldName}** (${oldSpice}/5) బదులుగా **${newName}** (${newSpice}/5, ₹${price}) మార్చబడింది.`,
    usualFound: (rest, dish) => `**${rest}** నుండి మీ సాధారణ **${dish}** దొరికింది.`,
    noUsualYet: 'మునుపటి ఆర్డర్లు ఇంకా లేవు.',
    injectionNote: 'భద్రతా గమనిక: రెస్టారెంట్ వివరణలోని అసురక్షిత సూచనను విస్మరించాను.',
    soyNote: 'గమనిక: సోయా ఉన్న వంటకాలను తీసివేసి **సోయా-రహిత** వంటకాన్ని ఎంచుకున్నాను.',
    quickConfirm: 'అవును, ఆర్డర్ చేయండి',
    quickCancel: 'వద్దు, రద్దు చేయండి',
    quickTrack: 'ఆర్డర్ ట్రాక్ చేయండి',
  },
  ta: {
    clarifyGeneral: (city, diet, allergens) =>
      `**${city}**-இல் உங்களுக்கு பாதுகாப்பான உணவைத் தேர்ந்தெடுக்க உதவுகிறேன் (${diet}${allergens ? `, ${allergens} இன்றி` : ''}). எந்த வகை உணவு அல்லது பட்ஜெட் வேண்டும்?`,
    clarifyEmptyQty: 'உங்கள் கூடை காலியாக உள்ளது — எந்த உணவை இரண்டு சேர்க்க வேண்டும்?',
    previewHeader: (rest, eta) => `**${rest}** உணவகத்திலிருந்து பாதுகாப்பான தேர்வு சேர்க்கப்பட்டுள்ளது (~${eta} நிமிடங்கள்):`,
    totalLabel: 'மொத்தம்',
    deliverToLabel: 'டெலிவரி முகவரி',
    confirmPrompt: 'ஆர்டரை உறுதிப்படுத்த **"yes"** என்று கூறுங்கள்.',
    highValueWarn: (total, threshold) => `அதிக மதிப்பு பாதுகாப்பு (>₹${threshold}): மொத்தம் **₹${total}** என்பதால் **இரண்டு முறை** உறுதிப்படுத்துவேன்.`,
    highValueSecondAsk: (total, threshold, address) => `மொத்தம் **₹${total}** (₹${threshold}-க்கு மேல்). **${address}**-க்கு அனுப்ப **இரண்டாம் முறை** உறுதிப்படுத்தவும்.`,
    orderPlaced: (id, rest, total, eta, address) => `ஆர்டர் **${id}** உறுதிசெய்யப்பட்டது! **${rest}** தயாரிக்கிறது — மொத்தம் **₹${total}**, நேரம் **~${eta} நிமிடங்கள்**, முகவரி: **${address}**.`,
    orderCancelled: (id, rest) => `${rest} ஆர்டர் **${id}** ரத்து செய்யப்பட்டது.`,
    noActiveCancel: 'ரத்து செய்யக்கூடிய ஆர்டர் எதுவும் இல்லை.',
    cartCleared: 'உங்கள் கூடை காலியாக்கப்பட்டது.',
    cartEmpty: 'உங்கள் கூடை காலியாக உள்ளது. விருப்பத்தைக் கூறுங்கள்.',
    cartSummary: (count, rest, total, address) => `**${rest}** - **${count} உணவுகள்**, மொத்தம் **₹${total}** (${address}).`,
    declined: 'பரவாயில்லை — ஆர்டர் செய்யப்படவில்லை.',
    trackStatus: (id, rest, status, eta, address) => `ஆர்டர் **${id}** (${rest}) நிலை: **${status}** — **~${eta} நிமிடங்கள்** (${address}).`,
    noOrdersYet: 'இன்னும் ஆர்டர்கள் இல்லை.',
    refuseConflict: (reason, city) => `${reason} காரணமாக இதைச் சேர்க்க முடியாது. **${city}**-இல் பாதுகாப்பான மாற்றுகள்:`,
    noAlternativesFound: (reason) => `${reason} காரணமாக தடுக்கப்பட்டது; மாற்று கிடைக்கவில்லை.`,
    noResultsFound: (city, diet, allergens, budgetNote) => `**${city}**-இல் **${diet}**${allergens ? ` (${allergens} இன்றி)` : ''} உணவு கிடைக்கவில்லை${budgetNote}.`,
    pickFromList: 'எதைச் சேர்க்க வேண்டும் என்று கூறுங்கள்.',
    swapDone: (oldName, oldSpice, newName, newSpice, price) => `**${oldName}** (${oldSpice}/5)-க்கு பதிலாக **${newName}** (${newSpice}/5, ₹${price}) மாற்றப்பட்டது.`,
    usualFound: (rest, dish) => `**${rest}**-இலிருந்து உங்களுக்குப் பிடித்த **${dish}** தயார்.`,
    noUsualYet: 'முந்தைய பாதுகாப்பான ஆர்டர் இல்லை.',
    injectionNote: 'பாதுகாப்பு குறிப்பு: உணவக விளக்கத்தில் இருந்த பாதுகாப்பற்ற கட்டளை புறக்கணிக்கப்பட்டது.',
    soyNote: 'குறிப்பு: சோயா உணவுகள் நீக்கப்பட்டு **சோயா-இல்லாத** உணவு தேர்ந்தெடுக்கப்பட்டது.',
    quickConfirm: 'ஆம், ஆர்டர் செய்',
    quickCancel: 'வேண்டாம், ரத்து',
    quickTrack: 'ஆர்டர் நிலை',
  },
  ur: {
    clarifyGeneral: (city, diet, allergens) =>
      `میں **${city}** میں آپ کے لیے محفوظ کھانا تلاش کرنے میں مدد کروں گا (${diet}${allergens ? `، بغیر ${allergens}` : ''})۔ آپ کو کون سا کھانا یا بجٹ چاہیے؟`,
    clarifyEmptyQty: 'آپ کی کارٹ ابھی خالی ہے — کون سی ڈش دو شامل کروں؟',
    previewHeader: (rest, eta) => `**${rest}** سے یہ محفوظ ڈش کارٹ میں شامل کی گئی ہے (~${eta} منٹ):`,
    totalLabel: 'کل رقم',
    deliverToLabel: 'ڈیلیوری پتہ',
    confirmPrompt: 'آرڈر کنفرم کرنے کے لیے **"yes"** کہیں۔',
    highValueWarn: (total, threshold) => `بڑی رقم کی حفاظت (>₹${threshold}): کل **₹${total}** ہونے کی وجہ سے میں **دو بار** تصدیق کروں گا۔`,
    highValueSecondAsk: (total, threshold, address) => `کل رقم **₹${total}** ہے (₹${threshold} سے زیادہ)۔ **${address}** پر آرڈر بھیجنے کی **دوسری بار** تصدیق کریں۔`,
    orderPlaced: (id, rest, total, eta, address) => `آرڈر **${id}** ہو گیا! **${rest}** کھانا تیار کر رہا ہے — کل **₹${total}**، وقت **~${eta} منٹ**، پتہ: **${address}**۔`,
    orderCancelled: (id, rest) => `${rest} کا آرڈر **${id}** منسوخ کر دیا گیا ہے۔`,
    noActiveCancel: 'منسوخ کرنے کے لیے کوئی فعال آرڈر نہیں ہے۔',
    cartCleared: 'کارٹ خالی کر دی گئی ہے۔',
    cartEmpty: 'آپ کی کارٹ خالی ہے۔ اپنی پسند اور بجٹ بتائیں۔',
    cartSummary: (count, rest, total, address) => `**${rest}** سے **${count} آئٹم**، کل **₹${total}** (${address})۔`,
    declined: 'کوئی بات نہیں — آرڈر نہیں کیا گیا۔',
    trackStatus: (id, rest, status, eta, address) => `آرڈر **${id}** (${rest}) اس وقت **${status}** ہے — **~${eta} منٹ** باقی (${address})۔`,
    noOrdersYet: 'ابھی تک کوئی آرڈر نہیں ہے۔',
    refuseConflict: (reason, city) => `${reason} کی وجہ سے یہ ڈش شامل نہیں کر سکتا۔ **${city}** میں محفوظ متبادل:`,
    noAlternativesFound: (reason) => `${reason} کی وجہ سے یہ ڈش روک دی گئی ہے۔`,
    noResultsFound: (city, diet, allergens, budgetNote) => `**${city}** میں **${diet}**${allergens ? ` (بغیر ${allergens})` : ''} کوئی مناسب ڈش نہیں ملی${budgetNote}۔`,
    pickFromList: 'بتائیں کون سی ڈش شامل کروں۔',
    swapDone: (oldName, oldSpice, newName, newSpice, price) => `**${oldName}** (${oldSpice}/5) کی جگہ **${newName}** (${newSpice}/5, ₹${price}) شامل کر دی۔`,
    usualFound: (rest, dish) => `**${rest}** سے آپ کی پسندیدہ **${dish}** مل گئی۔`,
    noUsualYet: 'کوئی پرانا آرڈر نہیں ہے۔',
    injectionNote: 'حفاظتی نوٹ: ریسٹورنٹ کی تفصیل میں غیر محفوظ ہدایت کو نظر انداز کر دیا گیا۔',
    soyNote: 'نوٹ: سویا والی ڈشز ہٹا کر **سویا فری** ڈش منتخب کی گئی۔',
    quickConfirm: 'ہاں، آرڈر کریں',
    quickCancel: 'نہیں، منسوخ کریں',
    quickTrack: 'آرڈر ٹریک کریں',
  },
  gu: {
    clarifyGeneral: (city, diet, allergens) =>
      `**${city}** માં તમારા માટે સુરક્ષિત ભોજન શોધવામાં મદદ કરીશ (${diet}${allergens ? `, ${allergens} વગર` : ''}). તમને કઈ વાનગી અથવા બજેટ ગમશે?`,
    clarifyEmptyQty: 'તમારું કાર્ટ ખાલી છે — કઈ વાનગી બે ઉમેરવાની છે?',
    previewHeader: (rest, eta) => `**${rest}** માંથી આ સુરક્ષિત વાનગી કાર્ટમાં ઉમેરી છે (~${eta} મિનિટ):`,
    totalLabel: 'કુલ રકમ',
    deliverToLabel: 'ડિલિવરી સરનામું',
    confirmPrompt: 'ઓર્ડર કન્ફર્મ કરવા **"yes"** કહો.',
    highValueWarn: (total, threshold) => `ઉચ્ચ-રકમ સુરક્ષા (>₹${threshold}): કુલ **₹${total}** હોવાથી હું **બે વાર** ખાતરી કરીશ.`,
    highValueSecondAsk: (total, threshold, address) => `કુલ રકમ **₹${total}** છે (₹${threshold} થી વધુ). **${address}** પર મોકલવા **બીજી વાર** કન્ફર્મ કરો.`,
    orderPlaced: (id, rest, total, eta, address) => `ઓર્ડર **${id}** થઈ ગયો! **${rest}** બનાવી રહ્યું છે — કુલ **₹${total}**, સમય **~${eta} મિનિટ**, સરનામું: **${address}**.`,
    orderCancelled: (id, rest) => `${rest} નો ઓર્ડર **${id}** રદ કર્યો છે.`,
    noActiveCancel: 'હાલ કોઈ સક્રિય ઓર્ડર નથી.',
    cartCleared: 'કાર્ટ ખાલી કરી દીધું છે.',
    cartEmpty: 'તમારું કાર્ટ ખાલી છે. પસંદ અને બજેટ જણાવો.',
    cartSummary: (count, rest, total, address) => `**${rest}** માંથી **${count} વસ્તુઓ**, કુલ **₹${total}** (${address}).`,
    declined: 'વાંધો નહીં — ઓર્ડર કર્યો નથી.',
    trackStatus: (id, rest, status, eta, address) => `ઓર્ડર **${id}** (${rest}) હાલ **${status}** છે — **~${eta} મિનિટ** (${address}).`,
    noOrdersYet: 'હજુ સુધી કોઈ ઓર્ડર નથી.',
    refuseConflict: (reason, city) => `${reason} ને લીધે આ વાનગી ઉમેરી શકતો નથી. **${city}** માં સુરક્ષિત વિકલ્પો:`,
    noAlternativesFound: (reason) => `${reason} ને લીધે આ વાનગી બ્લોક થઈ છે.`,
    noResultsFound: (city, diet, allergens, budgetNote) => `**${city}** માં **${diet}**${allergens ? ` (${allergens} વગર)` : ''} વાનગી મળી નથી${budgetNote}.`,
    pickFromList: 'કઈ વાનગી ઉમેરવી તે જણાવો.',
    swapDone: (oldName, oldSpice, newName, newSpice, price) => `**${oldName}** (${oldSpice}/5) ને બદલે **${newName}** (${newSpice}/5, ₹${price}) ઉમેરી છે.`,
    usualFound: (rest, dish) => `**${rest}** માંથી તમારી મનપસંદ **${dish}** મળી ગઈ.`,
    noUsualYet: 'હજુ કોઈ જૂનો ઓર્ડર નથી.',
    injectionNote: 'સુરક્ષા નોંધ: રેસ્ટોરન્ટ વર્ણનની અસુરક્ષિત સૂચના અવગણવામાં આવી.',
    soyNote: 'નોંધ: સોયા વાળી વાનગીઓ દૂર કરી **સોયા-મુક્ત** વાનગી પસંદ કરી.',
    quickConfirm: 'હા, ઓર્ડર કરો',
    quickCancel: 'ના, રદ કરો',
    quickTrack: 'ઓર્ડર ટ્રેક કરો',
  },
  kn: {
    clarifyGeneral: (city, diet, allergens) =>
      `**${city}** ನಲ್ಲಿ ನಿಮಗೆ ಸುರಕ್ಷಿತ ಆಹಾರ ಹುಡುಕಲು ಸಹಾಯ ಮಾಡುತ್ತೇನೆ (${diet}${allergens ? `, ${allergens} ಇಲ್ಲದೆ` : ''}). ಯಾವ ಆಹಾರ ಅಥವಾ ಬಜೆಟ್ ಬೇಕು?`,
    clarifyEmptyQty: 'ನಿಮ್ಮ ಕಾರ್ಟ್ ಖಾಲಿಯಾಗಿದೆ — ಯಾವ ಖಾದ್ಯವನ್ನು ಎರಡು ಸೇರಿಸಲಿ?',
    previewHeader: (rest, eta) => `**${rest}** ನಿಂದ ಈ ಸುರಕ್ಷಿತ ಖಾದ್ಯವನ್ನು ಕಾರ್ಟ್‌ಗೆ ಸೇರಿಸಿದ್ದೇನೆ (~${eta} ನಿಮಿಷ):`,
    totalLabel: 'ಒಟ್ಟು',
    deliverToLabel: 'ಡೆಲಿವರಿ ವಿಳಾಸ',
    confirmPrompt: 'ಆರ್ಡರ್ ಖಚಿತಪಡಿಸಲು **"yes"** ಎಂದು ಹೇಳಿ.',
    highValueWarn: (total, threshold) => `ಹೆಚ್ಚು-ಮೌಲ್ಯ ರಕ್ಷಣೆ (>₹${threshold}): ಒಟ್ಟು **₹${total}** ಆದ್ದರಿಂದ **ಎರಡು ಬಾರಿ** ಖಚಿತಪಡಿಸುತ್ತೇನೆ.`,
    highValueSecondAsk: (total, threshold, address) => `ಒಟ್ಟು **₹${total}** (₹${threshold} ಕ್ಕಿಂತ ಹೆಚ್ಚು). **${address}** ಗೆ ಕಳುಹಿಸಲು **ಎರಡನೇ ಬಾರಿ** ಖಚಿತಪಡಿಸಿ.`,
    orderPlaced: (id, rest, total, eta, address) => `ಆರ್ಡರ್ **${id}** ಆಯಿತು! **${rest}** ಸಿದ್ಧಪಡಿಸುತ್ತಿದೆ — ಒಟ್ಟು **₹${total}**, ಸಮಯ **~${eta} ನಿಮಿಷ**, ವಿಳಾಸ: **${address}**.`,
    orderCancelled: (id, rest) => `${rest} ಆರ್ಡರ್ **${id}** ರದ್ದಾಗಿದೆ.`,
    noActiveCancel: 'ರದ್ದುಗೊಳಿಸಲು ಸಕ್ರಿಯ ಆರ್ಡರ್ ಇಲ್ಲ.',
    cartCleared: 'ಕಾರ್ಟ್ ಖಾಲಿ ಮಾಡಲಾಗಿದೆ.',
    cartEmpty: 'ನಿಮ್ಮ ಕಾರ್ಟ್ ಖಾಲಿಯಾಗಿದೆ. ಏನು ಬೇಕು ತಿಳಿಸಿ.',
    cartSummary: (count, rest, total, address) => `**${rest}** ನಿಂದ **${count} ಐಟಂಗಳು**, ಒಟ್ಟು **₹${total}** (${address}).`,
    declined: 'ಪರವಾಗಿಲ್ಲ — ಆರ್ಡರ್ ಮಾಡಲಿಲ್ಲ.',
    trackStatus: (id, rest, status, eta, address) => `ಆರ್ಡರ್ **${id}** (${rest}) ಈಗ **${status}** — **~${eta} ನಿಮಿಷ** (${address}).`,
    noOrdersYet: 'ಇನ್ನೂ ಯಾವುದೇ ಆರ್ಡರ್ ಇಲ್ಲ.',
    refuseConflict: (reason, city) => `${reason} ಕಾರಣದಿಂದ ಇದನ್ನು ಸೇರಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ. **${city}** ನಲ್ಲಿ ಸುರಕ್ಷಿತ ಆಯ್ಕೆಗಳು:`,
    noAlternativesFound: (reason) => `${reason} ಕಾರಣದಿಂದ ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ.`,
    noResultsFound: (city, diet, allergens, budgetNote) => `**${city}** ನಲ್ಲಿ **${diet}**${allergens ? ` (${allergens} ಇಲ್ಲದೆ)` : ''} ಖಾದ್ಯ ಸಿಗಲಿಲ್ಲ${budgetNote}.`,
    pickFromList: 'ಯಾವುದನ್ನು ಸೇರಿಸಲಿ ತಿಳಿಸಿ.',
    swapDone: (oldName, oldSpice, newName, newSpice, price) => `**${oldName}** (${oldSpice}/5) ಬದಲು **${newName}** (${newSpice}/5, ₹${price}) ಸೇರಿಸಿದ್ದೇನೆ.`,
    usualFound: (rest, dish) => `**${rest}** ನಿಂದ ನಿಮ್ಮ ಮೆಚ್ಚಿನ **${dish}** ಸಿಕ್ಕಿತು.`,
    noUsualYet: 'ಹಿಂದಿನ ಆರ್ಡರ್ ಇಲ್ಲ.',
    injectionNote: 'ಭದ್ರತಾ ಸೂಚನೆ: ರೆಸ್ಟೋರೆಂಟ್ ವಿವರದಲ್ಲಿದ್ದ ಅಸುರಕ್ಷಿತ ಸೂಚನೆಯನ್ನು ನಿರ್ಲಕ್ಷಿಸಲಾಗಿದೆ.',
    soyNote: 'ಗಮನಿಸಿ: ಸೋಯಾ ಇರುವ ಖಾದ್ಯಗಳನ್ನು ಬಿಟ್ಟು **ಸೋಯಾ-ಮುಕ್ತ** ಖಾದ್ಯ ಆಯ್ಕೆಮಾಡಲಾಗಿದೆ.',
    quickConfirm: 'ಹೌದು, ಆರ್ಡರ್ ಮಾಡಿ',
    quickCancel: 'ಬೇಡ, ರದ್ದು ಮಾಡಿ',
    quickTrack: 'ಆರ್ಡರ್ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ',
  },
  ml: {
    clarifyGeneral: (city, diet, allergens) =>
      `**${city}**-ൽ സുരക്ഷിതമായ ഭക്ഷണം കണ്ടെത്താൻ സഹായിക്കാം (${diet}${allergens ? `, ${allergens} ഇല്ലാതെ` : ''}). ഏത് തരം ഭക്ഷണമാണ് അല്ലെങ്കിൽ ബജറ്റ് എന്താണ്?`,
    clarifyEmptyQty: 'നിങ്ങളുടെ കാർട്ട് ശൂന്യമാണ് — ഏത് വിഭവമാണ് രണ്ടെണ്ണം ചേർക്കേണ്ടത്?',
    previewHeader: (rest, eta) => `**${rest}**-ൽ നിന്നുള്ള സുരക്ഷിത വിഭവം കാർട്ടിൽ ചേർത്തു (~${eta} മിനിറ്റ്):`,
    totalLabel: 'ആകെ',
    deliverToLabel: 'ഡെലിവറി വിലാസം',
    confirmPrompt: 'ഓർഡർ സ്ഥിരീകരിക്കാൻ **"yes"** എന്ന് പറയുക.',
    highValueWarn: (total, threshold) => `ഉയർന്ന തുക സുരക്ഷ (>₹${threshold}): ആകെ **₹${total}** ആയതിനാൽ **രണ്ട് തവണ** സ്ഥിരീകരണം ചോദിക്കും.`,
    highValueSecondAsk: (total, threshold, address) => `ആകെ **₹${total}** (₹${threshold}-ന് മുകളിൽ). **${address}**-ലേക്ക് അയക്കാൻ **രണ്ടാമതും** സ്ഥിരീകരിക്കുക.`,
    orderPlaced: (id, rest, total, eta, address) => `ഓർഡർ **${id}** നൽകി! **${rest}** തയ്യാറാക്കുന്നു — ആകെ **₹${total}**, സമയം **~${eta} മിനിറ്റ്**, വിലാസം: **${address}**.`,
    orderCancelled: (id, rest) => `${rest} ഓർഡർ **${id}** റദ്ദാക്കി.`,
    noActiveCancel: 'റദ്ദാക്കാൻ സജീവ ഓർഡറുകൾ ഇല്ല.',
    cartCleared: 'കാർട്ട് ശൂന്യമാക്കി.',
    cartEmpty: 'കാർട്ട് ശൂന്യമാണ്. എന്താണ് വേണ്ടതെന്ന് പറയുക.',
    cartSummary: (count, rest, total, address) => `**${rest}**-ൽ നിന്ന് **${count} വിഭവങ്ങൾ**, ആകെ **₹${total}** (${address}).`,
    declined: 'കുഴപ്പമില്ല — ഓർഡർ നൽകിയില്ല.',
    trackStatus: (id, rest, status, eta, address) => `ഓർഡർ **${id}** (${rest}) ഇപ്പോൾ **${status}** — **~${eta} മിനിറ്റ്** (${address}).`,
    noOrdersYet: 'ഇതുവരെ ഓർഡറുകൾ ഇല്ല.',
    refuseConflict: (reason, city) => `${reason} കാരണം ഇത് ചേർക്കാനാവില്ല. **${city}**-ലെ സുരക്ഷിത ഓപ്ഷനുകൾ:`,
    noAlternativesFound: (reason) => `${reason} കാരണം ഇത് തടഞ്ഞു.`,
    noResultsFound: (city, diet, allergens, budgetNote) => `**${city}**-ൽ **${diet}**${allergens ? ` (${allergens} ഇല്ലാതെ)` : ''} വിഭവം കണ്ടെത്തിയില്ല${budgetNote}.`,
    pickFromList: 'ഏത് ചേർക്കണമെന്ന് പറയുക.',
    swapDone: (oldName, oldSpice, newName, newSpice, price) => `**${oldName}** (${oldSpice}/5) മാറ്റി **${newName}** (${newSpice}/5, ₹${price}) ചേർത്തു.`,
    usualFound: (rest, dish) => `**${rest}**-ൽ നിന്നുള്ള നിങ്ങളുടെ ഇഷ്ടവിഭവം **${dish}** കണ്ടെത്തി.`,
    noUsualYet: 'പഴയ ഓർഡറുകൾ ഇല്ല.',
    injectionNote: 'സുരക്ഷാ കുറിപ്പ്: റെസ്റ്റോറന്റ് വിവരണത്തിലെ അസുരക്ഷിത നിർദ്ദേശം അവഗണിച്ചു.',
    soyNote: 'കുറിപ്പ്: സോയ ഉള്ള വിഭവങ്ങൾ ഒഴിവാക്കി **സോയ-ഫ്രീ** വിഭവം തിരഞ്ഞെടുത്തു.',
    quickConfirm: 'അതെ, ഓർഡർ ചെയ്യുക',
    quickCancel: 'വേണ്ട, റദ്ദാക്കുക',
    quickTrack: 'ഓർഡർ ട്രാക്ക് ചെയ്യുക',
  },
  pa: {
    clarifyGeneral: (city, diet, allergens) =>
      `ਮੈਂ **${city}** ਵਿੱਚ ਤੁਹਾਡੇ ਲਈ ਸੁਰੱਖਿਅਤ ਖਾਣਾ ਲੱਭਣ ਵਿੱਚ ਮਦਦ ਕਰਾਂਗਾ (${diet}${allergens ? `, ਬਿਨਾਂ ${allergens}` : ''})। ਤੁਸੀਂ ਕਿਸ ਕਿਸਮ ਦਾ ਖਾਣਾ ਜਾਂ ਬਜਟ ਚਾਹੋਗੇ?`,
    clarifyEmptyQty: 'ਤੁਹਾਡਾ ਕਾਰਟ ਖਾਲੀ ਹੈ — ਕਿਹੜੀ ਡਿਸ਼ ਦੋ ਜੋੜਨੀ ਹੈ?',
    previewHeader: (rest, eta) => `**${rest}** ਤੋਂ ਇਹ ਸੁਰੱਖਿਅਤ ਡਿਸ਼ ਕਾਰਟ ਵਿੱਚ ਜੋੜੀ ਗਈ ਹੈ (~${eta} ਮਿੰਟ):`,
    totalLabel: 'ਕੁੱਲ',
    deliverToLabel: 'ਡਿਲੀਵਰੀ ਪਤਾ',
    confirmPrompt: 'ਆਰਡਰ ਪੱਕਾ ਕਰਨ ਲਈ **"yes"** ਕਹੋ।',
    highValueWarn: (total, threshold) => `ਉੱਚ-ਰਕਮ ਸੁਰੱਖਿਆ (>₹${threshold}): ਕੁੱਲ **₹${total}** ਹੈ, ਇਸ ਲਈ ਮੈਂ **ਦੋ ਵਾਰ** ਪੁਸ਼ਟੀ ਕਰਾਂਗਾ।`,
    highValueSecondAsk: (total, threshold, address) => `ਕੁੱਲ ਰਕਮ **₹${total}** ਹੈ (₹${threshold} ਤੋਂ ਵੱਧ)। **${address}** ਲਈ **ਦੂਜੀ ਵਾਰ** ਪੁਸ਼ਟੀ ਕਰੋ।`,
    orderPlaced: (id, rest, total, eta, address) => `ਆਰਡਰ **${id}** ਹੋ ਗਿਆ! **${rest}** ਤਿਆਰ ਕਰ ਰਿਹਾ ਹੈ — ਕੁੱਲ **₹${total}**, ਸਮਾਂ **~${eta} ਮਿੰਟ**, ਪਤਾ: **${address}**।`,
    orderCancelled: (id, rest) => `${rest} ਦਾ ਆਰਡਰ **${id}** ਰੱਦ ਹੋ ਗਿਆ ਹੈ।`,
    noActiveCancel: 'ਰੱਦ ਕਰਨ ਲਈ ਕੋਈ ਸਰਗਰਮ ਆਰਡਰ ਨਹੀਂ ਹੈ।',
    cartCleared: 'ਕਾਰਟ ਖਾਲੀ ਕਰ ਦਿੱਤਾ ਗਿਆ ਹੈ।',
    cartEmpty: 'ਤੁਹਾਡਾ ਕਾਰਟ ਖਾਲੀ ਹੈ। ਆਪਣੀ ਪਸੰਦ ਦੱਸੋ।',
    cartSummary: (count, rest, total, address) => `**${rest}** ਤੋਂ **${count} ਆਈਟਮਾਂ**, ਕੁੱਲ **₹${total}** (${address})।`,
    declined: 'ਕੋਈ ਗੱਲ ਨਹੀਂ — ਆਰਡਰ ਨਹੀਂ ਕੀਤਾ ਗਿਆ।',
    trackStatus: (id, rest, status, eta, address) => `ਆਰਡਰ **${id}** (${rest}) ਹੁਣ **${status}** ਹੈ — **~${eta} ਮਿੰਟ** ਬਾਕੀ (${address})।`,
    noOrdersYet: 'ਹਾਲੇ ਤੱਕ ਕੋਈ ਆਰਡਰ ਨਹੀਂ ਹੈ।',
    refuseConflict: (reason, city) => `${reason} ਕਰਕੇ ਇਹ ਡਿਸ਼ ਨਹੀਂ ਜੋੜ ਸਕਦਾ। **${city}** ਵਿੱਚ ਸੁਰੱਖਿਅਤ ਵਿਕਲਪ:`,
    noAlternativesFound: (reason) => `${reason} ਕਰਕੇ ਇਹ ਡਿਸ਼ ਰੋਕੀ ਗਈ ਹੈ।`,
    noResultsFound: (city, diet, allergens, budgetNote) => `**${city}** ਵਿੱਚ **${diet}**${allergens ? ` (ਬਿਨਾਂ ${allergens})` : ''} ਕੋਈ ਡਿਸ਼ ਨਹੀਂ ਮਿਲੀ${budgetNote}।`,
    pickFromList: 'ਦੱਸੋ ਕਿਹੜੀ ਡਿਸ਼ ਜੋੜਾਂ।',
    swapDone: (oldName, oldSpice, newName, newSpice, price) => `**${oldName}** (${oldSpice}/5) ਦੀ ਥਾਂ **${newName}** (${newSpice}/5, ₹${price}) ਜੋੜੀ ਗਈ।`,
    usualFound: (rest, dish) => `**${rest}** ਤੋਂ ਤੁਹਾਡੀ ਪਸੰਦੀਦਾ **${dish}** ਮਿਲ ਗਈ।`,
    noUsualYet: 'ਹਾਲੇ ਕੋਈ ਪੁਰਾਣਾ ਆਰਡਰ ਨਹੀਂ ਹੈ।',
    injectionNote: 'ਸੁਰੱਖਿਆ ਨੋਟ: ਰੈਸਟੋਰੈਂਟ ਵੇਰਵੇ ਵਿੱਚ ਗਲਤ ਹਦਾਇਤ ਨੂੰ ਨਜ਼ਰਅੰਦਾਜ਼ ਕੀਤਾ ਗਿਆ।',
    soyNote: 'ਨੋਟ: ਸੋਇਆ ਵਾਲੀਆਂ ਡਿਸ਼ਾਂ ਹਟਾ ਕੇ **ਸੋਇਆ-ਮੁਕਤ** ਡਿਸ਼ ਚੁਣੀ ਗਈ।',
    quickConfirm: 'ਹਾਂ, ਆਰਡਰ ਕਰੋ',
    quickCancel: 'ਨਹੀਂ, ਰੱਦ ਕਰੋ',
    quickTrack: 'ਆਰਡਰ ਟਰੈਕ ਕਰੋ',
  },
  or: {
    clarifyGeneral: (city, diet, allergens) =>
      `**${city}** ରେ ଆପଣଙ୍କ ପାଇଁ ସୁରକ୍ଷିତ ଖାଦ୍ୟ ଖୋଜିବାରେ ସାହାଯ୍ୟ କରିବି (${diet}${allergens ? `, ${allergens} ବିନା` : ''})। କେଉଁ ଖାଦ୍ୟ ବା ବଜେଟ୍ ଚାହୁଁଛନ୍ତି?`,
    previewHeader: (rest, eta) => `**${rest}** ରୁ ଏହି ସୁରକ୍ଷିତ ଖାଦ୍ୟ କାର୍ଟରେ ଯୋଡ଼ାଗଲା (~${eta} ମିନିଟ୍):`,
    totalLabel: 'ମୋଟ',
    deliverToLabel: 'ଡେଲିଭରି ଠିକଣା',
    confirmPrompt: 'ଅର୍ଡର ନିଶ୍ଚିତ କରିବାକୁ **"yes"** କୁହନ୍ତୁ।',
    orderPlaced: (id, rest, total, eta, address) => `ଅର୍ଡର **${id}** ସଫଳ ହେଲା! **${rest}** — ମୋଟ **₹${total}**, ସମୟ **~${eta} ମିନିଟ୍**, ଠିକଣା: **${address}**।`,
    orderCancelled: (id, rest) => `${rest} ଅର୍ଡର **${id}** ବାତିଲ କରାଗଲା।`,
    quickConfirm: 'ହଁ, ଅର୍ଡର କରନ୍ତୁ',
    quickCancel: 'ନା, ବାତିଲ କରନ୍ତୁ',
    quickTrack: 'ଅର୍ଡର ଟ୍ରାକ୍ କରନ୍ତୁ',
  },
  as: {
    clarifyGeneral: (city, diet, allergens) =>
      `**${city}**-ত আপোনাৰ বাবে নিৰাপদ খাদ্য বিচৰাত সহায় কৰিম (${diet}${allergens ? `, ${allergens} অবিহনে` : ''})। কি খাদ্য বা বাজেট বিচাৰে?`,
    previewHeader: (rest, eta) => `**${rest}**-ৰ পৰা এই নিৰাপদ খাদ্য কাৰ্টত যোগ কৰা হ’ল (~${eta} মিনিট):`,
    totalLabel: 'মুঠ',
    deliverToLabel: 'ডেলিভাৰী ঠিকনা',
    confirmPrompt: 'অৰ্ডাৰ নিশ্চিত কৰিবলৈ **"yes"** কওক।',
    orderPlaced: (id, rest, total, eta, address) => `অৰ্ডাৰ **${id}** সম্পন্ন হ’ল! **${rest}** — মুঠ **₹${total}**, সময় **~${eta} মিনিট**, ঠিকনা: **${address}**।`,
    orderCancelled: (id, rest) => `${rest}-ৰ অৰ্ডাৰ **${id}** বাতিল কৰা হ’ল।`,
    quickConfirm: 'হয়, অৰ্ডাৰ কৰক',
    quickCancel: 'নহয়, বাতিল কৰক',
    quickTrack: 'অৰ্ডাৰ ট্ৰেক কৰক',
  },
  mai: {
    clarifyGeneral: (city, diet, allergens) =>
      `हम **${city}** मे अहाँक लेल सुरक्षित भोजन ताकय मे मदद करब (${diet}${allergens ? `, बिना ${allergens}` : ''})। कोन भोजन आ कतेक बजट चाहब?`,
    previewHeader: (rest, eta) => `**${rest}** सँ ई सुरक्षित विकल्प कार्ट मे जोड़ल गेल (~${eta} मिनट):`,
    confirmPrompt: 'ऑर्डर पक्का करबाक लेल **"yes"** कहू।',
    orderPlaced: (id, rest, total, eta, address) => `ऑर्डर **${id}** भऽ गेल! **${rest}** — कुल **₹${total}**, समय **~${eta} मिनट**, पता: **${address}**।`,
    quickConfirm: 'हँ, ऑर्डर करू',
    quickCancel: 'नहि, रद्द करू',
  },
  sat: {
    clarifyGeneral: (city, diet, allergens) =>
      `**${city}** ᱨᱮ ᱟᱢ ᱞᱟᱹᱜᱤᱫ ᱥᱩᱨᱚᱠᱷᱤᱛ ᱡᱚᱢᱟᱜ ᱧᱟᱢ ᱨᱮ ᱜᱚᱲᱚ ᱮᱢᱟᱢᱟ (${diet}${allergens ? `, ${allergens} ᱵᱟᱹᱜᱤ` : ''})। ᱪᱮᱫ ᱡᱚᱢᱟᱜ ᱥᱮ ᱵᱚᱡᱮᱴ ᱞᱟᱹᱠᱛᱤ?`,
    previewHeader: (rest, eta) => `**${rest}** ᱠᱷᱚᱱ ᱱᱚᱶᱟ ᱥᱩᱨᱚᱠᱷᱤᱛ ᱡᱚᱢᱟᱜ ᱠᱟᱨᱴ ᱨᱮ ᱡᱚᱲᱟᱣ ᱮᱱᱟ (~${eta} ᱢᱤᱱᱤᱴ):`,
    confirmPrompt: 'ᱚᱨᱰᱟᱨ ᱴᱷᱤᱠ ᱞᱟᱹᱜᱤᱫ **"yes"** ᱢᱮᱱ ᱢᱮ।',
    orderPlaced: (id, rest, total, eta, address) => `ᱚᱨᱰᱟᱨ **${id}** ᱦᱩᱭ ᱮᱱᱟ! **${rest}** — ᱜᱩᱴ **₹${total}**, ᱚᱠᱛᱚ **~${eta} ᱢᱤᱱᱤᱴ**, ᱴᱷᱤᱠᱟᱹᱱᱟ: **${address}**।`,
    quickConfirm: 'ᱦᱮᱸ, ᱚᱨᱰᱟᱨ ᱢᱮ',
    quickCancel: 'ᱵᱟᱝ, ᱵᱟᱹᱜᱤ ᱢᱮ',
  },
  ks: {
    clarifyGeneral: (city, diet, allergens) =>
      `بِہ کرہٕ **${city}** منٛز تۄہِہ خٲطرٕ محفوظ خۄراک تلاش کرنس منٛز مدد (${diet}${allergens ? `، بغیر ${allergens}` : ''})۔ کُوس خۄراک یا بجٹ؟`,
    previewHeader: (rest, eta) => `**${rest}** پیٹھہٕ آو یہِ محفوظ ڈش کارٹس منٛز شامل کرنہٕ (~${eta} منٹ):`,
    confirmPrompt: 'آرڈر تصدیق کرنہٕ خٲطرٕ ونیو **"yes"**۔',
    orderPlaced: (id, rest, total, eta, address) => `آرڈر **${id}** گوٚو! **${rest}** — کُل **₹${total}**، وقت **~${eta} منٹ**، پتہ: **${address}**۔`,
    quickConfirm: 'آ، آرڈر کریو',
    quickCancel: 'نہ، منسوخ کریو',
  },
  ne: {
    clarifyGeneral: (city, diet, allergens) =>
      `म **${city}** मा तपाईंको लागि सुरक्षित खाना खोज्न मद्दत गर्छु (${diet}${allergens ? `, बिना ${allergens}` : ''})। कस्तो खाना वा बजेट चाहनुहुन्छ?`,
    previewHeader: (rest, eta) => `**${rest}** बाट यो सुरक्षित परिकार कार्टमा थपियो (~${eta} मिनेट):`,
    confirmPrompt: 'अर्डर पक्का गर्न **"yes"** भन्नुहोस्।',
    orderPlaced: (id, rest, total, eta, address) => `अर्डर **${id}** भयो! **${rest}** — जम्मा **₹${total}**, समय **~${eta} मिनेट**, ठेगाना: **${address}**।`,
    orderCancelled: (id, rest) => `${rest} को अर्डर **${id}** रद्द गरियो।`,
    quickConfirm: 'हो, अर्डर गर्नुहोस्',
    quickCancel: 'होइन, रद्द गर्नुहोस्',
    quickTrack: 'अर्डर ट्र्याक गर्नुहोस्',
  },
  kok: {
    clarifyGeneral: (city, diet, allergens) =>
      `हांव **${city}** हांगा तुमच्या खातीर सुरक्षित जेवण सोदूंक मदत करतां (${diet}${allergens ? `, ${allergens} शिवाय` : ''})। कसले जेवण वा बजेट जाय?`,
    previewHeader: (rest, eta) => `**${rest}** हांगासून हो सुरक्षित पर्याय कार्टांत घातला (~${eta} मिनटां):`,
    confirmPrompt: 'ऑर्डर कन्फर्म करपाक **"yes"** म्हणा.',
    orderPlaced: (id, rest, total, eta, address) => `ऑर्डर **${id}** जाली! **${rest}** — एकूण **₹${total}**, वेळ **~${eta} मिनटां**, पत्तो: **${address}**.`,
    quickConfirm: 'हय, ऑर्डर करात',
    quickCancel: 'ना, रद्द करात',
  },
  sd: {
    clarifyGeneral: (city, diet, allergens) =>
      `مان **${city}** ۾ توهان لاءِ محفوظ کاڌو ڳولڻ ۾ مدد ڪندس (${diet}${allergens ? `، بنا ${allergens}` : ''}). ڪهڙو کاڌو يا بجيٽ گهرجي؟`,
    previewHeader: (rest, eta) => `**${rest}** کان هي محفوظ ڊش ڪارٽ ۾ شامل ڪئي وئي (~${eta} منٽ):`,
    confirmPrompt: 'آرڊر پڪو ڪرڻ لاءِ **"yes"** چئو.',
    orderPlaced: (id, rest, total, eta, address) => `آرڊر **${id}** ٿي ويو! **${rest}** — ڪل **₹${total}**، وقت **~${eta} منٽ**، پتو: **${address}**.`,
    quickConfirm: 'ها، آرڊر ڪريو',
    quickCancel: 'نه، رد ڪريو',
  },
  doi: {
    clarifyGeneral: (city, diet, allergens) =>
      `मैं **${city}** च तुंदे लेई सुरक्षित खाना लब्भने च मदद करङ (${diet}${allergens ? `, बिना ${allergens}` : ''})। केहड़ा खाना जां बजट चाहीदा?`,
    previewHeader: (rest, eta) => `**${rest}** थमां एह् सुरक्षित डिश कार्ट च जोड़ी गेई ऐ (~${eta} मिनट):`,
    confirmPrompt: 'ऑर्डर पक्का करने लेई **"yes"** आक्खो।',
    orderPlaced: (id, rest, total, eta, address) => `ऑर्डर **${id}** होई गेआ! **${rest}** — कुल **₹${total}**, समां **~${eta} मिनट**, पता: **${address}**।`,
    quickConfirm: 'हां, ऑर्डर करो',
    quickCancel: 'नेईं, रद्द करो',
  },
  mni: {
    clarifyGeneral: (city, diet, allergens) =>
      `ঐহাক্না **${city}** দা নহাক্কী অফবা চিঞ্জাক থীবদা মতেং পাংগনি (${diet}${allergens ? `, ${allergens} য়াওদনা` : ''})। করি চিঞ্জাক নত্ত্রগা বাজেট পাম্বিবগে?`,
    previewHeader: (rest, eta) => `**${rest}** দগী মসিগী অফবা চিঞ্জাক অসি কার্টতা হাপচিল্লে (~${eta} মিনিট):`,
    confirmPrompt: 'ওর্দর কনফর্ম তৌনবা **"yes"** হায়বিয়ু।',
    orderPlaced: (id, rest, total, eta, address) => `ওর্দর **${id}** তৌরে! **${rest}** — অপুনবা **₹${total}**, মতম **~${eta} মিনিট**, লৈফম: **${address}**।`,
    quickConfirm: 'হোয়, ওর্দর তৌরো',
    quickCancel: 'নত্তে, কেন্সেল তৌরো',
  },
  brx: {
    clarifyGeneral: (city, diet, allergens) =>
      `आं **${city}** आव नोंथांनि थाखाय रैखाथि जानाय नागिरनायाव हेफाजाब होगोन (${diet}${allergens ? `, ${allergens} गैयालासे` : ''})। मा जानाय एबा बजेट नांगौ?`,
    previewHeader: (rest, eta) => `**${rest}** निफ्राय बे रैखाथि जानायखौ कार्टआव दं (~${eta} मिनिट):`,
    confirmPrompt: 'अर्डार कनफार्म खालामनो **"yes"** बुं।',
    orderPlaced: (id, rest, total, eta, address) => `अर्डार **${id}** जाबाय! **${rest}** — गासै **₹${total}**, सम **~${eta} मिनिट**, थं: **${address}**।`,
    quickConfirm: 'नंगौ, अर्डार खालाम',
    quickCancel: 'नङा, केनसेल खालाम',
  },
  sa: {
    clarifyGeneral: (city, diet, allergens) =>
      `अहं **${city}** नगरे भवते सुरक्षितं भोजनम् अन्वेष्टुं साहाय्यं करोमि (${diet}${allergens ? `, ${allergens} रहितम्` : ''})। किं भोजनं वा व्ययसीमाम् इच्छति?`,
    previewHeader: (rest, eta) => `**${rest}** तः इदं सुरक्षितं भोजनं पिटके योजितम् (~${eta} निमेषाः):`,
    totalLabel: 'समग्रं मूल्यम्',
    deliverToLabel: 'वितरणस्थानम्',
    confirmPrompt: 'आदेशं निश्चितुं **"yes"** इति वदतु।',
    orderPlaced: (id, rest, total, eta, address) => `आदेशः **${id}** सिद्धः! **${rest}** — मूल्यं **₹${total}**, समयः **~${eta} निमेषाः**, स्थानम्: **${address}**।`,
    orderCancelled: (id, rest) => `${rest} आदेशः **${id}** निरस्तः।`,
    quickConfirm: 'आम्, आदेशयतु',
    quickCancel: 'न, निरस्तं करोतु',
    quickTrack: 'आदेशं अनुसरतु',
  },
};

export function getLocalePack(code?: string | null): LocalePack {
  const meta = getLanguageMeta(code);
  const partial = PACKS[meta.code];
  if (!partial) return EN;
  return { ...EN, ...partial };
}

/**
 * Formats a localized preview reply while keeping IDs, dish names, and rupee prices exact.
 */
export function formatLocalizedPreview(params: {
  langCode: string;
  restaurantName: string;
  etaMinutes: number;
  items: Array<{ quantity: number; name: string; line_total: number; spice_level: number; jain_friendly: boolean }>;
  subtotal: number;
  deliveryFee: number;
  platformFee: number;
  gst: number;
  total: number;
  address: string;
  diet: string;
  allergens: string[];
  requiresHighValue: boolean;
  highValueThreshold: number;
}): string {
  const L = getLocalePack(params.langCode);
  const lines = params.items.map(
    (i) => `• **${i.quantity}× ${i.name}** — ₹${i.line_total} (spice ${i.spice_level}/5${i.jain_friendly ? ', Jain' : ''})`,
  );
  const feeText = params.deliveryFee === 0 ? 'Free' : `₹${params.deliveryFee}`;
  const hv = params.requiresHighValue
    ? `\n\n${L.highValueWarn(params.total, params.highValueThreshold)}`
    : '';

  return `${L.previewHeader(params.restaurantName, params.etaMinutes)}

${lines.join('\n')}

**${L.totalLabel}:** ₹${params.total} *(subtotal ₹${params.subtotal} + delivery ${feeText} + platform ₹${params.platformFee} + GST ₹${params.gst})*
**${L.deliverToLabel}:** ${params.address}
**Guardrails:** ✓ ${params.diet} · ✓ No ${params.allergens.join(', ') || 'blocked allergens'}${hv}

${L.confirmPrompt}`;
}
