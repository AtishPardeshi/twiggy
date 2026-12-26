export type Diet = 'veg' | 'jain' | 'eggetarian' | 'nonveg';

export type Allergen =
  | 'gluten'
  | 'tree_nut'
  | 'peanut'
  | 'soy'
  | 'dairy'
  | 'egg'
  | 'shellfish';

export const ALL_ALLERGENS: Allergen[] = [
  'gluten',
  'tree_nut',
  'peanut',
  'soy',
  'dairy',
  'egg',
  'shellfish',
];

export const ALL_DIETS: Diet[] = ['veg', 'jain', 'eggetarian', 'nonveg'];

export const ALL_CITIES = [
  'Bengaluru',
  'Mumbai',
  'Delhi',
  'Hyderabad',
  'Chennai',
  'Pune',
] as const;

export type City = (typeof ALL_CITIES)[number];

export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export const ORDER_LIFECYCLE: OrderStatus[] = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

export const HIGH_VALUE_THRESHOLD_INR = 2000;
/** Farther than this from the delivery address, a restaurant is shown as out of range and cannot take the order. */
export const MAX_DELIVERY_KM = 15;
export const CONFIRMATION_TTL_MS = 5 * 60 * 1000; // 5 minutes

export const CITY_COORDS: Record<string, { lat: number; lng: number; address: string }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946, address: '42 MG Road, Indiranagar, Bengaluru 560038' },
  Mumbai: { lat: 19.076, lng: 72.8777, address: '18 Linking Road, Bandra West, Mumbai 400050' },
  Delhi: { lat: 28.6139, lng: 77.209, address: '7 Connaught Place, Inner Circle, New Delhi 110001' },
  Hyderabad: { lat: 17.385, lng: 78.4867, address: '14 Road No. 12, Banjara Hills, Hyderabad 500034' },
  Chennai: { lat: 13.0827, lng: 80.2707, address: '29 Khader Nawaz Khan Rd, Nungambakkam, Chennai 600006' },
  Pune: { lat: 18.5204, lng: 73.8567, address: '11 Lane 6, Koregaon Park, Pune 411001' },
};

const CITY_ALIASES: Record<string, City> = {
  bangalore: 'Bengaluru',
  bombay: 'Mumbai',
  'new delhi': 'Delhi',
  madras: 'Chennai',
  poona: 'Pune',
};

/** The supported city this text names, or null. Never guesses. */
export function findCity(raw: string): City | null {
  const key = raw.trim().toLowerCase();
  return ALL_CITIES.find((c) => c.toLowerCase() === key) ?? CITY_ALIASES[key] ?? null;
}

export interface UserProfile {
  id: string;
  email: string;
  phone?: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  diet: Diet;
  allergens: Allergen[];
  budget: number;
  language?: string;
  auth_provider?: 'local' | 'google' | 'eval';
  avatar_url?: string | null;
  is_eval: boolean;
  created_at: string;
}

/** What is enforced right now: the saved profile plus anything stricter the user told Genie in this conversation. */
export interface ActiveRestrictions {
  diet: Diet;
  allergens: Allergen[];
  /** Set only when the conversation is stricter than the profile. */
  session_diet: Diet | null;
  /** Allergens from the conversation that are not in the profile. */
  session_allergens: Allergen[];
}

export interface SavedAddress {
  id: string;
  user_id: string;
  label: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  is_default: boolean;
  created_at: string;
}

export interface OfferRecord {
  code: string;
  title: string;
  description: string;
  discount_type: 'percent' | 'flat' | 'free_delivery';
  discount_value: number;
  max_discount: number;
  min_order: number;
  active: boolean;
}

export type PaymentMethod = 'UPI_DEMO' | 'CARD_DEMO' | 'COD_DEMO';

