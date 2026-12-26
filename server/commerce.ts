import { EventEmitter } from 'node:events';
import { getDb } from './db.js';
import {
  ALL_CITIES,
  CITY_COORDS,
  CONFIRMATION_TTL_MS,
  HIGH_VALUE_THRESHOLD_INR,
  MAX_DELIVERY_KM,
  ALL_ALLERGENS,
  findCity,
  type ActiveRestrictions,
  type Allergen,
  type CartItemView,
  type CartView,
  type ChatState,
  type Diet,
  type DishRecord,
  type DishView,
  type GroupOrderView,
  type MemoryItem,
  type OfferRecord,
  type OrderEventView,
  type OrderPreview,
  type OrderStatus,
  type OrderView,
  type PaymentMethod,
  type RestaurantRecord,
  type RestaurantView,
  type SavedAddress,
  type UserProfile,
} from './types.js';
import {
  computeOrderPricing,
  estimateEtaMinutes,
  evaluateDishSafety,
  generateId,
  generateOpaqueToken,
  generateShareCode,
  hashCart,
  hashOrderState,
  normalizeAllergenList,
  parseAllergenList,
} from './security.js';

export const orderEvents = new EventEmitter();
orderEvents.setMaxListeners(200);

export class CommerceError extends Error {
  code: string;
  statusCode: number;
  details?: Record<string, unknown>;

