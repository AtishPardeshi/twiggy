import { expandAllergen } from './security.js';
import type { Allergen } from './types.js';

/** Reads allergens, dishes and quantities out of a chat message. Pure text work: no model, no database. */

// ---------------------------------------------------------------------------------------------- allergens

/** Things people avoid that the catalogue has no data for. Named after "no" or "without", they must be reported. */
const UNTRACKED = new Set([
  'sesame', 'til', 'mustard', 'fish', 'corn', 'coconut', 'celery', 'lupin', 'sulphite', 'sulfite', 'msg', 'onion',
  'garlic', 'mushroom', 'potato', 'tomato', 'brinjal', 'besan', 'chickpea', 'lentil', 'sugar', 'kiwi', 'banana',
]);
const CLAUSE_END = new Set([
  'i', "i'm", 'im', 'please', 'but', 'so', 'in', 'for', 'under', 'below', 'within', 'that', 'which', 'because', 'can',
  'could', 'give', 'get', 'want', 'need', 'add', 'order', 'show', 'find', 'with', 'to', 'at', 'from', 'what', 'my',
]);
const VAGUE = new Set(['it', 'this', 'them', 'anything', 'nothing', 'something', 'some', 'food', 'foods', 'everything', 'stuff', 'things']);
const singular = (w: string) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

export interface DeclaredAllergens {
  allergens: Allergen[];
  /** Named by the user, but not tracked in the catalogue: these cannot be checked and must never be ignored. */
  unknown: string[];
  /** The message without the parts that say what to avoid, so "no eggs" is not read as a request for egg. */
  rest: string;
}

/** Longest known allergen at the start of these words, so "tree nuts" is not read as "nuts". */
function leadingAllergen(words: string[]): { found: Allergen[]; length: number } {
  for (let n = Math.min(3, words.length); n > 0; n--) {
    const found = expandAllergen(words.slice(0, n).join(' '));
    if (found.length > 0) return { found, length: n };
  }
  return { found: [], length: 0 };
}