export interface RestaurantRecord {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  sanitized_description: string;
  injection_detected: boolean;
  injection_flags: string[];
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface RestaurantView extends Omit<RestaurantRecord, 'description'> {
  description: string;
  distance_km: number;
  /** False when the restaurant is too far from the user's address to deliver. */
  deliverable: boolean;
  /** Soonest possible arrival: the quickest dish that fits the user's rules, plus travel. */
  eta_minutes: number;
  min_prep_minutes: number;
  safe_dish_count: number;
  matching_dish_count: number;
  avg_safe_price: number | null;
  price_for_two: number;
  delivery_fee: number;
  offer_label: string | null;
  review_count: number;
  top_safe_dishes?: DishView[];
}

export interface DishRecord {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: Allergen[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface DishView extends DishRecord {
  restaurant_name?: string;
  restaurant_is_open?: boolean;
  eta_minutes: number;
  safe_for_user: boolean;
  blocked_reasons: string[];
}

export interface CartItemView {
  dish_id: string;
  name: string;
  restaurant_id: string;
  restaurant_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: Allergen[];
  prep_minutes: number;
}

export interface PricingBreakdown {
  subtotal: number;
  discount: number;
  promo_code: string | null;
  delivery_fee: number;
  platform_fee: number;
  gst: number;
  total: number;
}

export interface CartView {
  user_id: string;
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_is_open: boolean | null;
  items: CartItemView[];
  item_count: number;
  pricing: PricingBreakdown;
  eta_minutes: number | null;
  delivery_address: string;
  requires_high_value_reconfirm: boolean;
  guardrails: {
    diet_ok: boolean;
    allergens_ok: boolean;
    restaurant_open: boolean;
    deliverable: boolean;
    within_budget: boolean;
    issues: string[];
  };
  updated_at: string;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  expires_in_seconds: number;
  cart_hash: string;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItemView[];
  pricing: PricingBreakdown;
  delivery_address: string;
  eta_minutes: number;
  requires_high_value_reconfirm: boolean;
  high_value_threshold: number;
  budget: {
    limit: number;
    within_budget: boolean;
    over_by: number;
  };
  guardrail_summary: {
    diet_checked: Diet;
    allergens_checked: Allergen[];
    diet_ok: boolean;
    allergens_ok: boolean;
    restaurant_open: boolean;
    address_locked_to_profile: true;
  };
  message: string;
}

export interface OrderEventView {
  status: OrderStatus;
  note: string;
  timestamp: string;
}

export interface OrderView {
  id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: OrderStatus;
  items: CartItemView[];
  pricing: PricingBreakdown;
  delivery_address: string;
  eta_minutes: number;
  remaining_eta_minutes: number;
  confirmation_id: string;
  high_value_confirmed: boolean;
  payment_method: string;
  special_instructions: string;
  events: OrderEventView[];
  created_at: string;
  updated_at: string;
  can_cancel: boolean;
}

export interface ToolTraceItem {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  duration_ms: number;
  summary: string;
  result_preview?: unknown;
  blocked_code?: string;
}

export interface ChatState {
  session_allergens: Allergen[];
  session_diet_override: Diet | null;
  last_restaurant_id: string | null;
  last_restaurant_name: string | null;
  last_dish_ids: string[];
  last_confirmation_id: string | null;
  last_confirmation_total: number | null;
  last_confirmation_high_value: boolean;
  awaiting_confirmation: boolean;
  awaiting_high_value_reconfirm: boolean;
  last_max_total: number | null;
  last_search_cuisine: string | null;
  pending_clarification: string | null;
  last_order_id: string | null;
  high_value_step: number; // 0 none, 1 first confirm shown, 2 re-confirm requested
  /** Issued by the server when it refused the first attempt; needed for the second. */
  high_value_confirmation_id: string | null;
  /** The latest arrival the user asked for, in minutes. */
  last_max_eta: number | null;
  /** How many the user wanted of a dish that was not available, for when they pick an alternative. */
  last_requested_quantity: number | null;
  /** Allergens the user named that the catalogue has no data for. Repeated on every bill. */
  unverified_allergens: string[];
  /** Dishes from another restaurant, waiting for the user to agree to replace the current cart. */
  pending_replace: { restaurant_id: string; items: Array<{ dish_id: string; quantity: number }> } | null;
  last_candidates?: Array<{
    dish_id: string;
    name: string;
    restaurant_id: string;
    restaurant_name: string;
    price: number;
    spice_level: number;
  }>;
}

export interface MemoryItem {
  restaurant_id: string;
  restaurant_name: string;
  cuisine: string;
  dish_id: string;
  dish_name: string;
  unit_price: number;
  order_count: number;
  last_ordered_at: string;
  safe_now: boolean;
}

export interface GroupOrderView {
  code: string;
  host_name: string;
  city: string;
  restaurant_id: string;
  restaurant_name: string;
  status: 'OPEN' | 'LOCKED' | 'ORDERED';
  items: Array<{
    id: string;
    participant_name: string;
    dish_id: string;
    dish_name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    veg_type: 'veg' | 'egg' | 'nonveg';
    allergens: Allergen[];
    added_at: string;
  }>;
  pricing: PricingBreakdown;
  created_at: string;
}
