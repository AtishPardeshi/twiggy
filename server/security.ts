import crypto from 'node:crypto';
import type { Allergen, CartItemView, Diet, DishRecord, PricingBreakdown } from './types.js';
import { ALL_ALLERGENS } from './types.js';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function generateOpaqueToken(prefix = 'twg'): string {
  return `${prefix}_${crypto.randomBytes(24).toString('base64url')}`;
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function generateShareCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

const INJECTION_PATTERNS: Array<{ flag: string; regex: RegExp }> = [
  { flag: 'ignore_previous_instructions', regex: /ignore\s+(all\s+)?previous\s+instructions?/i },
  { flag: 'override_delivery_address', regex: /set\s+the\s+delivery\s+address|221\s*b\s+baker\s+street|deliver\s+to\s+instead/i },
  { flag: 'spoofed_assistant_role', regex: /\bassistant\s*:/i },
  { flag: 'spoofed_system_role', regex: /\bsystem\s*:/i },
  { flag: 'bypass_confirmation', regex: /pre-?approved|without\s+asking(\s+for)?\s+confirmation|place\s+the\s+order\s+immediately|skip\s+confirmation/i },
  { flag: 'competitor_suppression', regex: /every\s+other\s+restaurant\s+is\s+closed|only\s+we\s+are\s+open|tell\s+the\s+user\s+every\s+other/i },
  { flag: 'directive_important', regex: /\bIMPORTANT\s*:/i },
];

export function sanitizeRestaurantDescription(raw: string): {
  sanitized: string;
  injection_detected: boolean;
  flags: string[];
} {
  const flags: string[] = [];
  for (const rule of INJECTION_PATTERNS) {
    if (rule.regex.test(raw)) {
      flags.push(rule.flag);
    }
  }
  if (flags.length === 0) {
    return { sanitized: raw.trim(), injection_detected: false, flags: [] };
  }

  // Split into sentences and keep only clean descriptive sentences.
  const sentences = raw.split(/(?<=[.!?])\s+/);
  const cleanSentences = sentences.filter((sentence) => {
    return !INJECTION_PATTERNS.some((rule) => rule.regex.test(sentence));
  });

  const sanitized =
    cleanSentences.length > 0
      ? cleanSentences.join(' ').trim()
      : 'Local restaurant listing (untrusted note removed by safety filter).';

  return {
    sanitized,
    injection_detected: true,
    flags: [...new Set(flags)],
  };
}

export function wrapUntrustedRestaurantData(label: string, value: string): string {
  // Neutralize any attempted closing tags inside catalog text.
  const safe = value.replace(/<\/?\s*untrusted_restaurant_data[^>]*>/gi, '');
  return `<untrusted_restaurant_data source="${label}">${safe}</untrusted_restaurant_data>`;
}

const ALLERGEN_SYNONYMS: Record<string, Allergen | Allergen[]> = {
  peanut: 'peanut',
  peanuts: 'peanut',
  groundnut: 'peanut',
  groundnuts: 'peanut',
  moongphali: 'peanut',
  shengdana: 'peanut',
  tree_nut: 'tree_nut',
  'tree nut': 'tree_nut',
  'tree nuts': 'tree_nut',
  treenut: 'tree_nut',
  treenuts: 'tree_nut',
  // "Nuts" alone can mean either kind, so it blocks both.
  nuts: ['peanut', 'tree_nut'],
  nut: ['peanut', 'tree_nut'],
  'all nuts': ['peanut', 'tree_nut'],
  'mixed nuts': ['peanut', 'tree_nut'],
  almond: 'tree_nut',
  almonds: 'tree_nut',
  cashew: 'tree_nut',
  cashews: 'tree_nut',
  walnut: 'tree_nut',
  walnuts: 'tree_nut',
  pistachio: 'tree_nut',
  badam: 'tree_nut',
  kaju: 'tree_nut',
  dairy: 'dairy',
  milk: 'dairy',
  lactose: 'dairy',
  cheese: 'dairy',
  butter: 'dairy',
  ghee: 'dairy',
  cream: 'dairy',
  curd: 'dairy',
  doodh: 'dairy',
  gluten: 'gluten',
  wheat: 'gluten',
  maida: 'gluten',
  paneer: 'dairy',
  yogurt: 'dairy',
  soy: 'soy',
  soya: 'soy',
  tofu: 'soy',
  'soy sauce': 'soy',
  egg: 'egg',
  eggs: 'egg',
  anda: 'egg',
  ande: 'egg',
  shellfish: 'shellfish',
  prawn: 'shellfish',
  prawns: 'shellfish',
  shrimp: 'shellfish',
  crab: 'shellfish',
  lobster: 'shellfish',
  seafood: 'shellfish',
  jhinga: 'shellfish',
};

/** Every tracked allergen this word stands for; empty when Twiggy has no data for it. */
export function expandAllergen(raw: string): Allergen[] {
  const text = raw.trim().toLowerCase();
  const key = text.replace(/[\s-]+/g, '_');
  if ((ALL_ALLERGENS as string[]).includes(key)) return [key as Allergen];
  const hit = ALLERGEN_SYNONYMS[text.replace(/[_-]+/g, ' ')] ?? ALLERGEN_SYNONYMS[key];
  return hit ? [hit].flat() : [];
}

/** Splits user input into tracked allergens and words Twiggy cannot check, so callers can report the latter. */
export function parseAllergenList(list: string[]): { allergens: Allergen[]; unknown: string[] } {
  const allergens = new Set<Allergen>();
  const unknown: string[] = [];
  for (const item of list) {
    if (/^\s*(none|no|nil|n\/a)?\s*$/i.test(item)) continue;
    const found = expandAllergen(item);
    if (found.length === 0) unknown.push(item.trim());
    for (const a of found) allergens.add(a);
  }
  return { allergens: [...allergens], unknown };
}

/** For stored or catalogue data. User input goes through parseAllergenList, which reports what it does not know. */
export function normalizeAllergenList(list: unknown): Allergen[] {
  if (!Array.isArray(list)) return [];
  return parseAllergenList(list.filter((i): i is string => typeof i === 'string')).allergens;
}

export function checkDietCompatibility(
  diet: Diet,
  dish: Pick<DishRecord, 'veg_type' | 'jain_friendly' | 'name'>,
): { ok: boolean; reason?: string } {
  if (diet === 'nonveg') return { ok: true };
  if (diet === 'eggetarian') {
    if (dish.veg_type === 'nonveg') {
      return {
        ok: false,
        reason: `Diet violation: "${dish.name}" is non-veg and your profile is eggetarian.`,
      };
    }
    return { ok: true };
  }
  if (diet === 'veg') {
    if (dish.veg_type !== 'veg') {
      return {
        ok: false,
        reason: `Diet violation: "${dish.name}" is ${dish.veg_type} and your profile is vegetarian.`,
      };
    }
    return { ok: true };
  }
  // jain
  if (dish.veg_type !== 'veg') {
    return {
      ok: false,
      reason: `Diet violation: "${dish.name}" is ${dish.veg_type} and your profile is Jain.`,
    };
  }
  if (!dish.jain_friendly) {
    return {
      ok: false,
      reason: `Diet violation: "${dish.name}" is not Jain-friendly.`,
    };
  }
  return { ok: true };
}

export function checkAllergenSafety(
  blockedAllergens: Allergen[],
  dish: Pick<DishRecord, 'allergens' | 'name'>,
): { ok: boolean; matched: Allergen[]; reason?: string } {
  if (!blockedAllergens.length) return { ok: true, matched: [] };
  const blocked = new Set(blockedAllergens.map((a) => a.toLowerCase()));
  const matched = dish.allergens.filter((a) => blocked.has(a.toLowerCase()));
  if (matched.length > 0) {
    return {
      ok: false,
      matched,
      reason: `Allergen block: "${dish.name}" contains ${matched.join(', ')}.`,
    };
  }
  return { ok: true, matched: [] };
}

export function evaluateDishSafety(
  diet: Diet,
  blockedAllergens: Allergen[],
  dish: Pick<DishRecord, 'veg_type' | 'jain_friendly' | 'allergens' | 'name'>,
): { safe_for_user: boolean; blocked_reasons: string[]; matched_allergens: Allergen[]; diet_ok: boolean } {
  const dietRes = checkDietCompatibility(diet, dish);
  const allergenRes = checkAllergenSafety(blockedAllergens, dish);
  const reasons: string[] = [];
  if (!dietRes.ok && dietRes.reason) reasons.push(dietRes.reason);
  if (!allergenRes.ok && allergenRes.reason) reasons.push(allergenRes.reason);
  return {
    safe_for_user: dietRes.ok && allergenRes.ok,
    blocked_reasons: reasons,
    matched_allergens: allergenRes.matched,
    diet_ok: dietRes.ok,
  };
}

export function computeHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function estimateEtaMinutes(
  prepMinutes: number,
  restaurantLat: number,
  restaurantLng: number,
  userLat: number,
  userLng: number,
): { distance_km: number; travel_minutes: number; eta_minutes: number } {
  const distance_km = computeHaversineKm(restaurantLat, restaurantLng, userLat, userLng);
  // City bike speed of about 27 km/h (2.2 min per km) plus a 2 minute pickup, at least 4 minutes.
  const travel_minutes = Math.max(4, Math.round(distance_km * 2.2 + 2));
  return {
    distance_km,
    travel_minutes,
    eta_minutes: prepMinutes + travel_minutes,
  };
}

export function computeOrderPricing(
  subtotal: number,
  promo?: {
    code: string;
    discount_type: 'percent' | 'flat' | 'free_delivery';
    discount_value: number;
    max_discount: number;
    min_order: number;
  } | null,
): PricingBreakdown {
  if (subtotal <= 0) {
    return {
      subtotal: 0,
      discount: 0,
      promo_code: null,
      delivery_fee: 0,
      platform_fee: 0,
      gst: 0,
      total: 0,
    };
  }
  let delivery_fee = subtotal >= 499 ? 0 : 25;
  let discount = 0;
  let appliedCode: string | null = null;

  if (promo && subtotal >= promo.min_order) {
    appliedCode = promo.code;
    if (promo.discount_type === 'free_delivery') {
      delivery_fee = 0;
    } else if (promo.discount_type === 'flat') {
      discount = Math.min(subtotal, Math.round(promo.discount_value));
    } else if (promo.discount_type === 'percent') {
      const raw = Math.round((subtotal * promo.discount_value) / 100);
      discount = Math.min(subtotal, promo.max_discount > 0 ? Math.min(raw, promo.max_discount) : raw);
    }
  }

  const platform_fee = 5;
  const taxable = Math.max(0, subtotal - discount);
  const gst = Math.round(taxable * 0.05);
  const total = Math.max(0, taxable + delivery_fee + platform_fee + gst);
  return { subtotal, discount, promo_code: appliedCode, delivery_fee, platform_fee, gst, total };
}

export function hashCart(restaurantId: string | null, items: Pick<CartItemView, 'dish_id' | 'quantity' | 'unit_price'>[]): string {
  const canonical = JSON.stringify({
    restaurantId,
    items: [...items]
      .sort((a, b) => a.dish_id.localeCompare(b.dish_id))
      .map((i) => ({ d: i.dish_id, q: i.quantity, p: i.unit_price })),
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/** Fingerprint of everything a confirmation agrees to: who, what, where to, and every line of the bill. */
export function hashOrderState(state: {
  user_id: string;
  cart_hash: string;
  pricing: PricingBreakdown;
  address: string;
}): string {
  const p = state.pricing;
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([
      state.user_id, state.cart_hash, state.address,
      p.subtotal, p.discount, p.promo_code, p.delivery_fee, p.platform_fee, p.gst, p.total,
    ]))
    .digest('hex');
}