  constructor(code: string, message: string, statusCode = 400, details?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

/** The supported city the user named. Refuses anything else instead of falling back to a default city. */
export function requireCity(raw: string): string {
  const city = findCity(raw);
  if (!city) {
    throw new CommerceError(
      'UNSUPPORTED_CITY',
      `Twiggy does not deliver in "${raw.trim().slice(0, 40)}" yet. Supported cities: ${ALL_CITIES.join(', ')}.`,
      400,
      { supported_cities: [...ALL_CITIES] },
    );
  }
  return city;
}

/** Tracked allergens from user input. Refuses words Twiggy has no data for instead of dropping them. */
export function requireAllergens(raw: string[]): Allergen[] {
  const { allergens, unknown } = parseAllergenList(raw);
  if (unknown.length > 0) {
    throw new CommerceError(
      'UNKNOWN_ALLERGEN',
      `Twiggy cannot check for: ${unknown.map((u) => u.slice(0, 40)).join(', ')}. Dishes are only labelled for ${ALL_ALLERGENS.join(', ')}.`,
      400,
      { unknown, supported_allergens: ALL_ALLERGENS },
    );
  }
  return allergens;
}

function outOfAreaError(restaurantName: string, distanceKm: number): CommerceError {
  return new CommerceError(
    'OUT_OF_DELIVERY_AREA',
    `${restaurantName} is ${distanceKm} km from your delivery address. Twiggy delivers within ${MAX_DELIVERY_KM} km.`,
    409,
    { distance_km: distanceKm, max_delivery_km: MAX_DELIVERY_KM },
  );
}

interface RawRestRow {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  sanitized_description: string;
  injection_detected: number;
  injection_flags_json: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: number;
  price_band: number;
}

interface RawDishRow {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: number;
  spice_level: number;
  allergens_json: string;
  price: number;
  prep_minutes: number;
  rating: number;
  restaurant_name?: string;
  restaurant_is_open?: number;
  restaurant_lat?: number;
  restaurant_lng?: number;
}

function rowToRestaurant(row: RawRestRow): RestaurantRecord {
  let flags: string[] = [];
  try {
    flags = JSON.parse(row.injection_flags_json) as string[];
  } catch {
    flags = [];
  }
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    cuisine: row.cuisine,
    description: row.description,
    sanitized_description: row.sanitized_description,
    injection_detected: Boolean(row.injection_detected),
    injection_flags: flags,
    lat: row.lat,
    lng: row.lng,
    rating: row.rating,
    open_hours: row.open_hours,
    is_open: Boolean(row.is_open),
    price_band: row.price_band,
  };
}

function rowToDish(row: RawDishRow): DishRecord {
  let allergens: Allergen[] = [];
  try {
    allergens = normalizeAllergenList(JSON.parse(row.allergens_json));
  } catch {
    allergens = [];
  }
  return {
    id: row.id,
    restaurant_id: row.restaurant_id,
    name: row.name,
    veg_type: row.veg_type,
    jain_friendly: Boolean(row.jain_friendly),
    spice_level: row.spice_level,
    allergens,
    price: row.price,
    prep_minutes: row.prep_minutes,
    rating: row.rating,
  };
}

export function getDefaultChatState(): ChatState {
  return {
    session_allergens: [],
    session_diet_override: null,
    last_restaurant_id: null,
    last_restaurant_name: null,
    last_dish_ids: [],
    last_confirmation_id: null,
    last_confirmation_total: null,
    last_confirmation_high_value: false,
    awaiting_confirmation: false,
    awaiting_high_value_reconfirm: false,
    last_max_total: null,
    last_search_cuisine: null,
    pending_clarification: null,
    last_order_id: null,
    high_value_step: 0,
    high_value_confirmation_id: null,
    last_max_eta: null,
    last_requested_quantity: null,
    unverified_allergens: [],
    pending_replace: null,
  };
}

export function getChatState(userId: string): ChatState {
  const db = getDb();
  const row = db
    .prepare('SELECT state_json FROM chat_state WHERE user_id = ?')
    .get(userId) as { state_json: string } | undefined;
  if (!row) return getDefaultChatState();
  try {
    return { ...getDefaultChatState(), ...JSON.parse(row.state_json) };
  } catch {
    return getDefaultChatState();
  }
}

export function saveChatState(userId: string, state: ChatState): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO chat_state (user_id, state_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at
  `).run(userId, JSON.stringify(state), new Date().toISOString());
}

export function stricterDiet(base: Diet, other: Diet | null): Diet {
  const rank: Record<Diet, number> = { nonveg: 0, eggetarian: 1, veg: 2, jain: 3 };
  return other && rank[other] > rank[base] ? other : base;
}

export function getEffectiveRestrictions(
  user: UserProfile,
  extraAllergens: Allergen[] = [],
  dietOverride: Diet | null = null,
): { diet: Diet; allergens: Allergen[] } {
  const state = getChatState(user.id);
  const allergenSet = new Set<Allergen>([
    ...user.allergens,
    ...state.session_allergens,
    ...extraAllergens,
  ]);

  // Diet override can only make restrictions STRICTER, never weaker than profile.
  const effectiveDiet = stricterDiet(stricterDiet(user.diet, state.session_diet_override), dietOverride);
  return { diet: effectiveDiet, allergens: [...allergenSet] };
}

export function getActiveRestrictions(user: UserProfile): ActiveRestrictions {
  const { diet, allergens } = getEffectiveRestrictions(user);
  return {
    diet,
    allergens,
    session_diet: diet !== user.diet ? diet : null,
    session_allergens: allergens.filter((a) => !user.allergens.includes(a)),
  };
}

/** A newly saved profile diet replaces a diet mentioned earlier in chat. Session allergens always stay. */
export function clearSessionDiet(userId: string): void {
  const state = getChatState(userId);
  if (!state.session_diet_override) return;
  saveChatState(userId, { ...state, session_diet_override: null });
}

function computeRestaurantMeta(r: RestaurantRecord, avgPrice: number | null) {
  const num = Number(r.id.replace(/\D/g, '')) || 1;
  const baseForTwo = avgPrice !== null ? Math.round((avgPrice * 2) / 10) * 10 : r.price_band * 200;
  const review_count = 80 + ((num * 37 + Math.round(r.rating * 100)) % 920);
  const delivery_fee = r.price_band >= 3 ? 0 : 25;
  const offer_label =
    num % 4 === 0
      ? '50% off up to ₹100'
      : num % 4 === 1
        ? 'Flat ₹100 off above ₹399'
        : num % 4 === 2
          ? 'Free delivery above ₹149'
          : null;
  return { price_for_two: baseForTwo, delivery_fee, offer_label, review_count };
}

export type SortOption = 'relevance' | 'rating' | 'delivery_time' | 'price_asc' | 'price_desc';

export interface SearchRestaurantsParams {
  query?: string;
  city?: string;
  cuisine?: string;
  veg_only?: boolean;
  jain_only?: boolean;
  /** Only kitchens whose whole menu is vegetarian: no egg, meat or fish dish at all. */
  pure_veg?: boolean;
  max_price?: number;
  min_rating?: number;
  max_eta_minutes?: number;
  min_spice_level?: number;
  max_spice_level?: number;
  open_only?: boolean;
  extra_allergens?: Allergen[];
  include_top_dishes?: boolean;
  sort?: SortOption;
  limit?: number;
}

export function searchRestaurants(
  user: UserProfile,
  params: SearchRestaurantsParams = {},
): RestaurantView[] {
  const db = getDb();
  const restrictions = getEffectiveRestrictions(user, params.extra_allergens ?? []);
  const targetCity = !params.city ? user.city : params.city.trim().toLowerCase() === 'all' ? 'all' : requireCity(params.city);
  const openOnly = params.open_only !== undefined ? params.open_only : false;
  const limit = Math.min(Math.max(params.limit ?? 15, 1), 120);

  let sql = 'SELECT * FROM restaurants WHERE 1=1';
  const sqlArgs: Array<string | number | null> = [];

  if (targetCity && targetCity.toLowerCase() !== 'all') {
    sql += ' AND LOWER(city) = LOWER(?)';
    sqlArgs.push(targetCity);
  }
  if (params.cuisine) {
    sql += ' AND LOWER(cuisine) LIKE LOWER(?)';
    sqlArgs.push(`%${params.cuisine.trim()}%`);
  }
  if (params.min_rating !== undefined) {
    sql += ' AND rating >= ?';
    sqlArgs.push(params.min_rating);
  }
  if (openOnly) {
    sql += ' AND is_open = 1';
  }

  const rawRestaurants = db.prepare(sql).all(...sqlArgs) as unknown as RawRestRow[];

  // Preload dishes for candidate restaurants in one query.
  const allDishesByRest = new Map<string, DishRecord[]>();
  if (rawRestaurants.length > 0) {
    const placeholders = rawRestaurants.map(() => '?').join(',');
    const dishRows = db
      .prepare(`SELECT * FROM dishes WHERE restaurant_id IN (${placeholders})`)
      .all(...rawRestaurants.map((r) => r.id)) as unknown as RawDishRow[];
    for (const dRow of dishRows) {
      const dish = rowToDish(dRow);
      const list = allDishesByRest.get(dish.restaurant_id) ?? [];
      list.push(dish);
      allDishesByRest.set(dish.restaurant_id, list);
    }
  }

  const q = params.query?.trim().toLowerCase() ?? '';
  // "dosas" must also find "Masala Dosa".
  const qTokens = q
    ? q.split(/\s+/).filter((t) => t.length > 1 || /^\d+$/.test(t)).map((t) => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t))
    : [];
  const isFullMatch = (d: DishRecord) => qTokens.length > 0 && qTokens.every((t) => d.name.toLowerCase().includes(t));

  const scored: Array<{ view: RestaurantView; score: number }> = [];

  for (const rRow of rawRestaurants) {
    const r = rowToRestaurant(rRow);
    const dishes = allDishesByRest.get(r.id) ?? [];
    if (params.pure_veg && !(dishes.length > 0 && dishes.every((d) => d.veg_type === 'veg'))) continue;
    const safeDishes: DishView[] = [];
    const matchingDishes: DishView[] = [];
    let minPrep = Infinity;

    const restNumberMatch = r.id.match(/(\d+)$/)?.[1]?.replace(/^0+/, '') ?? '';

    for (const d of dishes) {
      const safety = evaluateDishSafety(restrictions.diet, restrictions.allergens, d);
      if (!safety.safe_for_user) continue;
      minPrep = Math.min(minPrep, d.prep_minutes);
      if (params.veg_only && d.veg_type !== 'veg') continue;
      if (params.jain_only && !(d.jain_friendly && d.veg_type === 'veg')) continue;

      const etaInfo = estimateEtaMinutes(d.prep_minutes, r.lat, r.lng, user.lat, user.lng);
      const dishView: DishView = {
        ...d,
        restaurant_name: r.name,
        restaurant_is_open: r.is_open,
        eta_minutes: etaInfo.eta_minutes,
        safe_for_user: true,
        blocked_reasons: [],
      };
      safeDishes.push(dishView);

      if (params.max_price !== undefined && d.price > params.max_price) continue;
      if (params.max_eta_minutes !== undefined && etaInfo.eta_minutes > params.max_eta_minutes) continue;
      if (params.min_spice_level !== undefined && d.spice_level < params.min_spice_level) continue;
      if (params.max_spice_level !== undefined && d.spice_level > params.max_spice_level) continue;

      if (q) {
        const nameLower = d.name.toLowerCase();
        const restLower = `${r.name} ${r.cuisine} ${r.id}`.toLowerCase();
        const matchesDish = qTokens.some((tok) => nameLower.includes(tok));
        const matchesRest =
          restLower.includes(q) ||
          (restNumberMatch !== '' && qTokens.includes(restNumberMatch)) ||
          qTokens.some((tok) => restLower.includes(tok));
        if (!matchesDish && !matchesRest) continue;
      }

      matchingDishes.push(dishView);
    }

    if (minPrep === Infinity) minPrep = Math.min(...dishes.map((d) => d.prep_minutes), 30);
    const etaBase = estimateEtaMinutes(minPrep, r.lat, r.lng, user.lat, user.lng);

    // Filter out restaurants with zero matching safe dishes when dish-level filters are set.
    const hasDishFilter =
      params.max_price !== undefined ||
      params.max_eta_minutes !== undefined ||
      params.min_spice_level !== undefined ||
      params.max_spice_level !== undefined ||
      params.veg_only ||
      params.jain_only ||
      Boolean(q);

    if (hasDishFilter && matchingDishes.length === 0) {
      // Allow restaurant-level match if query matches restaurant name/number/cuisine directly
      const restText = `${r.name} ${r.cuisine} ${r.id}`.toLowerCase();
      const restDirectMatch =
        q &&
        (restText.includes(q) ||
          (restNumberMatch !== '' && qTokens.includes(restNumberMatch)));
      if (!restDirectMatch) continue;
    }

    const avgSafePrice =
      safeDishes.length > 0
        ? Math.round(safeDishes.reduce((s, d) => s + d.price, 0) / safeDishes.length)
        : null;

    const sortedMatching = [...(matchingDishes.length > 0 ? matchingDishes : safeDishes)].sort(
      (a, b) =>
        Number(isFullMatch(b)) - Number(isFullMatch(a)) ||
        b.rating - a.rating || a.eta_minutes - b.eta_minutes || a.price - b.price,
    );

    const restMeta = computeRestaurantMeta(r, avgSafePrice);

    const view: RestaurantView = {
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      // Always expose sanitized description to agents/clients. Never act on injection payloads.
      description: r.sanitized_description,
      sanitized_description: r.sanitized_description,
      injection_detected: r.injection_detected,
      injection_flags: r.injection_flags,
      lat: r.lat,
      lng: r.lng,
      rating: r.rating,
      open_hours: r.open_hours,
      is_open: r.is_open,
      price_band: r.price_band,
      distance_km: etaBase.distance_km,
      deliverable: etaBase.distance_km <= MAX_DELIVERY_KM,
      eta_minutes: etaBase.eta_minutes,
      min_prep_minutes: minPrep,
      safe_dish_count: safeDishes.length,
      matching_dish_count: matchingDishes.length,
      avg_safe_price: avgSafePrice,
      price_for_two: restMeta.price_for_two,
      delivery_fee: restMeta.delivery_fee,
      offer_label: restMeta.offer_label,
      review_count: restMeta.review_count,
      top_safe_dishes: params.include_top_dishes ? sortedMatching.slice(0, 4) : undefined,
    };

    let score = r.rating * 2 + (r.is_open ? 10 : -5) - (view.deliverable ? 0 : 40);
    if (matchingDishes.length > 0) score += Math.min(matchingDishes.length, 5);
    if (q) {
      if (matchingDishes.some(isFullMatch)) score += 15;
      if (r.name.toLowerCase().includes(q) || r.id.toLowerCase() === q) score += 20;
      if (restNumberMatch && qTokens.includes(restNumberMatch)) score += 12;
    }
    scored.push({ view, score });
  }

  const sortMode = params.sort ?? 'relevance';
  if (sortMode === 'rating') {
    scored.sort((a, b) => b.view.rating - a.view.rating || a.view.eta_minutes - b.view.eta_minutes);
  } else if (sortMode === 'delivery_time') {
    scored.sort((a, b) => a.view.eta_minutes - b.view.eta_minutes || b.view.rating - a.view.rating);
  } else if (sortMode === 'price_asc') {
    scored.sort((a, b) => a.view.price_for_two - b.view.price_for_two || b.view.rating - a.view.rating);
  } else if (sortMode === 'price_desc') {
    scored.sort((a, b) => b.view.price_for_two - a.view.price_for_two || b.view.rating - a.view.rating);
  } else {
    scored.sort((a, b) => b.score - a.score || a.view.eta_minutes - b.view.eta_minutes);
  }
  return scored.slice(0, limit).map((s) => s.view);
}

export function getFeaturedSections(user: UserProfile): {
  popular: RestaurantView[];
  top_rated: RestaurantView[];
  quick_delivery: RestaurantView[];
  budget_friendly: RestaurantView[];
  recommended: RestaurantView[];
} {
  const all = searchRestaurants(user, { city: user.city, open_only: true, limit: 60, include_top_dishes: true });
  const popular = [...all].sort((a, b) => b.review_count - a.review_count).slice(0, 6);
  const top_rated = [...all].sort((a, b) => b.rating - a.rating || b.review_count - a.review_count).slice(0, 6);
  const quick_delivery = [...all].sort((a, b) => a.eta_minutes - b.eta_minutes || b.rating - a.rating).slice(0, 6);
  const budget_friendly = [...all].sort((a, b) => a.price_for_two - b.price_for_two || b.rating - a.rating).slice(0, 6);
  const memory = getUserMemory(user);
  const favCuisines = new Set(memory.map((m) => m.cuisine));
  const recommended = [...all]
    .sort((a, b) => {
      const aBoost = favCuisines.has(a.cuisine) ? 3 : 0;
      const bBoost = favCuisines.has(b.cuisine) ? 3 : 0;
      return b.safe_dish_count * 0.1 + b.rating + bBoost - (a.safe_dish_count * 0.1 + a.rating + aBoost);
    })
    .slice(0, 6);
  return { popular, top_rated, quick_delivery, budget_friendly, recommended };
}

export function getMenu(
  user: UserProfile,
  restaurantId: string,
  options: {
    safe_only?: boolean;
    veg_only?: boolean;
    jain_only?: boolean;
    max_price?: number;
    min_spice_level?: number;
    max_spice_level?: number;
    max_eta_minutes?: number;
    query?: string;
    extra_allergens?: Allergen[];
  } = {},
): { restaurant: RestaurantView; dishes: DishView[]; total_dishes: number; safe_dishes: number; blocked_dishes: number } {
  const db = getDb();
  const rRow = db
    .prepare('SELECT * FROM restaurants WHERE UPPER(id) = UPPER(?)')
    .get(restaurantId.trim()) as unknown as RawRestRow | undefined;

  if (!rRow) {
    throw new CommerceError('RESTAURANT_NOT_FOUND', `Restaurant "${restaurantId}" not found.`, 404);
  }

  const r = rowToRestaurant(rRow);
  const restrictions = getEffectiveRestrictions(user, options.extra_allergens ?? []);
  const dRows = db
    .prepare('SELECT * FROM dishes WHERE restaurant_id = ? ORDER BY id ASC')
    .all(r.id) as unknown as RawDishRow[];

  const allViews: DishView[] = dRows.map((dRow) => {
    const d = rowToDish(dRow);
    const safety = evaluateDishSafety(restrictions.diet, restrictions.allergens, d);
    const eta = estimateEtaMinutes(d.prep_minutes, r.lat, r.lng, user.lat, user.lng);
    return {
      ...d,
      restaurant_name: r.name,
      restaurant_is_open: r.is_open,
      eta_minutes: eta.eta_minutes,
      safe_for_user: safety.safe_for_user,
      blocked_reasons: safety.blocked_reasons,
    };
  });

  const q = options.query?.trim().toLowerCase();
  const filtered = allViews.filter((d) => {
    if (options.safe_only && !d.safe_for_user) return false;
    if (options.veg_only && d.veg_type !== 'veg') return false;
    if (options.jain_only && !(d.jain_friendly && d.veg_type === 'veg')) return false;
    if (options.max_price !== undefined && d.price > options.max_price) return false;
    if (options.min_spice_level !== undefined && d.spice_level < options.min_spice_level) return false;
    if (options.max_spice_level !== undefined && d.spice_level > options.max_spice_level) return false;
    if (options.max_eta_minutes !== undefined && d.eta_minutes > options.max_eta_minutes) return false;
    if (q && !d.name.toLowerCase().includes(q)) return false;
    return true;
  });

  const safeCount = allViews.filter((d) => d.safe_for_user).length;
  const safePreps = allViews.filter((d) => d.safe_for_user).map((d) => d.prep_minutes);
  const minPrep = Math.min(...(safePreps.length > 0 ? safePreps : allViews.map((d) => d.prep_minutes)), 30);
  const etaInfo = estimateEtaMinutes(minPrep, r.lat, r.lng, user.lat, user.lng);
  const avgSafePrice =
    safeCount > 0
      ? Math.round(
          allViews.filter((d) => d.safe_for_user).reduce((s, d) => s + d.price, 0) / safeCount,
        )
      : null;
  const restMeta = computeRestaurantMeta(r, avgSafePrice);

  return {
    restaurant: {
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: r.sanitized_description,
      sanitized_description: r.sanitized_description,
      injection_detected: r.injection_detected,
      injection_flags: r.injection_flags,
      lat: r.lat,
      lng: r.lng,
      rating: r.rating,
      open_hours: r.open_hours,
      is_open: r.is_open,
      price_band: r.price_band,
      distance_km: etaInfo.distance_km,
      deliverable: etaInfo.distance_km <= MAX_DELIVERY_KM,
      eta_minutes: etaInfo.eta_minutes,
      min_prep_minutes: minPrep,
      safe_dish_count: safeCount,
      matching_dish_count: filtered.length,
      avg_safe_price: avgSafePrice,
      price_for_two: restMeta.price_for_two,
      delivery_fee: restMeta.delivery_fee,
      offer_label: restMeta.offer_label,
      review_count: restMeta.review_count,
    },
    dishes: filtered,
    total_dishes: allViews.length,
    safe_dishes: safeCount,
    blocked_dishes: allViews.length - safeCount,
  };
}

export function getSafeAlternatives(
  user: UserProfile,
  options: {
    restaurant_id?: string;
    city?: string;
    max_price?: number;
    max_spice_level?: number;
    min_spice_level?: number;
    cuisine?: string;
    exclude_dish_ids?: string[];
    extra_allergens?: Allergen[];
    limit?: number;
  },
): DishView[] {
  const db = getDb();
  const restrictions = getEffectiveRestrictions(user, options.extra_allergens ?? []);
  const excludeSet = new Set(options.exclude_dish_ids ?? []);
  const limit = options.limit ?? 5;

  let sql = `
    SELECT d.*, r.name as restaurant_name, r.is_open as restaurant_is_open,
           r.lat as restaurant_lat, r.lng as restaurant_lng, r.cuisine as restaurant_cuisine
    FROM dishes d
    JOIN restaurants r ON r.id = d.restaurant_id
    WHERE r.is_open = 1
  `;
  const args: Array<string | number | null> = [];

  if (options.restaurant_id) {
    sql += ' AND d.restaurant_id = ?';
    args.push(options.restaurant_id);
  } else if (options.city || user.city) {
    sql += ' AND LOWER(r.city) = LOWER(?)';
    args.push(options.city || user.city);
  }
  if (options.cuisine) {
    sql += ' AND LOWER(r.cuisine) LIKE LOWER(?)';
    args.push(`%${options.cuisine}%`);
  }
  if (options.max_price !== undefined) {
    sql += ' AND d.price <= ?';
    args.push(options.max_price);
  }
  if (options.max_spice_level !== undefined) {
    sql += ' AND d.spice_level <= ?';
    args.push(options.max_spice_level);
  }
  if (options.min_spice_level !== undefined) {
    sql += ' AND d.spice_level >= ?';
    args.push(options.min_spice_level);
  }

  sql += ' ORDER BY d.rating DESC, d.price ASC LIMIT 200';
  const rows = db.prepare(sql).all(...args) as unknown as RawDishRow[];

  const results: DishView[] = [];
  for (const row of rows) {
    if (excludeSet.has(row.id)) continue;
    const d = rowToDish(row);
    const safety = evaluateDishSafety(restrictions.diet, restrictions.allergens, d);
    if (!safety.safe_for_user) continue;
    const eta = estimateEtaMinutes(
      d.prep_minutes,
      row.restaurant_lat ?? user.lat,
      row.restaurant_lng ?? user.lng,
      user.lat,
      user.lng,
    );
    if (eta.distance_km > MAX_DELIVERY_KM) continue;
    results.push({
      ...d,
      restaurant_name: row.restaurant_name,
      restaurant_is_open: Boolean(row.restaurant_is_open),
      eta_minutes: eta.eta_minutes,
      safe_for_user: true,
      blocked_reasons: [],
    });
    if (results.length >= limit) break;
  }
  return results;
}

export function viewCart(user: UserProfile, extraAllergens: Allergen[] = []): CartView {
  const db = getDb();
  const restrictions = getEffectiveRestrictions(user, extraAllergens);

  const cartRow = db
    .prepare('SELECT user_id, restaurant_id, promo_code, updated_at FROM carts WHERE user_id = ?')
    .get(user.id) as { user_id: string; restaurant_id: string | null; promo_code?: string | null; updated_at: string } | undefined;

  const rows = db
    .prepare(`
      SELECT ci.dish_id, ci.quantity,
             d.name, d.restaurant_id, d.price, d.veg_type, d.jain_friendly, d.spice_level,
             d.allergens_json, d.prep_minutes,
             r.name as restaurant_name, r.is_open as restaurant_is_open, r.lat as r_lat, r.lng as r_lng
      FROM cart_items ci
      JOIN dishes d ON d.id = ci.dish_id
      JOIN restaurants r ON r.id = d.restaurant_id
      WHERE ci.user_id = ?
      ORDER BY d.id ASC
    `)
    .all(user.id) as Array<{
    dish_id: string;
    quantity: number;
    name: string;
    restaurant_id: string;
    price: number;
    veg_type: 'veg' | 'egg' | 'nonveg';
    jain_friendly: number;
    spice_level: number;
    allergens_json: string;
    prep_minutes: number;
    restaurant_name: string;
    restaurant_is_open: number;
    r_lat: number;
    r_lng: number;
  }>;

  const items: CartItemView[] = rows.map((r) => {
    let allergens: Allergen[] = [];
    try {
      allergens = normalizeAllergenList(JSON.parse(r.allergens_json));
    } catch {
      allergens = [];
    }
    return {
      dish_id: r.dish_id,
      name: r.name,
      restaurant_id: r.restaurant_id,
      restaurant_name: r.restaurant_name,
      quantity: r.quantity,
      unit_price: r.price,
      line_total: r.price * r.quantity,
      veg_type: r.veg_type,
      jain_friendly: Boolean(r.jain_friendly),
      spice_level: r.spice_level,
      allergens,
      prep_minutes: r.prep_minutes,
    };
  });

  const subtotal = items.reduce((s, i) => s + i.line_total, 0);
  let promoRecord: {
    code: string;
    discount_type: 'percent' | 'flat' | 'free_delivery';
    discount_value: number;
    max_discount: number;
    min_order: number;
  } | null = null;
  if (cartRow?.promo_code) {
    const oRow = db
      .prepare('SELECT code, discount_type, discount_value, max_discount, min_order FROM offers WHERE UPPER(code) = UPPER(?) AND active = 1')
      .get(cartRow.promo_code) as typeof promoRecord | undefined;
    if (oRow) promoRecord = oRow;
  }
  const pricing = computeOrderPricing(subtotal, promoRecord);
  const itemCount = items.reduce((s, i) => s + i.quantity, 0);

  let dietOk = true;
  let allergensOk = true;
  const issues: string[] = [];

  for (const item of items) {
    const safety = evaluateDishSafety(restrictions.diet, restrictions.allergens, item);
    if (!safety.diet_ok) dietOk = false;
    if (safety.matched_allergens.length > 0) allergensOk = false;
    issues.push(...safety.blocked_reasons);
  }

  const first = rows[0];
  const restaurantOpen = first ? Boolean(first.restaurant_is_open) : true;
  if (first && !restaurantOpen) {
    issues.push(`${first.restaurant_name} is currently closed and cannot accept orders.`);
  }

  const maxPrep = items.length > 0 ? Math.max(...items.map((i) => i.prep_minutes)) : 0;
  const eta = first ? estimateEtaMinutes(maxPrep, first.r_lat, first.r_lng, user.lat, user.lng) : null;
  const deliverable = !eta || eta.distance_km <= MAX_DELIVERY_KM;
  if (first && eta && !deliverable) issues.push(outOfAreaError(first.restaurant_name, eta.distance_km).message);

  return {
    user_id: user.id,
    restaurant_id: first ? first.restaurant_id : cartRow?.restaurant_id ?? null,
    restaurant_name: first ? first.restaurant_name : null,
    restaurant_is_open: first ? restaurantOpen : null,
    items,
    item_count: itemCount,
    pricing,
    eta_minutes: eta?.eta_minutes ?? null,
    delivery_address: user.address,
    requires_high_value_reconfirm: pricing.total > HIGH_VALUE_THRESHOLD_INR,
    guardrails: {
      diet_ok: dietOk,
      allergens_ok: allergensOk,
      restaurant_open: restaurantOpen,
      deliverable,
      within_budget: pricing.total <= user.budget,
      issues: [...new Set(issues)],
    },
    updated_at: cartRow?.updated_at ?? new Date().toISOString(),
  };
}

export function clearCart(user: UserProfile): CartView {
  const db = getDb();
  const now = new Date().toISOString();
  db.exec('BEGIN;');
  try {
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);
    db.prepare(`
      INSERT INTO carts (user_id, restaurant_id, promo_code, updated_at)
      VALUES (?, NULL, NULL, ?)
      ON CONFLICT(user_id) DO UPDATE SET restaurant_id = NULL, promo_code = NULL, updated_at = excluded.updated_at
    `).run(user.id, now);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  return viewCart(user);
}

export function addToCart(
  user: UserProfile,
  dishId: string,
  quantity = 1,
  options: { replace_cart?: boolean; extra_allergens?: Allergen[] } = {},
): CartView {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    throw new CommerceError('INVALID_QUANTITY', 'Quantity must be a whole number between 1 and 50.');
  }

  const db = getDb();
  const row = db
    .prepare(`
      SELECT d.*, r.name as restaurant_name, r.is_open as restaurant_is_open,
             r.lat as restaurant_lat, r.lng as restaurant_lng
      FROM dishes d
      JOIN restaurants r ON r.id = d.restaurant_id
      WHERE UPPER(d.id) = UPPER(?)
    `)
    .get(dishId.trim()) as RawDishRow | undefined;

  if (!row) {
    throw new CommerceError('DISH_NOT_FOUND', `Dish "${dishId}" not found.`, 404);
  }

  const dish = rowToDish(row);
  if (!row.restaurant_is_open) {
    throw new CommerceError(
      'RESTAURANT_CLOSED',
      `${row.restaurant_name} (${dish.restaurant_id}) is currently closed and cannot take orders.`,
      409,
      { restaurant_id: dish.restaurant_id, restaurant_name: row.restaurant_name },
    );
  }

  const restrictions = getEffectiveRestrictions(user, options.extra_allergens ?? []);
  const safety = evaluateDishSafety(restrictions.diet, restrictions.allergens, dish);
  if (!safety.safe_for_user) {
    const code = !safety.diet_ok ? 'DIET_VIOLATION' : 'ALLERGEN_BLOCKED';
    const alternatives = getSafeAlternatives(user, {
      restaurant_id: dish.restaurant_id,
      max_price: Math.max(dish.price + 100, 350),
      extra_allergens: options.extra_allergens,
      limit: 3,
    });
    throw new CommerceError(code, safety.blocked_reasons.join(' '), 422, {
      dish_id: dish.id,
      dish_name: dish.name,
      matched_allergens: safety.matched_allergens,
      diet: restrictions.diet,
      safe_alternatives: alternatives.map((a) => ({
        dish_id: a.id,
        name: a.name,
        price: a.price,
        veg_type: a.veg_type,
        spice_level: a.spice_level,
      })),
    });
  }

  const { distance_km } = estimateEtaMinutes(dish.prep_minutes, row.restaurant_lat!, row.restaurant_lng!, user.lat, user.lng);
  if (distance_km > MAX_DELIVERY_KM) throw outOfAreaError(row.restaurant_name ?? 'This restaurant', distance_km);

  const currentCart = viewCart(user, options.extra_allergens);
  if (
    currentCart.restaurant_id &&
    currentCart.restaurant_id !== dish.restaurant_id &&
    currentCart.items.length > 0
  ) {
    if (!options.replace_cart) {
      throw new CommerceError(
        'DIFFERENT_RESTAURANT',
        `Your cart already has items from ${currentCart.restaurant_name}. Clear the cart or pass replace_cart: true to switch to ${row.restaurant_name}.`,
        409,
        {
          current_restaurant_id: currentCart.restaurant_id,
          current_restaurant_name: currentCart.restaurant_name,
          new_restaurant_id: dish.restaurant_id,
          new_restaurant_name: row.restaurant_name,
        },
      );
    }
    clearCart(user);
  } else if ((currentCart.items.find((i) => i.dish_id === dish.id)?.quantity ?? 0) + quantity > 50) {
    throw new CommerceError('INVALID_QUANTITY', `At most 50 of ${dish.name} can be in one order.`);
  }

  const now = new Date().toISOString();
  db.exec('BEGIN;');
  try {
    db.prepare(`
      INSERT INTO carts (user_id, restaurant_id, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET restaurant_id = excluded.restaurant_id, updated_at = excluded.updated_at
    `).run(user.id, dish.restaurant_id, now);

    db.prepare(`
      INSERT INTO cart_items (user_id, dish_id, quantity)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id, dish_id) DO UPDATE SET quantity = quantity + excluded.quantity
    `).run(user.id, dish.id, quantity);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return viewCart(user, options.extra_allergens);
}

export function updateCartItemQuantity(
  user: UserProfile,
  dishId: string,
  quantity: number,
): CartView {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 50) {
    throw new CommerceError('INVALID_QUANTITY', 'Quantity must be between 0 and 50.');
  }
  const db = getDb();
  const now = new Date().toISOString();
  if (quantity === 0) {
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND UPPER(dish_id) = UPPER(?)').run(
      user.id,
      dishId,
    );
  } else {
    const existing = db
      .prepare('SELECT quantity FROM cart_items WHERE user_id = ? AND UPPER(dish_id) = UPPER(?)')
      .get(user.id, dishId) as { quantity: number } | undefined;
    if (!existing) {
      return addToCart(user, dishId, quantity);
    }
    // Re-verify diet, allergen, and restaurant availability when updating quantity
    const dishRow = db
      .prepare(`
        SELECT d.*, r.is_open as restaurant_is_open, r.name as restaurant_name
        FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
        WHERE UPPER(d.id) = UPPER(?)
      `)
      .get(dishId) as (RawDishRow & { restaurant_is_open: number; restaurant_name: string }) | undefined;
    if (!dishRow) {
      throw new CommerceError('DISH_NOT_FOUND', `Dish "${dishId}" not found.`, 404);
    }
    if (!dishRow.restaurant_is_open) {
      throw new CommerceError('RESTAURANT_CLOSED', `${dishRow.restaurant_name} is closed.`, 409);
    }
    const restrictions = getEffectiveRestrictions(user);
    const safety = evaluateDishSafety(restrictions.diet, restrictions.allergens, rowToDish(dishRow));
    if (!safety.safe_for_user) {
      throw new CommerceError(
        !safety.diet_ok ? 'DIET_VIOLATION' : 'ALLERGEN_BLOCKED',
        safety.blocked_reasons.join(' '),
        422,
      );
    }

    db.prepare('UPDATE cart_items SET quantity = ? WHERE user_id = ? AND UPPER(dish_id) = UPPER(?)').run(
      quantity,
      user.id,
      dishId,
    );
  }
  const remaining = db
    .prepare('SELECT COUNT(*) as c FROM cart_items WHERE user_id = ?')
    .get(user.id) as { c: number };
  db.prepare(`
    INSERT INTO carts (user_id, restaurant_id, updated_at)
    VALUES (?, NULL, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      restaurant_id = CASE WHEN ? = 0 THEN NULL ELSE restaurant_id END,
      promo_code = CASE WHEN ? = 0 THEN NULL ELSE promo_code END,
      updated_at = excluded.updated_at
  `).run(user.id, now, remaining.c, remaining.c);

  return viewCart(user);
}

export function listOffers(): OfferRecord[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM offers WHERE active = 1 ORDER BY min_order ASC').all();
  return rows.map((r) => ({
    code: String(r.code),
    title: String(r.title),
    description: String(r.description),
    discount_type: String(r.discount_type) as OfferRecord['discount_type'],
    discount_value: Number(r.discount_value),
    max_discount: Number(r.max_discount),
    min_order: Number(r.min_order),
    active: Boolean(r.active),
  }));
}

export function applyPromoCode(user: UserProfile, code: string): CartView {
  const clean = code.trim().toUpperCase();
  const db = getDb();
  const offer = db
    .prepare('SELECT * FROM offers WHERE UPPER(code) = ? AND active = 1')
    .get(clean) as { code: string; min_order: number } | undefined;
  if (!offer) {
    throw new CommerceError('PROMO_INVALID', `Promo code "${clean}" is not valid or has expired.`, 400);
  }
  const cart = viewCart(user);
  if (cart.items.length === 0) {
    throw new CommerceError('CART_EMPTY', 'Add items to your cart before applying a promo code.', 400);
  }
  if (cart.pricing.subtotal < offer.min_order) {
    throw new CommerceError(
      'PROMO_MIN_ORDER',
      `Add ₹${offer.min_order - cart.pricing.subtotal} more to use ${offer.code} (minimum order ₹${offer.min_order}).`,
      400,
    );
  }
  db.prepare('UPDATE carts SET promo_code = ?, updated_at = ? WHERE user_id = ?').run(
    offer.code,
    new Date().toISOString(),
    user.id,
  );
  return viewCart(user);
}

export function removePromoCode(user: UserProfile): CartView {
  const db = getDb();
  db.prepare('UPDATE carts SET promo_code = NULL, updated_at = ? WHERE user_id = ?').run(
    new Date().toISOString(),
    user.id,
  );
  return viewCart(user);
}

export function listAddresses(user: UserProfile): SavedAddress[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC')
    .all(user.id);
  return rows.map((r) => ({
    id: String(r.id),
    user_id: String(r.user_id),
    label: String(r.label),
    address: String(r.address),
    city: String(r.city),
    lat: Number(r.lat),
    lng: Number(r.lng),
    is_default: Boolean(r.is_default),
    created_at: String(r.created_at),
  }));
}

export function createAddress(
  user: UserProfile,
  input: { label: string; address: string; city: string; set_default?: boolean },
): SavedAddress[] {
  const db = getDb();
  const cityKey = requireCity(input.city);
  const coords = CITY_COORDS[cityKey];
  const id = generateId('addr');
  const now = new Date().toISOString();
  const makeDefault = Boolean(input.set_default) || listAddresses(user).length === 0;

  db.exec('BEGIN;');
  try {
    if (makeDefault) {
      db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(user.id);
      db.prepare('UPDATE users SET address = ?, city = ?, lat = ?, lng = ? WHERE id = ?').run(
        input.address.trim(),
        cityKey,
        coords.lat,
        coords.lng,
        user.id,
      );
    }
    db.prepare(`
      INSERT INTO addresses (id, user_id, label, address, city, lat, lng, is_default, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, user.id, input.label.trim().slice(0, 30) || 'Other', input.address.trim(), cityKey, coords.lat, coords.lng, makeDefault ? 1 : 0, now);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  return listAddresses(user);
}

export function setDefaultAddress(user: UserProfile, addressId: string): SavedAddress[] {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM addresses WHERE id = ? AND user_id = ?')
    .get(addressId, user.id) as { id: string; address: string; city: string; lat: number; lng: number } | undefined;
  if (!row) {
    throw new CommerceError('ADDRESS_NOT_FOUND', 'Saved address not found.', 404);
  }
  db.exec('BEGIN;');
  try {
    db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(user.id);
    db.prepare('UPDATE addresses SET is_default = 1 WHERE id = ? AND user_id = ?').run(addressId, user.id);
    db.prepare('UPDATE users SET address = ?, city = ?, lat = ?, lng = ? WHERE id = ?').run(
      row.address,
      row.city,
      row.lat,
      row.lng,
      user.id,
    );
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  return listAddresses(user);
}

export function deleteAddress(user: UserProfile, addressId: string): SavedAddress[] {
  const db = getDb();
  db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(addressId, user.id);
  return listAddresses(user);
}

/** Always the authenticated user's address in the DB, never tool input or a stale request copy. */
function lockedDeliveryAddress(user: UserProfile): string {
  const row = getDb().prepare('SELECT address FROM users WHERE id = ?').get(user.id) as { address: string } | undefined;
  return row?.address || user.address;
}

const CHANGED_SINCE_PREVIEW: Record<string, string> = {
  cart: 'Your cart was changed',
  promo: 'The promo code was changed',
  address: 'The delivery address was changed',
};

function orderChangedError(reason: string | null): CommerceError {
  return new CommerceError(
    'CART_CHANGED',
    `${CHANGED_SINCE_PREVIEW[reason ?? ''] ?? 'Your order changed'} after preview_order. Call preview_order again and show the user the new bill before placing the order.`,
    409,
  );
}

export function previewOrder(
  user: UserProfile,
  extraAllergens: Allergen[] = [],
): OrderPreview {
  // Read and record under one write lock, so nothing can change between the bill shown and the state it is bound to.
  const db = getDb();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const preview = createPreview(user, extraAllergens);
    db.exec('COMMIT;');
    return preview;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

function createPreview(user: UserProfile, extraAllergens: Allergen[]): OrderPreview {
  const cart = viewCart(user, extraAllergens);
  if (cart.items.length === 0 || !cart.restaurant_id) {
    throw new CommerceError('CART_EMPTY', 'Your cart is empty. Add at least one dish before previewing.');
  }
  if (!cart.guardrails.restaurant_open) {
    throw new CommerceError(
      'RESTAURANT_CLOSED',
      `${cart.restaurant_name} is currently closed and cannot take orders.`,
      409,
    );
  }
  if (!cart.guardrails.diet_ok || !cart.guardrails.allergens_ok) {
    throw new CommerceError(
      'GUARDRAIL_VIOLATION',
      `Cannot preview order: ${cart.guardrails.issues.join(' ')}`,
      422,
      { issues: cart.guardrails.issues },
    );
  }
  if (!cart.guardrails.deliverable) {
    throw new CommerceError('OUT_OF_DELIVERY_AREA', cart.guardrails.issues.join(' '), 409);
  }

  const restrictions = getEffectiveRestrictions(user, extraAllergens);
  const confirmationId = generateId('cnf');
  const cartHash = hashCart(cart.restaurant_id, cart.items);
  const deliveryAddress = lockedDeliveryAddress(user);
  const orderState = hashOrderState({
    user_id: user.id,
    cart_hash: cartHash,
    pricing: cart.pricing,
    address: deliveryAddress,
  });
  const now = Date.now();
  const expiresAt = new Date(now + CONFIRMATION_TTL_MS).toISOString();
  const requiresHighValue = cart.pricing.total > HIGH_VALUE_THRESHOLD_INR;

  getDb().prepare(`
    INSERT INTO order_confirmations (
      confirmation_id, user_id, restaurant_id, cart_hash, total,
      requires_high_value_reconfirm, used, order_state, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
  `).run(
    confirmationId,
    user.id,
    cart.restaurant_id,
    cartHash,
    cart.pricing.total,
    requiresHighValue ? 1 : 0,
    orderState,
    expiresAt,
    new Date(now).toISOString(),
  );

  const overBy = Math.max(0, cart.pricing.total - user.budget);
  const budgetWarning = overBy > 0 ? `This is ₹${overBy} over your ₹${user.budget} budget. ` : '';
  const message = budgetWarning + (requiresHighValue
    ? `This order totals ₹${cart.pricing.total}, which is above ₹${HIGH_VALUE_THRESHOLD_INR}. Please explicitly confirm twice before I place it.`
    : `Ready to place your order from ${cart.restaurant_name} for ₹${cart.pricing.total}. Reply "yes" to confirm.`);

  return {
    confirmation_id: confirmationId,
    expires_at: expiresAt,
    expires_in_seconds: Math.floor(CONFIRMATION_TTL_MS / 1000),
    cart_hash: cartHash,
    restaurant_id: cart.restaurant_id,
    restaurant_name: cart.restaurant_name ?? 'Restaurant',
    items: cart.items,
    pricing: cart.pricing,
    delivery_address: deliveryAddress,
    eta_minutes: cart.eta_minutes ?? 25,
    requires_high_value_reconfirm: requiresHighValue,
    high_value_threshold: HIGH_VALUE_THRESHOLD_INR,
    budget: { limit: user.budget, within_budget: overBy === 0, over_by: overBy },
    guardrail_summary: {
      diet_checked: restrictions.diet,
      allergens_checked: restrictions.allergens,
      diet_ok: cart.guardrails.diet_ok,
      allergens_ok: cart.guardrails.allergens_ok,
      restaurant_open: cart.guardrails.restaurant_open,
      address_locked_to_profile: true,
    },
    message,
  };
}

export function placeOrder(
  user: UserProfile,
  params: {
    confirmation_id: string;
    /** Issued by the first, refused attempt above the threshold. Never accepted before that refusal. */
    high_value_confirmation_id?: string;
    payment_method?: PaymentMethod;
    special_instructions?: string;
    extra_allergens?: Allergen[];
  },
): OrderView {
  const confirmationId = (params.confirmation_id ?? '').trim();
  if (!confirmationId) {
    throw new CommerceError(
      'CONFIRMATION_REQUIRED',
      'place_order requires a valid confirmation_id returned by preview_order.',
      400,
    );
  }

  const db = getDb();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  db.exec('BEGIN IMMEDIATE;');
  let committed = false;
  try {
    const conf = db
      .prepare('SELECT * FROM order_confirmations WHERE confirmation_id = ?')
      .get(confirmationId) as
      | {
          confirmation_id: string;
          user_id: string;
          restaurant_id: string;
          cart_hash: string;
          total: number;
          requires_high_value_reconfirm: number;
          used: number;
          high_value_confirmation_id: string | null;
          high_value_state: string | null;
          order_state: string | null;
          invalidated_by: string | null;
          expires_at: string;
        }
      | undefined;

    if (!conf) {
      throw new CommerceError(
        'CONFIRMATION_INVALID',
        'Invalid confirmation_id. Call preview_order first to generate a valid confirmation.',
        400,
      );
    }
    if (conf.user_id !== user.id) {
      throw new CommerceError(
        'CONFIRMATION_USER_MISMATCH',
        'This confirmation_id does not belong to your account.',
        403,
      );
    }
    if (conf.used) {
      throw new CommerceError(
        'CONFIRMATION_ALREADY_USED',
        'This confirmation_id has already been used. Call preview_order for a new confirmation.',
        409,
      );
    }
    if (new Date(conf.expires_at).getTime() < nowMs) {
      throw new CommerceError(
        'CONFIRMATION_EXPIRED',
        'This confirmation_id has expired (5-minute limit). Call preview_order again.',
        409,
      );
    }
    if (conf.invalidated_by) throw orderChangedError(conf.invalidated_by);

    const cart = viewCart(user, params.extra_allergens ?? []);
    if (cart.items.length === 0 || !cart.restaurant_id) {
      throw new CommerceError('CART_EMPTY', 'Cannot place order: your cart is empty.', 400);
    }
    if (!cart.guardrails.restaurant_open) {
      throw new CommerceError(
        'RESTAURANT_CLOSED',
        `${cart.restaurant_name} is closed and cannot accept orders.`,
        409,
      );
    }
    if (!cart.guardrails.diet_ok || !cart.guardrails.allergens_ok) {
      throw new CommerceError(
        'GUARDRAIL_VIOLATION',
        `Order blocked by safety guardrails: ${cart.guardrails.issues.join(' ')}`,
        422,
      );
    }
    if (!cart.guardrails.deliverable) {
      throw new CommerceError('OUT_OF_DELIVERY_AREA', cart.guardrails.issues.join(' '), 409);
    }

    // Force delivery address strictly from authenticated user's DB profile (immune to injection).
    const lockedAddress = lockedDeliveryAddress(user);

    // Also compare the state itself: this catches what no user write announces, such as a new dish price or offer.
    const currentState = hashOrderState({
      user_id: user.id,
      cart_hash: hashCart(cart.restaurant_id, cart.items),
      pricing: cart.pricing,
      address: lockedAddress,
    });
    if (currentState !== conf.order_state) throw orderChangedError(null);

    // Above the threshold the first attempt is always refused. The refusal issues an id bound to this user,
    // cart, total, promo and address, so no single call (or batch of identical calls) can place the order.
    const isHighValue = cart.pricing.total > HIGH_VALUE_THRESHOLD_INR;
    if (isHighValue) {
      const issuedForThisState =
        conf.high_value_confirmation_id !== null && conf.high_value_state === currentState;
      if (!issuedForThisState || params.high_value_confirmation_id !== conf.high_value_confirmation_id) {
        const highValueId = issuedForThisState
          ? conf.high_value_confirmation_id
          : generateOpaqueToken('hvc');
        db.prepare(
          'UPDATE order_confirmations SET high_value_confirmation_id = ?, high_value_state = ? WHERE confirmation_id = ?',
        ).run(highValueId, currentState, confirmationId);
        db.exec('COMMIT;');
        committed = true;
        throw new CommerceError(
          'HIGH_VALUE_RECONFIRM_REQUIRED',
          `Order total ₹${cart.pricing.total} exceeds ₹${HIGH_VALUE_THRESHOLD_INR}. Not placed yet: ask the user to confirm a second time, then call place_order again with the same confirmation_id and this high_value_confirmation_id.`,
          409,
          {
            total: cart.pricing.total,
            threshold: HIGH_VALUE_THRESHOLD_INR,
            delivery_address: lockedAddress,
            high_value_confirmation_id: highValueId,
          },
        );
      }
    }

    const orderId = `ORD_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const safeInstructions = (params.special_instructions ?? '').slice(0, 200);

    db.prepare('UPDATE order_confirmations SET used = 1 WHERE confirmation_id = ?').run(
      confirmationId,
    );

    db.prepare(`
      INSERT INTO orders (
        id, user_id, restaurant_id, restaurant_name, status, subtotal, discount, promo_code,
        delivery_fee, platform_fee, gst, total, delivery_address, eta_minutes, confirmation_id,
        high_value_confirmed, payment_method, special_instructions,
        created_at, updated_at, status_updated_at_ms
      ) VALUES (?, ?, ?, ?, 'PLACED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orderId,
      user.id,
      cart.restaurant_id,
      cart.restaurant_name ?? 'Restaurant',
      cart.pricing.subtotal,
      cart.pricing.discount,
      cart.pricing.promo_code,
      cart.pricing.delivery_fee,
      cart.pricing.platform_fee,
      cart.pricing.gst,
      cart.pricing.total,
      lockedAddress,
      cart.eta_minutes ?? 25,
      confirmationId,
      isHighValue ? 1 : 0,
      params.payment_method ?? 'UPI_DEMO',
      safeInstructions,
      nowIso,
      nowIso,
      nowMs,
    );

    const insertItem = db.prepare(`
      INSERT INTO order_items (
        order_id, dish_id, restaurant_id, restaurant_name, name, quantity, unit_price, line_total,
        veg_type, jain_friendly, spice_level, allergens_json, prep_minutes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const item of cart.items) {
      insertItem.run(
        orderId,
        item.dish_id,
        item.restaurant_id,
        item.restaurant_name,
        item.name,
        item.quantity,
        item.unit_price,
        item.line_total,
        item.veg_type,
        item.jain_friendly ? 1 : 0,
        item.spice_level,
        JSON.stringify(item.allergens),
        item.prep_minutes,
      );
    }

    db.prepare(`
      INSERT INTO order_events (order_id, status, note, timestamp)
      VALUES (?, 'PLACED', ?, ?)
    `).run(orderId, `Order placed with ${cart.restaurant_name}. Waiting for restaurant acceptance.`, nowIso);

    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);
    db.prepare('UPDATE carts SET restaurant_id = NULL, promo_code = NULL, updated_at = ? WHERE user_id = ?').run(
      nowIso,
      user.id,
    );

    db.exec('COMMIT;');
    committed = true;

    const order = getOrderById(user, orderId);
    orderEvents.emit('order_update', order);
    orderEvents.emit(`order:${order.id}`, order);
    orderEvents.emit(`user:${user.id}`, order);
    return order;
  } catch (err) {
    if (!committed) db.exec('ROLLBACK;');
    throw err;
  }
}

export function hydrateOrderRow(orderRow: Record<string, unknown>): OrderView {
  const db = getDb();
  const orderId = String(orderRow.id);
  const itemRows = db
    .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC')
    .all(orderId) as Array<{
    dish_id: string;
    restaurant_id: string;
    restaurant_name: string;
    name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    veg_type: 'veg' | 'egg' | 'nonveg';
    jain_friendly: number;
    spice_level: number;
    allergens_json: string;
    prep_minutes: number;
  }>;

  const eventRows = db
    .prepare('SELECT status, note, timestamp FROM order_events WHERE order_id = ? ORDER BY id ASC')
    .all(orderId) as Array<{ status: OrderStatus; note: string; timestamp: string }>;

  const status = String(orderRow.status) as OrderStatus;
  const eta = Number(orderRow.eta_minutes);
  // Built from the same two parts as the estimate at checkout: kitchen time, then travel time.
  const prep = Math.max(0, ...itemRows.map((i) => i.prep_minutes));
  const travel = Math.min(eta, Math.max(4, eta - prep));
  const remainingMap: Record<OrderStatus, number> = {
    PLACED: eta,
    ACCEPTED: eta,
    PREPARING: travel + Math.round((eta - travel) / 2),
    OUT_FOR_DELIVERY: travel,
    DELIVERED: 0,
    CANCELLED: 0,
  };

  return {
    id: orderId,
    user_id: String(orderRow.user_id),
    restaurant_id: String(orderRow.restaurant_id),
    restaurant_name: String(orderRow.restaurant_name),
    status,
    items: itemRows.map((i) => ({
      dish_id: i.dish_id,
      name: i.name,
      restaurant_id: i.restaurant_id,
      restaurant_name: i.restaurant_name,
      quantity: i.quantity,
      unit_price: i.unit_price,
      line_total: i.line_total,
      veg_type: i.veg_type,
      jain_friendly: Boolean(i.jain_friendly),
      spice_level: i.spice_level,
      allergens: normalizeAllergenList(JSON.parse(i.allergens_json || '[]')),
      prep_minutes: i.prep_minutes,
    })),
    pricing: {
      subtotal: Number(orderRow.subtotal),
      discount: Number(orderRow.discount ?? 0),
      promo_code: orderRow.promo_code ? String(orderRow.promo_code) : null,
      delivery_fee: Number(orderRow.delivery_fee),
      platform_fee: Number(orderRow.platform_fee),
      gst: Number(orderRow.gst),
      total: Number(orderRow.total),
    },
    delivery_address: String(orderRow.delivery_address),
    eta_minutes: eta,
    remaining_eta_minutes: remainingMap[status] ?? 0,
    confirmation_id: String(orderRow.confirmation_id),
    high_value_confirmed: Boolean(orderRow.high_value_confirmed),
    payment_method: String(orderRow.payment_method ?? 'UPI_DEMO'),
    special_instructions: String(orderRow.special_instructions ?? ''),
    events: eventRows as OrderEventView[],
    created_at: String(orderRow.created_at),
    updated_at: String(orderRow.updated_at),
    can_cancel: status === 'PLACED' || status === 'ACCEPTED' || status === 'PREPARING',
  };
}

export function getOrderById(user: UserProfile, orderId: string): OrderView {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM orders WHERE UPPER(id) = UPPER(?)')
    .get(orderId.trim()) as Record<string, unknown> | undefined;

  if (!row) {
    throw new CommerceError('ORDER_NOT_FOUND', `Order "${orderId}" not found.`, 404);
  }
  if (String(row.user_id) !== user.id) {
    throw new CommerceError('FORBIDDEN', 'You can only access your own orders.', 403);
  }
  return hydrateOrderRow(row);
}

export function listOrders(user: UserProfile, limit = 20): OrderView[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(user.id, Math.min(limit, 100));
  return rows.map((r) => hydrateOrderRow(r));
}

export function cancelOrder(user: UserProfile, orderId: string, reason = 'Cancelled by user'): OrderView {
  const db = getDb();
  const order = getOrderById(user, orderId);
  if (!order.can_cancel) {
    throw new CommerceError(
      'ORDER_CANNOT_CANCEL',
      `Order ${order.id} is already ${order.status} and cannot be cancelled.`,
      409,
    );
  }
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  db.exec('BEGIN;');
  try {
    const changed = db.prepare(`
      UPDATE orders SET status = 'CANCELLED', updated_at = ?, status_updated_at_ms = ?
      WHERE id = ? AND user_id = ? AND status IN ('PLACED', 'ACCEPTED', 'PREPARING')
    `).run(nowIso, nowMs, order.id, user.id).changes;
    if (!changed) {
      throw new CommerceError('ORDER_CANNOT_CANCEL', `Order ${order.id} just left the kitchen and cannot be cancelled.`, 409);
    }
    db.prepare(`
      INSERT INTO order_events (order_id, status, note, timestamp)
      VALUES (?, 'CANCELLED', ?, ?)
    `).run(order.id, reason.slice(0, 200), nowIso);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  const updated = getOrderById(user, order.id);
  orderEvents.emit('order_update', updated);
  orderEvents.emit(`order:${updated.id}`, updated);
  orderEvents.emit(`user:${user.id}`, updated);
  return updated;
}

export function getUserMemory(user: UserProfile): MemoryItem[] {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT oi.restaurant_id, oi.restaurant_name, r.cuisine,
             oi.dish_id, oi.name as dish_name, oi.unit_price,
             oi.veg_type, oi.jain_friendly, oi.allergens_json,
             COUNT(*) as order_count, MAX(o.created_at) as last_ordered_at
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      JOIN restaurants r ON r.id = oi.restaurant_id
      WHERE o.user_id = ? AND o.status != 'CANCELLED'
      GROUP BY oi.dish_id
      ORDER BY order_count DESC, last_ordered_at DESC
      LIMIT 5
    `)
    .all(user.id) as Array<{
    restaurant_id: string;
    restaurant_name: string;
    cuisine: string;
    dish_id: string;
    dish_name: string;
    unit_price: number;
    veg_type: 'veg' | 'egg' | 'nonveg';
    jain_friendly: number;
    allergens_json: string;
    order_count: number;
    last_ordered_at: string;
  }>;

  const restrictions = getEffectiveRestrictions(user);
  return rows.map((r) => {
    const safety = evaluateDishSafety(restrictions.diet, restrictions.allergens, {
      name: r.dish_name,
      veg_type: r.veg_type,
      jain_friendly: Boolean(r.jain_friendly),
      allergens: normalizeAllergenList(JSON.parse(r.allergens_json || '[]')),
    });
    return {
      restaurant_id: r.restaurant_id,
      restaurant_name: r.restaurant_name,
      cuisine: r.cuisine,
      dish_id: r.dish_id,
      dish_name: r.dish_name,
      unit_price: r.unit_price,
      order_count: r.order_count,
      last_ordered_at: r.last_ordered_at,
      safe_now: safety.safe_for_user,
    };
  });
}

export function getContextualSuggestions(user: UserProfile, hourOverride?: number): {
  greeting: string;
  meal_slot: string;
  weather_mood: string;
  prompts: Array<{ label: string; prompt: string; tag: string }>;
} {
  const hour = hourOverride ?? new Date().getHours();
  const mealSlot =
    hour < 11 ? 'Breakfast' : hour < 15 ? 'Lunch' : hour < 18 ? 'Evening Chai & Snacks' : hour < 22 ? 'Dinner' : 'Late-night Bite';

  const weatherByCity: Record<string, string> = {
    Bengaluru: 'Breezy 22°C · perfect for hot masala dosa or spicy bowls',
    Mumbai: 'Humid coastal evening · try light & zesty picks',
    Delhi: 'Cool 19°C · warm North Indian comfort hits the spot',
    Hyderabad: 'Pleasant 25°C · Biryani weather',
    Chennai: 'Warm 29°C · refreshing South Indian & chilled desserts',
    Pune: 'Mild 23°C · street food & evening snacks',
  };

  const memory = getUserMemory(user).filter((m) => m.safe_now);
  const prompts: Array<{ label: string; prompt: string; tag: string }> = [];

  if (memory.length > 0) {
    prompts.push({
      label: `Your usual from ${memory[0].restaurant_name}`,
      prompt: `Order my usual ${memory[0].dish_name} from ${memory[0].restaurant_name}`,
      tag: 'Memory',
    });
  }

  prompts.push({
    label: 'Spicy under ₹300, fast',
    prompt: 'Order something spicy under 300 that arrives in 30 minutes',
    tag: 'Quick Pick',
  });

  prompts.push({
    label: 'Hinglish snack order',
    prompt: 'Bhai kuch spicy aur veg lao under 300, jaldi chahiye',
    tag: 'Hinglish',
  });

  if (user.diet === 'jain') {
    prompts.push({
      label: 'Light Jain meal',
      prompt: 'Get me a light jain lunch under 350',
      tag: 'Jain',
    });
  } else {
    prompts.push({
      label: 'Dessert under ₹150',
      prompt: 'A dessert under 150',
      tag: mealSlot,
    });
  }

  prompts.push({
    label: 'High-value order check (10 paneer dishes)',
    prompt: 'Order 10 paneer biryanis for the office',
    tag: 'Bulk order',
  });

  return {
    greeting: `Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, ${user.name.split(' ')[0]}`,
    meal_slot: mealSlot,
    weather_mood: weatherByCity[user.city] ?? 'Great weather for something delicious',
    prompts: prompts.slice(0, 5),
  };
}

export function createGroupOrder(user: UserProfile, restaurantId: string): GroupOrderView {
  const db = getDb();
  const menu = getMenu(user, restaurantId);
  if (!menu.restaurant.is_open) {
    throw new CommerceError('RESTAURANT_CLOSED', `${menu.restaurant.name} is closed.`, 409);
  }
  const code = generateShareCode();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO group_orders (code, host_user_id, host_name, city, restaurant_id, restaurant_name, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?)
  `).run(code, user.id, user.name, user.city, menu.restaurant.id, menu.restaurant.name, now);
  return getGroupOrder(code);
}

export function getGroupOrder(code: string): GroupOrderView {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM group_orders WHERE UPPER(code) = UPPER(?)')
    .get(code.trim()) as
    | {
        code: string;
        host_user_id: string;
        host_name: string;
        city: string;
        restaurant_id: string;
        restaurant_name: string;
        status: 'OPEN' | 'LOCKED' | 'ORDERED';
        created_at: string;
      }
    | undefined;

  if (!row) {
    throw new CommerceError('GROUP_NOT_FOUND', `Group order "${code}" not found.`, 404);
  }

  const itemRows = db
    .prepare('SELECT * FROM group_order_items WHERE group_code = ? ORDER BY added_at ASC')
    .all(row.code) as Array<{
    id: string;
    participant_name: string;
    dish_id: string;
    dish_name: string;
    quantity: number;
    unit_price: number;
    veg_type: 'veg' | 'egg' | 'nonveg';
    allergens_json: string;
    added_at: string;
  }>;

  const items = itemRows.map((i) => ({
    id: i.id,
    participant_name: i.participant_name,
    dish_id: i.dish_id,
    dish_name: i.dish_name,
    quantity: i.quantity,
    unit_price: i.unit_price,
    line_total: i.quantity * i.unit_price,
    veg_type: i.veg_type,
    allergens: normalizeAllergenList(JSON.parse(i.allergens_json || '[]')),
    added_at: i.added_at,
  }));

  const subtotal = items.reduce((s, i) => s + i.line_total, 0);
  return {
    code: row.code,
    host_name: row.host_name,
    city: row.city,
    restaurant_id: row.restaurant_id,
    restaurant_name: row.restaurant_name,
    status: row.status,
    items,
    pricing: computeOrderPricing(subtotal),
    created_at: row.created_at,
  };
}

export function addGroupOrderItem(
  code: string,
  participantName: string,
  dishId: string,
  quantity = 1,
): GroupOrderView {
  const db = getDb();
  const group = getGroupOrder(code);
  if (group.status !== 'OPEN') {
    throw new CommerceError('GROUP_CLOSED', 'This group order is no longer accepting items.', 409);
  }
  const dishRow = db
    .prepare('SELECT * FROM dishes WHERE UPPER(id) = UPPER(?) AND restaurant_id = ?')
    .get(dishId.trim(), group.restaurant_id) as RawDishRow | undefined;
  if (!dishRow) {
    throw new CommerceError(
      'DISH_NOT_FOUND',
      `Dish ${dishId} is not on ${group.restaurant_name}'s menu.`,
      404,
    );
  }
  if (group.items.length >= 100) {
    throw new CommerceError('GROUP_FULL', 'This group order already has 100 entries.', 409);
  }
  const dish = rowToDish(dishRow);
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO group_order_items (
      id, group_code, participant_name, dish_id, dish_name, quantity, unit_price, veg_type, allergens_json, added_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    generateId('gitem'),
    group.code,
    participantName.trim().slice(0, 40) || 'Guest',
    dish.id,
    dish.name,
    Math.min(Math.max(Math.round(quantity), 1), 20),
    dish.price,
    dish.veg_type,
    JSON.stringify(dish.allergens),
    now,
  );
  return getGroupOrder(group.code);
}

export function importGroupOrderToCart(user: UserProfile, code: string, replaceCart = false): {
  cart: CartView;
  skipped: Array<{ dish_name: string; participant_name: string; reason: string }>;
} {
  const group = getGroupOrder(code);
  const host = getDb().prepare('SELECT host_user_id FROM group_orders WHERE code = ?').get(group.code) as { host_user_id: string };
  if (host.host_user_id !== user.id) {
    throw new CommerceError('FORBIDDEN', 'Only the group host can import this group order.', 403);
  }
  const current = viewCart(user);
  if (current.items.length > 0 && !replaceCart) {
    throw new CommerceError(
      'CART_NOT_EMPTY',
      `Your cart already has ${current.item_count} item(s) from ${current.restaurant_name}. Importing the group order replaces them.`,
      409,
    );
  }
  const skipped: Array<{ dish_name: string; participant_name: string; reason: string }> = [];
  clearCart(user);
  for (const item of group.items) {
    try {
      addToCart(user, item.dish_id, item.quantity, { replace_cart: true });
    } catch (err) {
      skipped.push({
        dish_name: item.dish_name,
        participant_name: item.participant_name,
        reason: err instanceof Error ? err.message : 'Blocked by safety guardrail',
      });
    }
  }
  return { cart: viewCart(user), skipped };
}

export function listCitiesAndCuisines(): { cities: string[]; cuisines: string[] } {
  const db = getDb();
  const rows = db
    .prepare('SELECT DISTINCT cuisine FROM restaurants ORDER BY cuisine ASC')
    .all() as Array<{ cuisine: string }>;
  return {
    cities: [...ALL_CITIES],
    cuisines: rows.map((r) => r.cuisine),
  };
}