export function parseDeclaredAllergens(message: string): DeclaredAllergens {
  const allergens = new Set<Allergen>();
  const unknown = new Set<string>();
  let rest = message.toLowerCase().replace(/[’‘]/g, "'");

  const take = (phrase: string, isAllergy: boolean): number => {
    // Offsets into `phrase` tell the caller how much of the text was about allergens.
    let used = 0;
    let first = true;
    const re = /[a-z'_-]+|[,/&;.!?]/g;
    const tokens = [...phrase.matchAll(re)].map((m) => ({ text: m[0], end: m.index! + m[0].length }));
    let i = 0;
    while (i < tokens.length) {
      if (/^(?:[,/&]|and|or|any|also|all|the|aur|ya|no|plus)$/.test(tokens[i].text)) {
        i++;
        continue;
      }
      const words: string[] = [];
      for (let j = i; j < tokens.length && /^[a-z]/.test(tokens[j].text); j++) words.push(tokens[j].text);
      if (words.length === 0) break;
      const known = leadingAllergen(words);
      if (known.length > 0) {
        for (const a of known.found) allergens.add(a);
        // Seafood is more than shellfish, and fish is not tracked.
        if (words[0] === 'seafood') unknown.add('fish');
        i += known.length;
      } else if (UNTRACKED.has(singular(words[0]))) {
        unknown.add(words[0]);
        i += 1;
      } else if (isAllergy && first && !CLAUSE_END.has(words[0]) && !VAGUE.has(words[0])) {
        const stop = words.findIndex((w) => CLAUSE_END.has(w) || w === 'and' || w === 'or');
        const name = words.slice(0, stop === -1 ? words.length : stop).slice(0, 2);
        unknown.add(name.join(' '));
        i += name.length;
      } else break;
      used = tokens[i - 1].end;
      first = false;
    }
    return used;
  };

  // "allergic to X and Y", "no X, Y or Z", "without X"
  const trigger =
    /\b(allergic\s+to|allergy\s+to|allergies\s+to|allergies?\s*(?::|are|is)|intolerant\s+to|intolerance\s+to|no|without|avoid(?:ing)?|bina|free\s+(?:of|from)|(?:can't|cannot|can\s+not|don't|do\s+not)\s+(?:eat|have))\s+/g;
  let out = '';
  let at = 0;
  for (let m = trigger.exec(rest); m; m = trigger.exec(rest)) {
    const start = m.index + m[0].length;
    const used = take(rest.slice(start), /^(?:allerg|intoler)/.test(m[1]));
    if (used === 0) continue;
    out += `${rest.slice(at, m.index)} `;
    at = start + used;
    trigger.lastIndex = at;
  }
  rest = out + rest.slice(at);

  // "peanut allergy", "nuts se allergy", "gluten-free", "lactose intolerant"
  rest = rest.replace(
    /((?:[a-z]+[\s-]+){1,2})(?:se\s+)?(allergy|allergies|allergic|intolerant|intolerance|free)\b(?!\s+(?:delivery|to|of|from))/g,
    (whole, before: string, kind: string) => {
      const words = before.trim().split(/[\s-]+/).filter((w) => w && w !== 'se');
      for (let n = words.length; n > 0; n--) {
        const found = expandAllergen(words.slice(-n).join(' '));
        if (found.length === 0) continue;
        for (const a of found) allergens.add(a);
        if (words[words.length - 1] === 'seafood') unknown.add('fish');
        return words.slice(0, -n).join(' ');
      }
      const last = words[words.length - 1] ?? '';
      const reportable = kind === 'free' ? UNTRACKED.has(singular(last)) : /^[a-z]{3,}$/.test(last) && !/^(?:any|the|food|severe|bad|not|have|has|had|with|her|his|our|are|and|for|very|got|your)$/.test(last) && !CLAUSE_END.has(last) && !VAGUE.has(last);
      if (!reportable) return whole;
      unknown.add(last);
      return words.slice(0, -1).join(' ');
    },
  );

  return { allergens: [...allergens], unknown: [...unknown], rest: rest.replace(/\s+/g, ' ').trim() };
}

// ------------------------------------------------------------------------------------------------- dishes

/** Every word used in a catalogue dish name, plus common dishes Twiggy does not have, so those can be named as missing. */
const DISH_WORDS = new Set(
  (
    'aloo paratha bhel puri butter chicken chettinad kathi roll chilli paneer chocolate brownie chole bhature crab masala ' +
    'dabeli dal makhani egg biryani fried rice fish fry fruit custard grilled bowl gulab jamun hyderabadi idli sambar jeera ' +
    'kadai kung pao lemon medu vada millet khichdi mutton mysore hakka noodle manchurian pani pav bhaji peanut chikki ' +
    'prawn curry quinoa salad rasmalai rava upma rogan josh schezwan sprout chaat dum thali tikka dosa ' +
    'samosa naan roti chapati kulcha momo pulao korma halwa kheer jalebi laddu uttapam pizza burger pasta sandwich sushi ' +
    'taco soup kebab shawarma raita lassi tea chai coffee juice cake wrap omelette keema tandoori haleem nihari lobster ' +
    'fries falafel coke water milkshake cheesecake icecream payasam barfi poha dhokla rajma palak malai tofu lamb beef pork gobi'
  ).split(' '),
);
const SIZE_WORDS = new Set(['combo', 'large', 'regular', 'special', 'coastal']);
/** Real names, but too broad on their own to be one dish: "curry" is a kind of food, not an item. */
const BROAD = new Set(['curry', 'masala', 'fry', 'bowl', 'grilled', 'hyderabadi', 'chettinad', 'mysore', 'fried', 'dum']);

const SPELLINGS: Array<[RegExp, string]> = [
  [/\b(?:briyani|biriyani|biriani|biryani)s?\b/g, 'biryani'],
  [/\b(?:panner|panir)\b/g, 'paneer'],
  [/\bidl(?:y|ys|ies|is|i)\b/g, 'idli'],
  [/\b(?:wada|vadai|vadas)\b/g, 'vada'],
  [/\bpanipuris?\b|\bgolgapp?as?\b/g, 'pani puri'],
  [/\bbhelpuris?\b/g, 'bhel puri'],
  [/\bvadapavs?\b/g, 'vada pav'],
  [/\bpavbhajis?\b/g, 'pav bhaji'],
  [/\b(?:parantha|parathe|paratha)s?\b/g, 'paratha'],
  [/\bgulabjamuns?\b/g, 'gulab jamun'],
  [/\bdhals?\b|\bdaal\b/g, 'dal'],
  [/\b(?:shrimp|shrimps|jhinga)\b/g, 'prawn'],
  [/\bmurgh?\b/g, 'chicken'],
  [/\bice[\s-]creams?\b/g, 'icecream'],
  [/\bcurries\b/g, 'curry'],
  [/\bchilly\b|\bchili\b/g, 'chilli'],
  [/\bschezuan\b|\bszechuan\b/g, 'schezwan'],
];

const NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, ek: 1, two: 2, do: 2, couple: 2, double: 2, three: 3, teen: 3, four: 4, char: 4, chaar: 4, five: 5,
  paanch: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, das: 10, eleven: 11, twelve: 12, dozen: 12, fifteen: 15, twenty: 20,
};

