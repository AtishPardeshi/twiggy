import { getLocalePack, INDIAN_LANGUAGES } from './i18n.js';

/**
 * Decides, in code, whether a chat message is a clear "yes" to a pending order.
 *
 * It is an allow-list over the WHOLE message: every word must belong to a known confirmation phrase.
 * Anything else ("ok no", "yes but make it two", "yeah what is the price?") is not consent, so an
 * unexpected word can only ever stop an order, never place one. No language model is involved.
 */
export type Consent = 'confirm' | 'mixed' | 'mixed_decline' | 'none';

/** Phrases that are a yes on their own. */
const STRONG = [
  'yes', 'yep', 'yeah', 'yup', 'confirm', 'confirmed', 'i confirm', 'confirm it',
  'confirm order', 'confirm the order', 'confirm my order', 'confirm this order',
  'go ahead', 'proceed', 'do it', 'order it', 'place it',
  'place order', 'place the order', 'place my order', 'place this order',
  // Hinglish
  'haan', 'haa', 'han', 'haan ji', 'ji haan', 'order karo', 'order kar do', 'order kardo',
  'order place karo', 'order place kar do', 'place karo', 'place kar do',
  // Other Indian languages
  'हाँ', 'हां', 'हो', 'होय', 'হ্যাঁ', 'হয়', 'అవును', 'ஆம்', 'ہاں', 'آ', 'હા', 'ಹೌದು', 'അതെ', 'ਹਾਂ',
  'ହଁ', 'हँ', 'ᱦᱮᱸ', 'ها', 'हय', 'হোয়', 'नंगौ', 'आम्',
  // The exact "Yes, place order" button text in every supported language
  ...INDIAN_LANGUAGES.map((l) => getLocalePack(l.code).quickConfirm),
];

/** Allowed around a yes, but too vague to be one: "ok" or "sure" alone only acknowledges a message. */
const SOFT = ['ok', 'okay', 'sure', 'please', 'now', 'ji', 'thanks', 'thank you'];

/** Words that make a message sound like agreement, so it needs an explicit "not placed" answer. */
const OPENERS = new Set([...STRONG, 'ok', 'okay', 'sure', 'ji'].map((p) => tokenize(p)[0]));

const NEGATION = /(?:^|\s)(?:no|nope|nah|not|never|dont|don't|cancel|stop|nahi|nahin|mat|नहीं|नाही|না|వద్దు|வேண்டாம்|نہیں|ના|ಬೇಡ|വേണ്ട|ਨਹੀਂ|ନା)(?=\s|$)/;

function tokenize(text: string): string[] {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[.,!।،"“”]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

const PHRASES: Array<{ words: string[]; strong: boolean }> = [
  ...STRONG.map((p) => ({ words: tokenize(p), strong: true })),
  ...SOFT.map((p) => ({ words: tokenize(p), strong: false })),
];

const MAX_CONFIRM_WORDS = 10;

/** True when the words split completely into known phrases and at least one of them is a real yes. */
function isPureConfirmation(words: string[]): boolean {
  if (words.length === 0 || words.length > MAX_CONFIRM_WORDS) return false;
  const reach = (start: number, hasYes: boolean): boolean => {
    if (start === words.length) return hasYes;
    return PHRASES.some(
      (p) =>
        p.words.length > 0 &&
        p.words.every((w, i) => words[start + i] === w) &&
        reach(start + p.words.length, hasYes || p.strong),
    );
  };
  return reach(0, false);
}

export function classifyConsent(message: string): Consent {
  const words = tokenize(message);
  if (isPureConfirmation(words)) return 'confirm';
  if (words.length === 0 || !OPENERS.has(words[0])) return 'none';
  return NEGATION.test(words.join(' ')) ? 'mixed_decline' : 'mixed';
}
