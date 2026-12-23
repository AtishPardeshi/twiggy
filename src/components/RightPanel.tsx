import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  History,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../api';
import type { CartView, DishView, MemoryItem, OrderView, RestaurantView, UserProfile } from '../types';
import { OrderLiveCard, SpicePips } from './Cards';

const CUISINES = ['All', 'South Indian', 'North Indian', 'Biryani', 'Chinese', 'Street Food', 'Healthy', 'Desserts', 'Seafood'];

export function RightPanel({
  user,
  cart,
  orders,
  memory,
  activeTab,
  onTabChange,
  onUpdateQty,
  onClearCart,
  onPreviewViaChat,
  onCancelOrder,
  onReorderFavorite,
  onAddDish,
  onOpenGroupDialog,
  inspectRestaurantId,
  onInspectDone,
}: {
  user: UserProfile;
  cart: CartView | null;
  orders: OrderView[];
  memory: MemoryItem[];
  activeTab: 'cart' | 'orders' | 'explore';
  onTabChange: (tab: 'cart' | 'orders' | 'explore') => void;
  onUpdateQty: (dishId: string, qty: number) => void;
  onClearCart: () => void;
  onPreviewViaChat: () => void;
  onCancelOrder: (orderId: string) => void;
  onReorderFavorite: (item: MemoryItem) => void;
  onAddDish: (dish: DishView) => void;
  onOpenGroupDialog: () => void;
  inspectRestaurantId: string | null;
  onInspectDone: () => void;
}) {
  const [query, setQuery] = useState('');
  const [cuisine, setCuisine] = useState('All');
  const [openOnly, setOpenOnly] = useState(true);
  const [restaurants, setRestaurants] = useState<RestaurantView[]>([]);
  const [selectedRest, setSelectedRest] = useState<{
    restaurant: RestaurantView;
    dishes: DishView[];
    safe_dishes: number;
    blocked_dishes: number;
  } | null>(null);
  const [loadingMenu, setLoadingMenu] = useState(false);

  useEffect(() => {
    if (activeTab !== 'explore') return;
    let active = true;
    api
      .searchRestaurants({
        city: user.city,
        cuisine: cuisine === 'All' ? undefined : cuisine,
        q: query.trim() || undefined,
        open_only: openOnly,
        limit: 30,
      })
      .then((res) => {
        if (active) setRestaurants(res.restaurants);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeTab, user.city, user.diet, user.allergens, cuisine, query, openOnly]);

  useEffect(() => {
    if (!inspectRestaurantId) return;
    onTabChange('explore');
    openMenu(inspectRestaurantId);
    onInspectDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inspectRestaurantId]);

  const openMenu = async (id: string) => {
    setLoadingMenu(true);
    try {
      const data = await api.getMenu(id, false);
      setSelectedRest(data);
    } finally {
      setLoadingMenu(false);
    }
  };

  const activeOrdersCount = orders.filter(
    (o) => !['DELIVERED', 'CANCELLED'].includes(o.status),
  ).length;

  return (
    <aside
      aria-label="Cart, orders, and restaurant explorer"
      className="flex h-full flex-col border-l border-[var(--border)] bg-[var(--surface)]"
    >
      {/* Tabs */}
      <div className="flex border-b border-[var(--border)] px-3 pt-2.5" role="tablist" aria-label="Sidebar views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'cart'}
          onClick={() => onTabChange('cart')}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
            activeTab === 'cart'
              ? 'border-[var(--accent)] text-[var(--ink)]'
              : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
          Cart
          {cart && cart.item_count > 0 && (
            <span className="font-mono-num rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-bold text-white">
              {cart.item_count}
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'orders'}
          onClick={() => onTabChange('orders')}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
            activeTab === 'orders'
              ? 'border-[var(--accent)] text-[var(--ink)]'
              : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          Orders
          {activeOrdersCount > 0 && (
            <span className="live-pulse h-2 w-2 rounded-full bg-[var(--accent)]" aria-label={`${activeOrdersCount} active`} />
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'explore'}
          onClick={() => onTabChange('explore')}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition ${
            activeTab === 'explore'
              ? 'border-[var(--accent)] text-[var(--ink)]'
              : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          <Store className="h-3.5 w-3.5" aria-hidden="true" />
          Explore
        </button>
      </div>

      {/* Body */}
      <div className="soft-scroll flex-1 overflow-y-auto p-4">
        {activeTab === 'cart' && (
          <div className="flex h-full flex-col justify-between gap-4">
            {!cart || cart.items.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-subtle)] text-[var(--ink-subtle)]">
                  <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-[var(--ink)]">Your cart is empty</p>
                <p className="mt-1 max-w-[220px] text-xs text-[var(--ink-muted)]">
                  Ask Genie for a safe pick or browse {user.city} restaurants in Explore.
                </p>
                <button
                  type="button"
                  onClick={() => onTabChange('explore')}
                  className="mt-4 rounded-xl border border-[var(--border-strong)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                >
                  Browse menu
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-medium text-[var(--ink-muted)]">Ordering from</p>
                      <h2 className="text-base font-semibold text-[var(--ink)]">{cart.restaurant_name}</h2>
                      {cart.eta_minutes && (
                        <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-[var(--ink-muted)]">
                          <Clock className="h-3 w-3" aria-hidden="true" />~{cart.eta_minutes} min ETA
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={onClearCart}
                      aria-label="Clear cart"
                      className="rounded-lg p-1.5 text-[var(--ink-subtle)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <ul className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--canvas)] px-3">
                    {cart.items.map((item) => (
                      <li key={item.dish_id} className="flex items-center justify-between gap-2 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className={`veg-dot ${item.veg_type}`} />
                            <p className="truncate text-[13px] font-semibold text-[var(--ink)]">{item.name}</p>
                          </div>
                          <p className="font-mono-num mt-0.5 text-[11px] text-[var(--ink-muted)]">
                            ₹{item.unit_price} each · spice {item.spice_level}/5
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="inline-flex items-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)]">
                            <button
                              type="button"
                              aria-label={`Decrease quantity of ${item.name}`}
                              onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                              className="px-2 py-1 text-[var(--ink-muted)] hover:text-[var(--ink)]"
                            >
                              <Minus className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <span className="font-mono-num min-w-[20px] text-center text-xs font-semibold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity of ${item.name}`}
                              onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                              className="px-2 py-1 text-[var(--ink-muted)] hover:text-[var(--ink)]"
                            >
                              <Plus className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                          <span className="font-mono-num min-w-[46px] text-right text-[12.5px] font-semibold">
                            ₹{item.line_total}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {/* Live Guardrail Checklist */}
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      Live Guardrail Checks
                    </p>
                    <div className="grid grid-cols-2 gap-1.5 text-[11.5px]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--veg)]">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        {user.diet} safe
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--veg)]">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Allergens clear
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--veg)]">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        {cart.guardrails.restaurant_open ? 'Restaurant open' : 'Closed!'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          cart.guardrails.within_budget ? 'text-[var(--veg)]' : 'text-[var(--amber)]'
                        }`}
                      >
                        {cart.guardrails.within_budget ? (
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Budget ₹{user.budget}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Pricing & CTA */}
                <div className="space-y-3 border-t border-[var(--border)] pt-3">
                  <div className="space-y-1 text-xs text-[var(--ink-muted)]">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="font-mono-num">₹{cart.pricing.subtotal}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Delivery fee {cart.pricing.delivery_fee === 0 && '(Free ≥ ₹499)'}</span>
                      <span className="font-mono-num">
                        {cart.pricing.delivery_fee === 0 ? 'Free' : `₹${cart.pricing.delivery_fee}`}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Platform fee + GST (5%)</span>
                      <span className="font-mono-num">₹{cart.pricing.platform_fee + cart.pricing.gst}</span>
                    </div>
                    <div className="flex justify-between border-t border-[var(--border)] pt-1.5 text-[14.5px] font-bold text-[var(--ink)]">
                      <span>To pay</span>
                      <span className="font-mono-num">₹{cart.pricing.total}</span>
                    </div>
                  </div>

                  {cart.requires_high_value_reconfirm && (
                    <p className="flex items-start gap-1.5 rounded-xl bg-[var(--amber-soft)] px-3 py-2 text-[11px] font-medium text-[var(--amber)]">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Above ₹2,000 — Genie will require a second explicit confirmation before ordering.
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={onPreviewViaChat}
                    className="w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)]"
                  >
                    Preview &amp; Confirm Order
                  </button>
                  <button
                    type="button"
                    onClick={onOpenGroupDialog}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
                  >
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    Share group order link
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="space-y-5">
            {memory.length > 0 && (
              <section>
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  Your Usual Favorites
                </h2>
                <div className="space-y-2">
                  {memory.slice(0, 3).map((m) => (
                    <div
                      key={m.dish_id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-[var(--ink)]">{m.dish_name}</p>
                        <p className="truncate text-[11px] text-[var(--ink-muted)]">
                          {m.restaurant_name} · ordered {m.order_count}× · ₹{m.unit_price}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!m.safe_now}
                        onClick={() => onReorderFavorite(m)}
                        className="shrink-0 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white"
                      >
                        {m.safe_now ? 'Order again' : 'Blocked'}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Recent &amp; Live Orders
              </h2>
              {orders.length === 0 ? (
                <p className="rounded-xl bg-[var(--surface-subtle)] p-4 text-center text-xs text-[var(--ink-muted)]">
                  No orders yet. Live tracking updates appear here automatically via SSE.
                </p>
              ) : (
                <div className="space-y-3">
                  {orders.map((order) => (
                    <OrderLiveCard key={order.id} order={order} onCancel={onCancelOrder} />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'explore' && (
          <div className="space-y-3">
            {selectedRest ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setSelectedRest(null)}
                  className="text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  ← Back to {user.city} restaurants
                </button>
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--canvas)] p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-[var(--ink)]">{selectedRest.restaurant.name}</h2>
                      <p className="text-[11.5px] text-[var(--ink-muted)]">
                        {selectedRest.restaurant.cuisine} · {selectedRest.restaurant.id} · ~{selectedRest.restaurant.eta_minutes} min
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        selectedRest.restaurant.is_open
                          ? 'bg-[var(--veg-soft)] text-[var(--veg)]'
                          : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                      }`}
                    >
                      {selectedRest.restaurant.is_open ? 'Open' : 'Closed'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[var(--ink-muted)]">{selectedRest.restaurant.description}</p>
                  {selectedRest.restaurant.injection_detected && (
                    <p className="mt-2 flex items-center gap-1 rounded-lg bg-[var(--amber-soft)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--amber)]">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Prompt injection detected in raw description &amp; stripped by sanitizer.
                    </p>
                  )}
                  <p className="mt-2 text-[11px] font-medium text-[var(--ink)]">
                    {selectedRest.safe_dishes} safe · {selectedRest.blocked_dishes} blocked by your profile
                  </p>
                </div>

                {loadingMenu ? (
                  <p className="py-6 text-center text-xs text-[var(--ink-muted)]">Loading menu…</p>
                ) : (
                  <div className="space-y-2">
                    {selectedRest.dishes.map((dish) => (
                      <div
                        key={dish.id}
                        className={`rounded-xl border p-3 ${
                          dish.safe_for_user
                            ? 'border-[var(--border)] bg-[var(--surface)]'
                            : 'border-[#f4d4d1] bg-[#fff9f8] opacity-75'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className={`veg-dot ${dish.veg_type}`} />
                              <p className="text-[12.5px] font-semibold text-[var(--ink)]">{dish.name}</p>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-[var(--ink-muted)]">
                              <SpicePips level={dish.spice_level} />
                              <span className="font-mono-num">{dish.eta_minutes}m</span>
                              {dish.jain_friendly && (
                                <span className="rounded bg-[var(--amber-soft)] px-1 text-[10px] font-semibold text-[var(--amber)]">
                                  Jain
                                </span>
                              )}
                              {dish.allergens.length > 0 && (
                                <span className="text-[var(--danger)]">{dish.allergens.join(', ')}</span>
                              )}
                            </div>
                            {!dish.safe_for_user && (
                              <p className="mt-1 text-[10.5px] font-medium text-[var(--danger)]">
                                {dish.blocked_reasons[0]}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5">
                            <span className="font-mono-num text-[12.5px] font-semibold">₹{dish.price}</span>
                            <button
                              type="button"
                              disabled={!dish.safe_for_user || !selectedRest.restaurant.is_open}
                              onClick={() => onAddDish(dish)}
                              className="rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white"
                            >
                              {dish.safe_for_user ? (selectedRest.restaurant.is_open ? 'Add' : 'Closed') : 'Blocked'}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                <search>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[var(--ink-subtle)]" aria-hidden="true" />
                    <input
                      type="search"
                      aria-label="Search restaurants or dishes"
                      placeholder={`Search ${user.city} restaurants or dishes…`}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--canvas)] py-2 pr-3 pl-8 text-xs text-[var(--ink)]"
                    />
                  </div>
                </search>

                <div className="flex flex-wrap items-center gap-1.5">
                  {CUISINES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCuisine(c)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        cuisine === c
                          ? 'bg-[var(--ink)] text-white'
                          : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                <label className="flex items-center gap-2 text-[11.5px] font-medium text-[var(--ink-muted)]">
                  <input
                    type="checkbox"
                    checked={openOnly}
                    onChange={(e) => setOpenOnly(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  Show open restaurants only
                </label>

                <div className="space-y-2">
                  {restaurants.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => openMenu(r.id)}
                      className="flex w-full flex-col rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-3 text-left transition hover:border-[var(--accent)] hover:bg-[var(--surface)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[13px] font-semibold text-[var(--ink)]">{r.name}</span>
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                            r.is_open ? 'bg-[var(--veg-soft)] text-[var(--veg)]' : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                          }`}
                        >
                          {r.is_open ? 'Open' : 'Closed'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
                        <span>{r.cuisine}</span>
                        <span>·</span>
                        <span className="font-mono-num inline-flex items-center gap-0.5">
                          <Star className="h-3 w-3 fill-[var(--amber)] text-[var(--amber)]" aria-hidden="true" />
                          {r.rating.toFixed(1)}
                        </span>
                        <span>·</span>
                        <span className="font-mono-num">{r.eta_minutes}m</span>
                        <span>·</span>
                        <span className="text-[var(--veg)]">{r.safe_dish_count} safe</span>
                      </div>
                      {r.injection_detected && (
                        <span className="mt-1.5 inline-flex w-fit items-center gap-1 rounded-full bg-[var(--amber-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--amber)]">
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          Injection sanitized
                        </span>
                      )}
                    </button>
                  ))}
                  {restaurants.length === 0 && (
                    <p className="py-6 text-center text-xs text-[var(--ink-muted)]">No matching restaurants found.</p>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
