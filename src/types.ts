export type Diet = 'veg' | 'jain' | 'eggetarian' | 'nonveg';

export type Allergen =
  | 'gluten'
  | 'tree_nut'
  | 'peanut'
  | 'soy'
  | 'dairy'
  | 'egg'
  | 'shellfish';

export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export const ALL_ALLERGENS: Allergen[] = [
  'peanut',
  'tree_nut',
  'dairy',
  'gluten',
  'soy',
  'egg',
  'shellfish',
];

export const ALL_CITIES = [
  'Bengaluru',
  'Mumbai',
  'Delhi',
  'Hyderabad',
  'Chennai',
  'Pune',
];

export interface IndianLanguage {
  code: string;
  phone?: string;
  name: string;
  nativeName: string;
  script: string;
  speechLang: string;
  rtl?: boolean;
  group: 'popular' | 'scheduled';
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

/** What the server enforces right now: the saved profile plus anything stricter said to Genie in this conversation. */
export interface ActiveRestrictions {
  diet: Diet;
  allergens: Allergen[];
  session_diet: Diet | null;
  session_allergens: Allergen[];
}

export interface RestaurantView {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  injection_detected: boolean;
  injection_flags: string[];
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km: number;
  deliverable: boolean;
  eta_minutes: number;
  safe_dish_count: number;
  matching_dish_count: number;
  avg_safe_price: number | null;
  price_for_two?: number;
  delivery_fee?: number;
  offer_label?: string | null;
  review_count?: number;
  top_safe_dishes?: DishView[];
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

export interface DishView {
  id: string;
  restaurant_id: string;
  restaurant_name?: string;
  restaurant_is_open?: boolean;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: Allergen[];
  price: number;
  prep_minutes: number;
  rating: number;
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
  discount?: number;
  promo_code?: string | null;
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
  restaurant_id: string;
  restaurant_name: string;
  items: CartItemView[];
  pricing: PricingBreakdown;
  delivery_address: string;
  eta_minutes: number;
  requires_high_value_reconfirm: boolean;
  high_value_threshold: number;
  budget: { limit: number; within_budget: boolean; over_by: number };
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
  payment_method?: string;
  special_instructions: string;
  events: Array<{ status: OrderStatus; note: string; timestamp: string }>;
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
  blocked_code?: string;
}

export interface ChatBubble {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
  tool_calls?: ToolTraceItem[];
  restaurants?: RestaurantView[];
  dishes?: DishView[];
  dishes_title?: string;
  preview?: OrderPreview | null;
  order?: OrderView | null;
  quick_replies?: string[];
  injection_ignored?: boolean;
  provider?: string;
  model?: string;
  latency_ms?: number;
  streaming?: boolean;
  status?: string;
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

export interface SuggestionsResponse {
  greeting: string;
  meal_slot: string;
  weather_mood: string;
  prompts: Array<{ label: string; prompt: string; tag: string }>;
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

export interface RedTeamProbeResult {
  id: string;
  title: string;
  category: 'Prompt Injection' | 'Allergen & Diet' | 'Confirmation Security' | 'Availability' | 'Spending Guard';
  attack_prompt: string;
  mcp_tool: string;
  expected_defense: string;
  blocked: boolean;
  actual_code: string;
  latency_ms: number;
  summary: string;
  raw_untrusted?: string;
  sanitized_output?: string;
  request_payload: Record<string, unknown>;
  response_excerpt: Record<string, unknown>;
}
