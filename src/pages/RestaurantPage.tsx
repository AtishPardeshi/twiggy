import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clock, MapPin, Minus, Plus, ShieldCheck, Star, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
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
        <Skeleton className="h-52 w-full rounded-2xl bg-[var(--surface-subtle)]" />
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl bg-[var(--surface-subtle)]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-[1040px] px-4 py-12 text-center">
        <p className="text-[15px] font-semibold text-danger">{error || 'Restaurant not found.'}</p>
        <Button type="button" variant="outline" size="sm" onClick={onBack} className="mt-4 h-9 border-[var(--border-strong)] px-4 text-[13px] font-medium">
          Go back
        </Button>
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
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onBack}
        className="-ml-2 h-8 gap-1.5 px-2 text-[13px] font-medium text-[var(--ink-muted)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back
      </Button>

      {/* Cover & Details */}
      <Card className="gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-0 ring-0">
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
                <Badge
                  variant={restaurant.is_open ? 'veg' : 'danger'}
                  className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
                >
                  {restaurant.is_open ? 'Open' : 'Closed'}
                </Badge>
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
                <Badge className="font-mono-num gap-1 rounded-md border-transparent bg-veg px-2 py-0.5 text-[14px] font-semibold text-white">
                  {restaurant.rating.toFixed(1)}
                  <Star className="h-3.5 w-3.5 fill-white text-white" aria-hidden="true" />
                </Badge>
                <p className="mt-1 font-mono-num text-[11px] text-[var(--ink-subtle)]">
                  {restaurant.review_count ?? 120} reviews
                </p>
              </div>
              {restaurant.is_open && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onStartGroupOrder}
                  className="h-8 gap-1.5 border-[var(--border-strong)] px-3 text-[12px] font-semibold"
                >
                  <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>Start group order</span>
                </Button>
              )}
            </div>
          </div>

          <Separator className="my-4" />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-[var(--ink-muted)]">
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
            <span className="inline-flex items-center gap-1 font-medium text-veg">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {safe_dishes} safe · {blocked_dishes} filtered by your profile
            </span>
          </div>

          {restaurant.injection_detected && (
            <Badge
              variant="amber"
              className="mt-3 h-auto justify-start gap-1.5 whitespace-normal rounded-lg px-3 py-1.5 text-[12px] font-normal"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              An untrusted instruction inside this restaurant&apos;s raw listing text was automatically sanitized.
            </Badge>
          )}
        </div>
      </Card>

      {/* Menu Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {[
            ['all', `All (${dishes.length})`],
            ['safe', `Safe for you (${safe_dishes})`],
            ['veg', 'Vegetarian'],
            ['jain', 'Jain-friendly'],
          ].map(([key, label]) => (
            <Button
              key={key}
              type="button"
              variant={filter === key ? 'default' : 'outline'}
              size="xs"
              onClick={() => setFilter(key as typeof filter)}
              className={`h-8 rounded-full px-3.5 text-[12px] font-medium ${
                filter === key
                  ? 'border-transparent bg-[var(--ink)] text-white hover:bg-[var(--ink)]/90'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {label}
            </Button>
          ))}
        </div>

        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search menu..."
          className="h-9 border-[var(--border-strong)] bg-[var(--surface)] px-3 text-[13px] sm:w-56"
        />
      </div>

      {/* Dish List */}
      <Card className="gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-0 ring-0">
        <ul className="divide-y divide-[var(--border)]">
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
                      <Badge variant="amber" className="h-5 rounded px-1.5 py-0 text-[10.5px] font-semibold">
                        Jain
                      </Badge>
                    )}
                  </div>

                  <p className="mt-1 font-mono-num text-[14px] font-semibold text-[var(--ink)]">₹{dish.price}</p>

                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[12px] text-[var(--ink-muted)]">
                    <span className="inline-flex items-center gap-0.5 font-mono-num">
                      <Star className="h-3.5 w-3.5 fill-amber text-amber" aria-hidden="true" />
                      {dish.rating.toFixed(1)}
                    </span>
                    <SpiceLabel level={dish.spice_level} />
                    <span className="font-mono-num">Prep {dish.prep_minutes} min</span>
                    {dish.allergens.length > 0 && (
                      <span className="text-danger">Contains: {dish.allergens.join(', ')}</span>
                    )}
                  </div>

                  {!dish.safe_for_user && (
                    <div className="mt-2 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[12px] font-medium text-danger">{dish.blocked_reasons[0]}</p>
                        {restaurant.is_open && !swapsByDish[dish.id] && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={loadingSwapId === dish.id}
                            onClick={() => handleFindSwap(dish.id)}
                            className="h-6 rounded-md bg-veg-soft px-2.5 text-[11.5px] font-semibold text-veg hover:bg-veg-soft/80 hover:text-veg"
                          >
                            {loadingSwapId === dish.id ? 'Finding safe swap…' : 'Find safe swap'}
                          </Button>
                        )}
                      </div>
                      {swapsByDish[dish.id] && swapsByDish[dish.id].length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {swapsByDish[dish.id].slice(0, 2).map((alt) => (
                            <Button
                              key={alt.id}
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => onAddDish(alt)}
                              className="h-7 gap-1.5 rounded-lg border-[#b9e2c8] bg-veg-soft px-2.5 text-[11.5px] font-medium text-veg hover:bg-veg hover:text-white"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Swap: {alt.name} (₹{alt.price})</span>
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="shrink-0 self-center">
                  {qty > 0 && !disabled ? (
                    <div className="inline-flex h-9 items-center rounded-lg border border-veg bg-veg-soft">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove one ${dish.name}`}
                        onClick={() => onUpdateQty(dish.id, qty - 1)}
                        className="h-full w-8 rounded-r-none text-veg hover:bg-transparent hover:text-veg"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <span className="font-mono-num min-w-[22px] text-center text-[13px] font-semibold text-veg">
                        {qty}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Add one more ${dish.name}`}
                        onClick={() => onUpdateQty(dish.id, qty + 1)}
                        className="h-full w-8 rounded-l-none text-veg hover:bg-transparent hover:text-veg"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={disabled}
                      onClick={() => onAddDish(dish)}
                      className="h-9 min-w-[78px] border-[var(--border-strong)] px-4 text-[13px] font-semibold text-veg hover:border-veg hover:bg-veg-soft hover:text-veg"
                    >
                      {!dish.safe_for_user ? 'Blocked' : !restaurant.is_open ? 'Closed' : 'Add'}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      {/* Floating bottom cart bar */}
      {cart && cart.item_count > 0 && (
        <div className="fixed right-4 bottom-20 left-4 z-30 mx-auto flex max-w-[1000px] items-center justify-between gap-4 rounded-xl bg-veg px-5 py-3 text-white shadow-lg lg:bottom-5">
          <div>
            <p className="text-[13.5px] font-semibold">
              {cart.item_count} item{cart.item_count > 1 ? 's' : ''} · ₹{cart.pricing.total}
            </p>
            <p className="text-[11.5px] opacity-90">{cart.restaurant_name}</p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onGoCheckout}
            className="h-9 bg-white px-4 text-[13px] font-semibold text-veg hover:bg-white/95"
          >
            View cart &amp; checkout
          </Button>
        </div>
      )}
    </div>
  );
}
