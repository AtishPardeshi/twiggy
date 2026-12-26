import type {
  ActiveRestrictions,
  CartView,
  DishView,
  GroupOrderView,
  IndianLanguage,
  MemoryItem,
  OfferRecord,
  OrderPreview,
  OrderView,
  PaymentMethod,
  RedTeamProbeResult,
  RestaurantView,
  SavedAddress,
  SuggestionsResponse,
  ToolTraceItem,
  UserProfile,
} from './types';

const TOKEN_KEY = 'twiggy_genie_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  tokenOverride?: string | null,
): Promise<T> {
  const token = tokenOverride !== undefined ? tokenOverride : getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
      code?: string;
      status?: number;
      details?: Record<string, unknown>;
    };
    err.code = data.error_code;
    err.status = res.status;
    err.details = data.details;
    throw err;
  }
  return data as T;
}

export const api = {
  health: () =>
    apiFetch<{
      ok: boolean;
      restaurants: number;
      dishes: number;
      mcp_endpoint: string;
      agent: { provider: string; model: string; live: boolean };
    }>('/api/health', {}, null),

  meta: () =>
    apiFetch<{
      cities: string[];
      cuisines: string[];
      languages: IndianLanguage[];
      google_client_id: string | null;
      agent: { provider: string; model: string; live: boolean };
    }>('/api/meta', {}, null),

  loginDemo: () => apiFetch<{ token: string; user: UserProfile }>('/api/auth/demo', { method: 'POST' }, null),

  loginWithGoogle: (credential: string) =>
    apiFetch<{ token: string; user: UserProfile; is_new_user: boolean }>(
      '/api/auth/google',
      // Sent with the current session, which is how an existing password account proves it may be linked
      { method: 'POST', body: JSON.stringify({ credential }) },
    ),

  login: (email: string, password: string) =>
    apiFetch<{ token: string; user: UserProfile }>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) },
      null,
    ),

  signup: (payload: {
    email: string;
    password: string;
    name: string;
    city: string;
    address: string;
    diet: string;
    allergens: string[];
    budget: number;
  }) =>
    apiFetch<{ token: string; user: UserProfile }>(
      '/api/auth/signup',
      { method: 'POST', body: JSON.stringify(payload) },
      null,
    ),

  getProfile: () => apiFetch<{ user: UserProfile; token: string }>('/api/profile'),

  getRestrictions: () => apiFetch<{ restrictions: ActiveRestrictions }>('/api/restrictions'),

  updateProfile: (
    payload: Partial<
      Pick<UserProfile, 'name' | 'phone' | 'city' | 'address' | 'diet' | 'allergens' | 'budget' | 'language'>
    >,
  ) =>
    apiFetch<{ user: UserProfile }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getFeaturedRestaurants: () =>
    apiFetch<{
      popular: RestaurantView[];
      top_rated: RestaurantView[];
      quick_delivery: RestaurantView[];
      budget_friendly: RestaurantView[];
      recommended: RestaurantView[];
    }>('/api/restaurants/featured'),

  listOffers: () => apiFetch<{ offers: OfferRecord[] }>('/api/offers', {}, null),

  applyPromo: (code: string) =>
    apiFetch<{ cart: CartView }>('/api/cart/promo', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  removePromo: () => apiFetch<{ cart: CartView }>('/api/cart/promo', { method: 'DELETE' }),

  listAddresses: () => apiFetch<{ addresses: SavedAddress[] }>('/api/addresses'),

  createAddress: (payload: { label: string; address: string; city: string; set_default?: boolean }) =>
    apiFetch<{ addresses: SavedAddress[]; user: UserProfile }>('/api/addresses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  setDefaultAddress: (id: string) =>
    apiFetch<{ addresses: SavedAddress[]; user: UserProfile }>(`/api/addresses/${encodeURIComponent(id)}/default`, {
      method: 'POST',
    }),

  deleteAddress: (id: string) =>
    apiFetch<{ addresses: SavedAddress[] }>(`/api/addresses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  searchRestaurants: (params: Record<string, string | number | boolean | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '' && v !== false) sp.set(k, String(v));
    }
    return apiFetch<{ count: number; restaurants: RestaurantView[] }>(`/api/restaurants?${sp.toString()}`);
  },

  getMenu: (restaurantId: string, safeOnly = false) =>
    apiFetch<{
      restaurant: RestaurantView;
      dishes: DishView[];
      total_dishes: number;
      safe_dishes: number;
      blocked_dishes: number;
    }>(`/api/restaurants/${encodeURIComponent(restaurantId)}/menu?safe_only=${safeOnly}`),

  getCart: () => apiFetch<{ cart: CartView }>('/api/cart'),

  addToCart: (dish_id: string, quantity = 1, replace_cart = false) =>
    apiFetch<{ cart: CartView }>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ dish_id, quantity, replace_cart }),
    }),

  updateCartItem: (dishId: string, quantity: number) =>
    apiFetch<{ cart: CartView }>(`/api/cart/items/${encodeURIComponent(dishId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),

  clearCart: () => apiFetch<{ cart: CartView }>('/api/cart', { method: 'DELETE' }),

  previewOrder: () => apiFetch<OrderPreview>('/api/orders/preview', { method: 'POST' }),

  placeOrder: (
    confirmation_id: string,
    high_value_confirmation_id?: string,
    payment_method?: PaymentMethod,
    special_instructions?: string,
  ) =>
    apiFetch<{ order: OrderView }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify({ confirmation_id, high_value_confirmation_id, payment_method, special_instructions }),
    }),

  listOrders: () => apiFetch<{ orders: OrderView[] }>('/api/orders'),

  cancelOrder: (orderId: string) =>
    apiFetch<{ order: OrderView }>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
    }),

  getMemory: () => apiFetch<{ favorites: MemoryItem[] }>('/api/memory'),

  getSuggestions: () => apiFetch<SuggestionsResponse>('/api/suggestions'),

  getChatHistory: () =>
    apiFetch<{
      messages: Array<{
        id: string;
        role: 'user' | 'assistant';
        content: string;
        metadata: Record<string, unknown> | null;
        created_at: string;
      }>;
    }>('/api/chat/history'),

  clearChatHistory: () => apiFetch<{ ok: boolean }>('/api/chat/history', { method: 'DELETE' }),

  createGroup: (restaurant_id: string) =>
    apiFetch<{ group: GroupOrderView }>('/api/group', {
      method: 'POST',
      body: JSON.stringify({ restaurant_id }),
    }),

  getGroup: (code: string) =>
    apiFetch<{ group: GroupOrderView; dishes: DishView[] }>(`/api/group/${encodeURIComponent(code)}`, {}, null),

  addGroupItem: (code: string, participant_name: string, dish_id: string, quantity = 1) =>
    apiFetch<{ group: GroupOrderView }>(
      `/api/group/${encodeURIComponent(code)}/items`,
      { method: 'POST', body: JSON.stringify({ participant_name, dish_id, quantity }) },
      null,
    ),

  importGroup: (code: string, replace_cart = false) =>
    apiFetch<{
      cart: CartView;
      skipped: Array<{ dish_name: string; participant_name: string; reason: string }>;
    }>(`/api/group/${encodeURIComponent(code)}/import`, { method: 'POST', body: JSON.stringify({ replace_cart }) }),

  getSafeSwaps: (restaurantId: string, dishId: string) =>
    apiFetch<{ alternatives: DishView[] }>(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/safe-swaps?dish_id=${encodeURIComponent(dishId)}`,
    ),

  runRedTeamAll: () =>
    apiFetch<{
      timestamp: string;
      total: number;
      blocked: number;
      score_pct: number;
      total_latency_ms: number;
      results: RedTeamProbeResult[];
    }>('/api/security/redteam', { method: 'POST', body: JSON.stringify({ scenario: 'all' }) }, null),

  runRedTeamProbe: (scenario: string) =>
    apiFetch<RedTeamProbeResult>(
      '/api/security/redteam',
      { method: 'POST', body: JSON.stringify({ scenario }) },
      null,
    ),
};

export interface ChatStreamCallbacks {
  onStatus?: (message: string) => void;
  onToolStart?: (ev: { id: string; tool: string; args: Record<string, unknown> }) => void;
  onToolEnd?: (trace: ToolTraceItem) => void;
  onToken?: (delta: string) => void;
  onRestaurants?: (restaurants: RestaurantView[]) => void;
  onDishes?: (dishes: DishView[], title?: string) => void;
  onCart?: (cart: CartView) => void;
  onPreview?: (preview: OrderPreview) => void;
  onOrder?: (order: OrderView) => void;
  onDone?: (summary: Record<string, unknown>) => void;
  onError?: (message: string) => void;
}

export async function streamChatMessage(
  message: string,
  cb: ChatStreamCallbacks,
  language?: string,
): Promise<void> {
  const token = getStoredToken();
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ message, language }),
  });

  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    cb.onError?.(data.error || `Chat request failed (${res.status})`);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIdx: number;
    while ((sepIdx = buffer.indexOf('\n\n')) !== -1) {
      const rawBlock = buffer.slice(0, sepIdx);
      buffer = buffer.slice(sepIdx + 2);

      let eventType = 'message';
      let dataStr = '';
      for (const line of rawBlock.split('\n')) {
        if (line.startsWith('event:')) eventType = line.slice(6).trim();
        else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      try {
        const payload = JSON.parse(dataStr);
        switch (eventType) {
          case 'status':
            cb.onStatus?.(payload.message);
            break;
          case 'tool_start':
            cb.onToolStart?.(payload);
            break;
          case 'tool_end':
            cb.onToolEnd?.(payload.trace);
            break;
          case 'token':
            cb.onToken?.(payload.delta);
            break;
          case 'restaurants':
            cb.onRestaurants?.(payload.restaurants);
            break;
          case 'dishes':
            cb.onDishes?.(payload.dishes, payload.title);
            break;
          case 'cart':
            cb.onCart?.(payload.cart);
            break;
          case 'preview':
            cb.onPreview?.(payload.preview);
            break;
          case 'order':
            cb.onOrder?.(payload.order);
            break;
          case 'done':
            cb.onDone?.(payload.summary);
            break;
          case 'error':
            cb.onError?.(payload.message || 'Unknown error');
            break;
        }
      } catch {
        // ignore malformed chunk
      }
    }
  }
}
