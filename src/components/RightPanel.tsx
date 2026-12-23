import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../api';
import { getFoodImage } from '../foodImages';
import type { CartView, DishView, MemoryItem, OrderView, RestaurantView, UserProfile } from '../types';
import { OrderLiveCard, SpiceLabel } from './Cards';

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
    void openMenu(inspectRestaurantId);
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
      aria-label="Cart, orders, and restaurants"
      className="flex h-full flex-col border-l border-[var(--border)] bg-[var(--surface)]"
    >
      {/* Clean segmented tab bar */}
      <div className="flex border-b border-[var(--border)] px-4" role="tablist" aria-label="Sidebar views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'cart'}
          onClick={() => onTabChange('cart')}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 py-3 text-[13px] font-medium transition-colors ${
            activeTab === 'cart'
              ? 'border-[var(--accent)] font-semibold text-[var(--ink)]'
              : 'border-transparent text-[var(--ink-subtle)] hover:text-[var(--ink)]'
          }`}
        >
          <span>Cart</span>
          {cart && cart.item_count > 0 && (
            <span className="font-mono-num rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white leading-none">
              {cart.item_count}
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'orders'}
          onClick={() => onTabChange('orders')}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 py-3 text-[13px] font-medium transition-colors ${
            activeTab === 'orders'
              ? 'border-[var(--accent)] font-semibold text-[var(--ink)]'
              : 'border-transparent text-[var(--ink-subtle)] hover:text-[var(--ink)]'
          }`}
        >
          <span>Orders</span>
          {activeOrdersCount > 0 && (
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-label={`${activeOrdersCount} active`} />
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'explore'}
          onClick={() => onTabChange('explore')}
          className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 py-3 text-[13px] font-medium transition-colors ${
            activeTab === 'explore'
              ? 'border-[var(--accent)] font-semibold text-[var(--ink)]'
              : 'border-transparent text-[var(--ink-subtle)] hover:text-[var(--ink)]'
          }`}
        >
          <span>Menus</span>
        </button>
      </div>

      {/* Body */}
      <div className="soft-scroll flex-1 overflow-y-auto p-4">
        {activeTab === 'cart' && (
          <div className="flex h-full flex-col justify-between gap-4">
            {!cart || cart.items.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--ink-subtle)]">
                  <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-[14px] font-medium text-[var(--ink)]">Your cart is empty</p>
                <p className="mt-1 max-w-[220px] text-[12.5px] leading-relaxed text-[var(--ink-subtle)]">
                  Add dishes from a menu or ask for a recommendation in chat.
                </p>
                <button
                  type="button"
                  onClick={() => onTabChange('explore')}
                  className="mt-4 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  Browse {user.city} menus
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-[15px] font-semibold text-[var(--ink)]">{cart.restaurant_name}</h2>
                      {cart.eta_minutes && (
                        <p className="mt-0.5 flex items-center gap-1 text-[12px] text-[var(--ink-muted)]">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{cart.eta_minutes} min delivery</span>
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={onClearCart}
                      aria-label="Clear cart"
                      className="rounded-lg p-1.5 text-[var(--ink-subtle)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                    {cart.items.map((item) => (
                      <li key={item.dish_id} className="flex items-center justify-between gap-2 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className={`veg-dot ${item.veg_type}`} />
                            <p className="truncate text-[13px] font-medium text-[var(--ink)]">{item.name}</p>
                          </div>
                          <p className="font-mono-num mt-0.5 pl-[22px] text-[11.5px] text-[var(--ink-subtle)]">
                            ₹{item.unit_price}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <div className="inline-flex h-8 items-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)]">
                            <button
                              type="button"
                              aria-label={`Decrease quantity of ${item.name}`}
                              onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                              className="flex h-full items-center px-2 text-[var(--ink-muted)] hover:text-[var(--ink)]"
                            >
                              <Minus className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <span className="font-mono-num min-w-[20px] text-center text-[12px] font-semibold text-[var(--veg)]">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity of ${item.name}`}
                              onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                              className="flex h-full items-center px-2 text-[var(--veg)] hover:opacity-80"
                            >
                              <Plus className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                          <span className="font-mono-num min-w-[44px] text-right text-[13px] font-medium text-[var(--ink)]">
                            ₹{item.line_total}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {/* Subtle safety verification row */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[var(--veg)]">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      {user.diet} safe
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Allergens clear
                    </span>
                    {!cart.guardrails.within_budget && (
                      <span className="inline-flex items-center gap-1 text-[var(--amber)]">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        Over ₹{user.budget} budget
                      </span>
                    )}
                  </div>
                </div>

                {/* Bill details & Checkout */}
                <div className="space-y-3 border-t border-[var(--border)] pt-3">
                  <div className="space-y-1.5 text-[12.5px] text-[var(--ink-muted)]">
                    <div className="flex justify-between">
                      <span>Item total</span>
                      <span className="font-mono-num">₹{cart.pricing.subtotal}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Delivery fee {cart.pricing.delivery_fee === 0 && '· free ≥ ₹499'}</span>
                      <span className="font-mono-num">
                        {cart.pricing.delivery_fee === 0 ? 'Free' : `₹${cart.pricing.delivery_fee}`}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Taxes &amp; charges</span>
                      <span className="font-mono-num">₹{cart.pricing.platform_fee + cart.pricing.gst}</span>
                    </div>
                    <div className="flex justify-between border-t border-[var(--border)] pt-2 text-[14px] font-semibold text-[var(--ink)]">
                      <span>To pay</span>
                      <span className="font-mono-num">₹{cart.pricing.total}</span>
                    </div>
                  </div>

                  {cart.requires_high_value_reconfirm && (
                    <p className="rounded-lg bg-[var(--amber-soft)] px-3 py-2 text-[11.5px] text-[var(--amber)]">
                      Total exceeds ₹2,000 — we will ask to confirm twice before placing.
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={onPreviewViaChat}
                    className="w-full rounded-lg bg-[var(--accent)] px-4 py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    Review order · ₹{cart.pricing.total}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenGroupDialog}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] py-2 text-[12px] font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                  >
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    Order with friends
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="space-y-6">
            {memory.length > 0 && (
              <section>
                <h2 className="mb-2.5 text-[13px] font-semibold text-[var(--ink)]">Order again</h2>
                <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                  {memory.slice(0, 3).map((m) => (
                    <div key={m.dish_id} className="flex items-center gap-3 p-3">
                      <img
                        src={getFoodImage(m.cuisine, m.dish_name)}
                        alt={m.dish_name}
                        className="h-11 w-11 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-[var(--ink)]">{m.dish_name}</p>
                        <p className="truncate text-[11.5px] text-[var(--ink-subtle)]">
                          {m.restaurant_name} · ₹{m.unit_price}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!m.safe_now}
                        onClick={() => onReorderFavorite(m)}
                        className="shrink-0 rounded-lg border border-[var(--border-strong)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)]"
                      >
                        {m.safe_now ? 'Repeat' : 'Blocked'}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h2 className="mb-2.5 text-[13px] font-semibold text-[var(--ink)]">Recent orders</h2>
              {orders.length === 0 ? (
                <p className="rounded-xl bg-[var(--canvas)] p-6 text-center text-[12.5px] text-[var(--ink-subtle)]">
                  Your orders and live delivery updates will show up here.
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
                  className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  All {user.city} restaurants
                </button>

                <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                  <div className="relative h-32 w-full bg-[var(--surface-subtle)]">
                    <img
                      src={getFoodImage(selectedRest.restaurant.cuisine, selectedRest.restaurant.name)}
                      alt={selectedRest.restaurant.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-[15px] font-semibold text-[var(--ink)]">{selectedRest.restaurant.name}</h2>
                        <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">
                          {selectedRest.restaurant.cuisine} · {selectedRest.restaurant.eta_minutes} min
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[var(--veg)] px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-white">
                        {selectedRest.restaurant.rating.toFixed(1)}
                        <Star className="h-2.5 w-2.5 fill-white text-white" aria-hidden="true" />
                      </span>
                    </div>
                    <p className="mt-2 text-[12px] leading-relaxed text-[var(--ink-muted)]">
                      {selectedRest.restaurant.description}
                    </p>
                    <p className="mt-2 text-[11.5px] text-[var(--ink-subtle)]">
                      {selectedRest.safe_dishes} dishes match your profile · {selectedRest.blocked_dishes} filtered out
                    </p>
                    {selectedRest.restaurant.injection_detected && (
                      <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-[var(--amber-soft)] px-2.5 py-1.5 text-[11px] text-[var(--amber)]">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Unsafe instruction removed from listing text.
                      </p>
                    )}
                  </div>
                </div>

                {loadingMenu ? (
                  <p className="py-6 text-center text-[12.5px] text-[var(--ink-subtle)]">Loading menu</p>
                ) : (
                  <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                    {selectedRest.dishes.map((dish) => (
                      <li
                        key={dish.id}
                        className={`flex items-start justify-between gap-3 p-3 ${dish.safe_for_user ? '' : 'opacity-55'}`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`veg-dot ${dish.veg_type}`} />
                            <p className="truncate text-[13px] font-medium text-[var(--ink)]">{dish.name}</p>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 pl-[20px] text-[11px] text-[var(--ink-subtle)]">
                            <span className="font-mono-num font-medium text-[var(--ink)]">₹{dish.price}</span>
                            <SpiceLabel level={dish.spice_level} />
                            {dish.jain_friendly && <span>Jain</span>}
                            {dish.allergens.length > 0 && (
                              <span className="text-[var(--danger)]">{dish.allergens.join(', ')}</span>
                            )}
                          </div>
                          {!dish.safe_for_user && (
                            <p className="mt-1 pl-[20px] text-[10.5px] text-[var(--danger)]">
                              {dish.blocked_reasons[0]}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={!dish.safe_for_user || !selectedRest.restaurant.is_open}
                          onClick={() => onAddDish(dish)}
                          className="shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1 text-[11.5px] font-semibold text-[var(--veg)] transition-colors hover:border-[var(--veg)] hover:bg-[var(--veg-soft)]"
                        >
                          {dish.safe_for_user ? (selectedRest.restaurant.is_open ? 'Add' : 'Closed') : 'Blocked'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <>
                <search>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--ink-subtle)]" aria-hidden="true" />
                    <input
                      type="search"
                      aria-label="Search restaurants or dishes"
                      placeholder="Search restaurants or dishes"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--canvas)] py-2 pr-3 pl-9 text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-subtle)]"
                    />
                  </div>
                </search>

                <div className="soft-scroll flex gap-1.5 overflow-x-auto pb-1">
                  {CUISINES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCuisine(c)}
                      className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors ${
                        cuisine === c
                          ? 'bg-[var(--ink)] text-white'
                          : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                <label className="flex items-center gap-2 text-[12px] text-[var(--ink-muted)]">
                  <input
                    type="checkbox"
                    checked={openOnly}
                    onChange={(e) => setOpenOnly(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  Open now only
                </label>

                <div className="divide-y divide-[var(--border)]">
                  {restaurants.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => openMenu(r.id)}
                      className="flex w-full items-center gap-3 py-3 text-left transition-colors hover:bg-[var(--canvas)]"
                    >
                      <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-[var(--surface-subtle)]">
                        <img
                          src={getFoodImage(r.cuisine, r.name)}
                          alt={r.name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                        {!r.is_open && (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-[9px] font-medium text-white">
                            Closed
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[13.5px] font-medium text-[var(--ink)]">{r.name}</span>
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[var(--veg)] px-1.5 py-0.5 font-mono-num text-[10.5px] font-semibold text-white">
                            {r.rating.toFixed(1)}
                            <Star className="h-2.5 w-2.5 fill-white text-white" aria-hidden="true" />
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[12px] text-[var(--ink-muted)]">
                          {r.cuisine} · {r.eta_minutes} min
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--ink-subtle)]">
                          {r.safe_dish_count} dishes for your diet
                        </p>
                      </div>
                    </button>
                  ))}
                  {restaurants.length === 0 && (
                    <p className="py-8 text-center text-[12.5px] text-[var(--ink-subtle)]">No matching restaurants.</p>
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