export const DESSERT_DISH =
  /\b(rasmalai|gulab\s*jamun|fruit\s*custard|custard|halwa|kheer|brownie|chikki|ice\s*cream|cake|payasam|jalebi|laddu|barfi|pastry|sundae|sweet|dessert)s?\b/i;

export interface RequestedItem {
  /** Words that must all appear in the dish name. Empty for "a dessert". */
  words: string[];
  label: string;
  quantity: number | null;
  dessert: boolean;
}

export interface CartEdit {
  op: 'add' | 'remove' | 'set';
  items: RequestedItem[];
  /** For "make that two", which names no dish. */
  quantity: number | null;
}

function normalizeText(text: string): string {
  let t = text.toLowerCase().replace(/[’‘]/g, "'");
  for (const [re, to] of SPELLINGS) t = t.replace(re, to);
  return t;
}

export function nameWords(name: string): string[] {
  return normalizeText(name).split(/[^a-z0-9]+/).filter(Boolean).map(singular);
}

export function matchesItem(item: RequestedItem, dishName: string): boolean {
  if (item.dessert) return DESSERT_DISH.test(dishName);
  const words = nameWords(dishName);
  return item.words.every((w) => words.includes(w));
}

function toNumber(word: string): number | null {
  if (/^\d{1,2}$/.test(word)) return Number(word);
  return NUMBERS[word] ?? null;
}

