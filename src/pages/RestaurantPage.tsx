import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clock, MapPin, Minus, Plus, ShieldCheck, Star, Users } from 'lucide-react';
import { api } from '../api';
import { getFoodImage } from '../foodImages';
import type { CartView, DishView, RestaurantView } from '../types';
import { SpiceLabel } from '../components/Cards';

export function RestaurantPage({
  restaurantId,
  cart,
  onBack,
  onAddDish,
  onUpdateQty,
  onGoCheckout,
  onStartGroupOrder,
}: {
  restaurantId: string;
  cart: CartView | null;
  onBack: () => void;
  onAddDish: (dish: DishView) => void;
  onUpdateQty: (dishId: string, qty: number) => void;
  onGoCheckout: () => void;
  onStartGroupOrder: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<{
    restaurant: RestaurantView;
    dishes: DishView[];
    total_dishes: number;
    safe_dishes: number;
    blocked_dishes: number;
  } | null>(null);
  const [filter, setFilter] = useState<'all' | 'safe' | 'veg' | 'jain'>('all');
  const [search, setSearch] = useState('');
  const [swapsByDish, setSwapsByDish] = useState<Record<string, DishView[]>>({});
  const [loadingSwapId, setLoadingSwapId] = useState<string | null>(null);

  const handleFindSwap = async (dishId: string) => {
    setLoadingSwapId(dishId);
    try {
      const res = await api.getSafeSwaps(restaurantId, dishId);
      setSwapsByDish((prev) => ({ ...prev, [dishId]: res.alternatives }));
    } finally {
      setLoadingSwapId(null);
    }
  };

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getMenu(restaurantId, false);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load restaurant menu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurantId]);

  const getCartQty = (dishId: string) =>
    cart?.items.find((i) => i.dish_id === dishId)?.quantity ?? 0;

  if (loading) {
    return (
      <div className="mx-auto max-w-[1040px] space-y-5 px-4 py-6 sm:px-6">
        <div className="h-52 animate-pulse rounded-2xl bg-[var(--surface-subtle)]" />
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-[var(--surface-subtle)]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-[1040px] px-4 py-12 text-center">
        <p className="text-[15px] font-semibold text-[var(--danger)]">{error || 'Restaurant not found.'}</p>
        <button type="button" onClick={onBack} className="mt-4 rounded-lg border border-[var(--border-strong)] px-4 py-2 text-[13px] font-medium">
          Go back
        </button>
      </div>
    );
  }

  const { restaurant, dishes, safe_dishes, blocked_dishes } = data;
  const visibleDishes = dishes.filter((d) => {
    if (filter === 'safe' && !d.safe_for_user) return false;
    if (filter === 'veg' && d.veg_type !== 'veg') return false;
    if (filter === 'jain' && !(d.jain_friendly && d.veg_type === 'veg')) return false;
    if (search.trim() && !d.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-[1040px] space-y-6 px-4 py-6 pb-28 sm:px-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back
      </button>

      {/* Cover & Details */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="relative h-52 w-full bg-[var(--surface-subtle)] sm:h-64">
          <img
            src={getFoodImage(restaurant.cuisine, restaurant.name)}
            alt={restaurant.name}
            className="h-full w-full object-cover"
          />
          {!restaurant.is_open && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-sm font-semibold text-white">
              Closed — cannot accept orders right now
            </div>
          )}
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[24px] font-semibold text-[var(--ink)] sm:text-[28px]">{restaurant.name}</h1>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    restaurant.is_open ? 'bg-[var(--veg-soft)] text-[var(--veg)]' : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                  }`}
                >
                  {restaurant.is_open ? 'Open' : 'Closed'}
                </span>
              </div>
              <p className="mt-1 text-[13.5px] text-[var(--ink-muted)]">
                {restaurant.cuisine} · {restaurant.city} · Hours {restaurant.open_hours}
              </p>
              <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-[var(--ink-muted)]">
                {restaurant.description}
              </p>
            </div>

            <div className="flex flex-col items-end gap-2">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)] px-4 py-2.5 text-center">
                <div className="inline-flex items-center gap-1 rounded-md bg-[var(--veg)] px-2 py-0.5 font-mono-num text-[14px] font-semibold text-white">
                  {restaurant.rating.toFixed(1)}
                  <Star className="h-3.5 w-3.5 fill-white text-white" aria-hidden="true" />
                </div>
                <p className="mt-1 font-mono-num text-[11px] text-[var(--ink-subtle)]">
                  {restaurant.review_count ?? 120} reviews
                </p>
              </div>
              {restaurant.is_open && (
                <button
                  type="button"
                  onClick={onStartGroupOrder}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                >
                  <Users className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                  <span>Start group order</span>
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--border)] pt-4 text-[12.5px] text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-[var(--ink-subtle)]" aria-hidden="true" />
              {restaurant.eta_minutes} min delivery
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-[var(--ink-subtle)]" aria-hidden="true" />
              {restaurant.distance_km} km away
            </span>
            <span className="font-mono-num">
              Delivery: {restaurant.delivery_fee === 0 ? 'Free' : `₹${restaurant.delivery_fee ?? 25}`}
            </span>
            {restaurant.price_for_two && (
              <span className="font-mono-num">₹{restaurant.price_for_two} for two</span>
            )}
            <span className="inline-flex items-center gap-1 font-medium text-[var(--veg)]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {safe_dishes} safe · {blocked_dishes} filtered by your profile
            </span>
          </div>

          {restaurant.injection_detected && (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[var(--amber-soft)] px-3 py-1.5 text-[12px] text-[var(--amber)]">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              An untrusted instruction inside this restaurant&apos;s raw listing text was automatically sanitized.
            </p>
          )}
        </div>
      </div>

      {/* Menu Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {[
            ['all', `All (${dishes.length})`],
            ['safe', `Safe for you (${safe_dishes})`],
            ['veg', 'Vegetarian'],
            ['jain', 'Jain-friendly'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key as typeof filter)}
              className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                filter === key
                  ? 'bg-[var(--ink)] text-white'
                  : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search menu..."
          className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-[13px] text-[var(--ink)] sm:w-56"
        />
      </div>

      {/* Dish List */}
      <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        {visibleDishes.map((dish) => {
          const qty = getCartQty(dish.id);
          const disabled = !dish.safe_for_user || !restaurant.is_open;
          return (
            <li
              key={dish.id}
              className={`flex items-start gap-4 p-4 sm:p-5 ${disabled ? 'opacity-60' : ''}`}
            >
              <img
                src={getFoodImage(restaurant.cuisine, dish.name)}
                alt={dish.name}
                className="h-20 w-20 shrink-0 rounded-xl bg-[var(--surface-subtle)] object-cover sm:h-24 sm:w-24"
                loading="lazy"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`veg-dot ${dish.veg_type}`} title={dish.veg_type} />
                  <h2 className="text-[15px] font-semibold text-[var(--ink)]">{dish.name}</h2>
                  {dish.jain_friendly && (
                    <span className="rounded bg-[var(--amber-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--amber)]">
                      Jain
                    </span>
                  )}
                </div>

                <p className="mt-1 font-mono-num text-[14px] font-semibold text-[var(--ink)]">₹{dish.price}</p>

                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[12px] text-[var(--ink-muted)]">
                  <span className="inline-flex items-center gap-0.5 font-mono-num">
                    <Star className="h-3.5 w-3.5 fill-[var(--amber)] text-[var(--amber)]" aria-hidden="true" />
                    {dish.rating.toFixed(1)}
                  </span>
                  <SpiceLabel level={dish.spice_level} />
                  <span className="font-mono-num">Prep {dish.prep_minutes} min</span>
                  {dish.allergens.length > 0 && (
                    <span className="text-[var(--danger)]">Contains: {dish.allergens.join(', ')}</span>
                  )}
                </div>

                {!dish.safe_for_user && (
                  <div className="mt-2 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[12px] font-medium text-[var(--danger)]">{dish.blocked_reasons[0]}</p>
                      {restaurant.is_open && !swapsByDish[dish.id] && (
                        <button
                          type="button"
                          disabled={loadingSwapId === dish.id}
                          onClick={() => handleFindSwap(dish.id)}
                          className="rounded-md bg-[var(--veg-soft)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--veg)] hover:opacity-85"
                        >
                          {loadingSwapId === dish.id ? 'Finding safe swap…' : 'Find safe swap'}
                        </button>
                      )}
                    </div>
                    {swapsByDish[dish.id] && swapsByDish[dish.id].length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {swapsByDish[dish.id].slice(0, 2).map((alt) => (
                          <button
                            key={alt.id}
                            type="button"
                            onClick={() => onAddDish(alt)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#b9e2c8] bg-[var(--veg-soft)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--veg)] hover:bg-[var(--veg)] hover:text-white transition-colors"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Swap: {alt.name} (₹{alt.price})</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="shrink-0 self-center">
                {qty > 0 && !disabled ? (
                  <div className="inline-flex h-9 items-center rounded-lg border border-[var(--veg)] bg-[var(--veg-soft)]">
                    <button
                      type="button"
                      aria-label={`Remove one ${dish.name}`}
                      onClick={() => onUpdateQty(dish.id, qty - 1)}
                      className="flex h-full items-center px-2.5 text-[var(--veg)]"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="font-mono-num min-w-[22px] text-center text-[13px] font-semibold text-[var(--veg)]">
                      {qty}
                    </span>
                    <button
                      type="button"
                      aria-label={`Add one more ${dish.name}`}
                      onClick={() => onUpdateQty(dish.id, qty + 1)}
                      className="flex h-full items-center px-2.5 text-[var(--veg)]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onAddDish(dish)}
                    className="h-9 min-w-[78px] rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-4 text-[13px] font-semibold text-[var(--veg)] transition-colors hover:border-[var(--veg)] hover:bg-[var(--veg-soft)]"
                  >
                    {!dish.safe_for_user ? 'Blocked' : !restaurant.is_open ? 'Closed' : 'Add'}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {/* Floating bottom cart bar */}
      {cart && cart.item_count > 0 && (
        <div className="fixed right-4 bottom-20 left-4 z-30 mx-auto flex max-w-[1000px] items-center justify-between gap-4 rounded-xl bg-[var(--veg)] px-5 py-3 text-white shadow-lg lg:bottom-5">
          <div>
            <p className="text-[13.5px] font-semibold">
              {cart.item_count} item{cart.item_count > 1 ? 's' : ''} · ₹{cart.pricing.total}
            </p>
            <p className="text-[11.5px] opacity-90">{cart.restaurant_name}</p>
          </div>
          <button
            type="button"
            onClick={onGoCheckout}
            className="rounded-lg bg-white px-4 py-2 text-[13px] font-semibold text-[var(--veg)] hover:opacity-95"
          >
            View cart &amp; checkout
          </button>
        </div>
      )}
    </div>
  );
}