/** Removes prices, times and restaurant names, whose numbers and words are not about dishes. */
function stripNonDish(text: string): string {
  return text
    .replace(/(\d),(\d{3})\b/g, '$1$2')
    .replace(/(?:₹|\brs\.?|\binr)\s*\d+/g, ' ')
    .replace(/\b(?:under|below|within|max(?:imum)?|less\s+than|budget(?:\s+of)?|upto|up\s+to)\s*\d+/g, ' ')
    .replace(/\b\d+\s*(?:-\s*)?(?:rupees?|rs|bucks|mins?|minutes?|hours?|hrs?|km|tak)\b/g, ' ')
    .replace(/\b(?:from|at)\s+(?:the\s+)?(?:r\d{3}|(?:[a-z']+\s+){1,3}\d{1,3})\b/g, ' ')
    .replace(/\bfrom\s+[a-z'\s]+?\s(?:hub|express|point|corner|junction|house|cafe|darbar|kitchen|co)\b/g, ' ');
}

/** "one dosa and two idli sambar" → two items with their quantities. */
export function parseItems(text: string): RequestedItem[] {
  const tokens = stripNonDish(normalizeText(text)).match(/\d+|[a-z']+|[,&+;.×]/g) ?? [];
  const items: RequestedItem[] = [];
  let words: string[] = [];
  let quantity: number | null = null;
  let dessert = false;
  const flush = () => {
    if (dessert) items.push({ words: [], label: 'dessert', quantity, dessert: true });
    else if (words.length > 0 && !(words.length === 1 && BROAD.has(words[0]))) {
      items.push({ words: words.map(singular), label: words.join(' ').replace('icecream', 'ice cream'), quantity, dessert: false });
    }
    if (dessert || words.length > 0) quantity = null;
    words = [];
    dessert = false;
  };
  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i];
    // "2x dosa", "2xdosa"
    if (raw === 'x' || raw === '×') {
      const next = toNumber(tokens[i + 1] ?? '');
      if (words.length > 0 && next !== null) {
        quantity = next;
        i++;
        flush();
      }
      continue;
    }
    const w = singular(raw);
    if (DISH_WORDS.has(w)) {
      if (dessert) flush();
      words.push(w);
      continue;
    }
    if (words.length > 0 && SIZE_WORDS.has(w)) {
      words.push(w);
      continue;
    }
    if (/^(?:desserts?|sweets?|meetha|mithai)$/.test(raw)) {
      flush();
      dessert = true;
      continue;
    }
    const n = toNumber(raw);
    if (n !== null) {
      const hadFood = words.length > 0 || dessert;
      // "biryani for two": a number after the dish that is not followed by another dish.
      if (hadFood && tokens[i - 1] === 'for') {
        quantity = quantity ?? n;
        flush();
        continue;
      }
      flush();
      quantity = n;
      continue;
    }
    // A quantity survives small words before the dish ("two plates of dosa", "a spicy biryani").
    if (words.length > 0 && raw === 'for') continue;
    flush();
    if (/^(?:and|aur|[,&+;.])$/.test(raw)) quantity = null;
  }
  flush();
  // "veg", "paneer or chicken" and the like can leave the same dish twice; keep the first.
  return items.filter((item, i) => items.findIndex((o) => o.label === item.label) === i);
}

const REMOVE = /\b(?:remove|delete|drop|take\s+(?:out|off|away)|get\s+rid\s+of|hata\s*(?:o|do|dijiye)|nikal\s*(?:o|do))\b/;
const SET = /\b(?:make|change|set|update|increase|reduce|decrease)\b/;

/** Splits a message into cart changes: "remove the dosa and add two idli" is one removal and one addition. */
export function parseCartEdits(text: string): CartEdit[] {
  const t = normalizeText(text);
  const parts = t.split(/(?=\b(?:remove|delete|drop|take\s+(?:out|off|away)|get\s+rid|add|make\s+(?:it|that|the|them|those)|order|include|also\s+get)\b)/);
  const edits: CartEdit[] = [];
  for (const part of parts) {
    const op = REMOVE.test(part) ? 'remove' : SET.test(part) && !/\b(?:swap|replace|instead|something)\b/.test(part) ? 'set' : 'add';
    let items = parseItems(part);
    let quantity: number | null = null;
    if (op === 'set') {
      const m = part.match(/\b(?:to|it|that|them|those|be|=)\s+(\d{1,2}|[a-z]+)\b(?!\s*(?:min|rs|₹))/);
      quantity = m ? toNumber(m[1]) : null;
      if (quantity === null) quantity = items.find((i) => i.quantity !== null)?.quantity ?? null;
      if (quantity === null) {
        const last = part.match(/\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|double)\s*[.!]?\s*$/);
        quantity = last ? toNumber(last[1]) : null;
      }
      // "make it spicy" or "change the address" is not a quantity.
      if (quantity === null || (items.length === 0 && !/\b(?:it|that|them|those|this|quantity|double)\b/.test(part))) continue;
      items = items.map((i) => ({ ...i, quantity }));
    } else if (items.length === 0 && !(op === 'remove' && /\b(?:it|that|this|last|them)\b/.test(part))) continue;
    edits.push({ op, items, quantity });
  }
  return edits;
}

// ------------------------------------------------------------------------------------------ budget and time

/** The most the user said this order may cost, fees included. */
export function parseMaxTotal(text: string): number | null {
  const t = text.toLowerCase().replace(/(\d),(\d{3})\b/g, '$1$2');
  const notMoney = '(?!\\d|\\s*-?\\s*(?:min|hour|hr|km|item|plate|people|person))';
  const before = t.match(new RegExp(`(?:under|below|less\\s+than|max(?:imum)?|within|not\\s+more\\s+than|up\\s*to|budget(?:\\s+(?:of|is))?|<=?)\\s*(?:₹|rs\\.?|inr)?\\s*(\\d{2,5})${notMoney}`));
  if (before) return Number(before[1]);
  const after = t.match(/(?:₹|rs\.?\s*)?(\d{2,5})\s*(?:₹|rs\.?|rupees?|rupaye|rupay)?\s*(?:max\b|tak\b|or\s+less|ke\s+andar|budget)/);
  return after ? Number(after[1]) : null;
}

/** The latest arrival the user asked for, in minutes. */
export function parseMaxEta(text: string): number | null {
  const t = text.toLowerCase();
  const m = t.match(/(\d{1,3})\s*-?\s*(?:mins?|minutes?)\b/);
  if (m) return Number(m[1]);
  if (/\bhalf\s+an?\s+hour\b/.test(t)) return 30;
  if (/\b(?:in|within|under)\s+an?\s+hour\b/.test(t)) return 60;
  return null;
}

/** Whether the user said, in this message, to give up the current cart for a new one. */
export function asksToReplaceCart(message: string): boolean {
  return /\b(?:replace|clear|empty|reset|discard|start\s+(?:over|fresh|again|a\s+new)|new\s+(?:cart|order)|instead|switch)\b|कार्ट.*(?:खाली|हटा|बदल)|naya\s+cart|cart\s+khali/i.test(message);
}
