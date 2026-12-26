import React, { useEffect, useState } from 'react';
import { ArrowLeft, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '../api';
import { getCuisinePhoto } from '../foodImages';
import type { ActiveRestrictions, CartView, DishView, RestaurantView } from '../types';
import { SpiceLabel } from '../components/Cards';
import {
  allergenName,
  BillItems,
  BillLines,
  blockedCause,
  ErrorNote,
  Rating,
  rulesKey,
  sessionRules,
  Stepper,
  VegMark,
} from '../components/Primitives';

export function RestaurantPage({
  restaurantId,
  rules,
  cart,
  onBack,
  onAddDish,
  onUpdateQty,
  onGoCheckout,
  onStartGroupOrder,
}: {
  restaurantId: string;
  rules: ActiveRestrictions;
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
  const [filter, setFilter] = useState<'all' | 'veg' | 'jain'>('all');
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
  }, [restaurantId, rulesKey(rules)]);

  const getCartQty = (dishId: string) =>
    cart?.items.find((i) => i.dish_id === dishId)?.quantity ?? 0;

  if (loading) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 pt-10 sm:px-6" aria-hidden="true">
        <Skeleton className="h-14 w-80 max-w-full bg-surface-subtle" />
        <div className="mt-12 max-w-[800px] space-y-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-12 w-full bg-surface-subtle" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-12 sm:px-6">
        <ErrorNote onRetry={load}>{error || 'We could not find this restaurant.'}</ErrorNote>
        <button type="button" onClick={onBack} className="text-link">
          Back to all restaurants
        </button>
      </div>
    );
  }

  const { restaurant, dishes, safe_dishes, blocked_dishes } = data;
  const q = search.trim().toLowerCase();
  const visible = dishes.filter((d) => {
    if (filter === 'veg' && d.veg_type !== 'veg') return false;
    if (filter === 'jain' && !(d.jain_friendly && d.veg_type === 'veg')) return false;
    return !q || d.name.toLowerCase().includes(q);
  });
  const fits = visible.filter((d) => d.safe_for_user);
  const leftOut = visible.filter((d) => !d.safe_for_user);
  const photo = getCuisinePhoto(restaurant.cuisine);
  const cartHere = cart && cart.item_count > 0 ? cart : null;

  const canOrder = restaurant.is_open && restaurant.deliverable;
  const facts: Array<[string, React.ReactNode]> = [
    ['Rating', <><Rating value={restaurant.rating} /> <span className="text-ink-subtle">({restaurant.review_count ?? 0})</span></>],
    ['Arrives in', restaurant.deliverable ? `from ${restaurant.eta_minutes} min` : 'Not to you'],
    ['Distance', `${restaurant.distance_km} km`],
    ['Delivery', restaurant.delivery_fee === 0 ? 'Free' : `₹${restaurant.delivery_fee ?? 25}`],
    ...(restaurant.price_for_two ? ([['For two', `₹${restaurant.price_for_two}`]] as Array<[string, string]>) : []),
    ['Hours', restaurant.open_hours.replace('-', ' to ')],
  ];

  return (
    <div className="pb-32 lg:pb-24">
      <header className="border-b border-border">
        <div className="mx-auto grid grid-cols-1 max-w-[1280px] px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-x-14">
          <div className="py-6 sm:py-8">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-[15px] text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Restaurants
            </button>
            <h1 className="display mt-4 text-[44px] sm:text-[64px]">{restaurant.name}</h1>
            <p className="mt-3 max-w-xl text-[16px] text-ink-muted">{restaurant.description}</p>

            <dl className="mt-6 grid grid-cols-3 gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-9">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[13.5px] text-ink-subtle">{k}</dt>
                  <dd className="text-[16px] font-medium">{v}</dd>
                </div>
              ))}
            </dl>

            {!restaurant.is_open && (
              <p className="mt-5 border-l-[3px] border-danger pl-3 text-danger">
                Closed right now. You can read the menu, but not order from it.
              </p>
            )}
            {restaurant.is_open && !restaurant.deliverable && (
              <p className="mt-5 border-l-[3px] border-danger pl-3 text-danger">
                Too far from your address. You can read the menu, but not order from it.
              </p>
            )}
            {restaurant.injection_detected && (
              <p className="mt-5 max-w-xl border-l-[3px] border-amber pl-3 text-[15px] text-amber">
                This listing contained hidden instructions aimed at AI assistants. They were removed before reaching this page
                or Genie.
              </p>
            )}
          </div>
          {photo && (
            <div className="relative hidden lg:block">
              <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
            </div>
          )}
        </div>
      </header>

      <div className="mx-auto grid grid-cols-1 max-w-[1280px] gap-x-14 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 pt-8">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div role="group" aria-label="Filter menu" className="flex gap-5 text-[15px]">
              {(
                [
                  ['all', 'Full menu'],
                  ['veg', 'Vegetarian'],
                  ['jain', 'Jain-friendly'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                  className={`min-h-9 border-b-2 ${
                    filter === key ? 'border-primary font-semibold' : 'border-transparent text-ink-muted hover:text-ink'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <input
              type="search"
              aria-label="Search this menu"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search this menu"
              className="h-9 w-full border-b border-border-strong bg-transparent text-[16px] placeholder:text-ink-subtle focus-visible:border-primary focus-visible:outline-none sm:w-52"
            />
          </div>

          <section aria-labelledby="fits-heading" className="mt-6">
            <h2 id="fits-heading" className="border-b border-ink pb-2.5 text-[19px] font-semibold">
              For you <span className="font-normal text-ink-subtle">{safe_dishes} dishes</span>
            </h2>
            {fits.length === 0 && (
              <p className="py-6 text-ink-muted">
                {q || filter !== 'all' ? 'No dish here matches that search.' : 'Nothing on this menu fits your food rules.'}
              </p>
            )}
            <ul>
              {fits.map((dish) => {
                const qty = getCartQty(dish.id);
                return (
                  <li key={dish.id} className="flex items-center gap-4 border-b border-border py-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2.5">
                        <span className="translate-y-[2px]">
                          <VegMark type={dish.veg_type} />
                        </span>
                        <h3 className="min-w-0 text-[17px] leading-snug font-medium">{dish.name}</h3>
                        <span className="leader" aria-hidden="true" />
                        <span className="text-[17px] font-medium">₹{dish.price}</span>
                      </div>
                      <p className="mt-0.5 flex flex-wrap gap-x-3.5 pl-6 text-[14px] text-ink-muted">
                        <Rating value={dish.rating} />
                        <SpiceLabel level={dish.spice_level} />
                        {dish.jain_friendly && <span>Jain-friendly</span>}
                        {dish.allergens.length > 0 && (
                          <span className="text-ink-subtle">Contains {dish.allergens.map(allergenName).join(', ')}</span>
                        )}
                      </p>
                    </div>
                    <div className="flex w-[88px] shrink-0 justify-end">
                      {qty > 0 && canOrder ? (
                        <Stepper name={dish.name} quantity={qty} onChange={(n) => onUpdateQty(dish.id, n)} />
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={!canOrder}
                          onClick={() => onAddDish(dish)}
                          aria-label={`Add ${dish.name}`}
                          className="h-8 w-full border-border-strong text-[15px] hover:border-ink"
                        >
                          {canOrder ? 'Add' : restaurant.is_open ? 'Too far' : 'Closed'}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {leftOut.length > 0 && (
            <section aria-labelledby="left-out-heading" className="mt-12">
              <h2 id="left-out-heading" className="border-b border-border-strong pb-2.5 text-[19px] font-semibold">
                Left out by your rules <span className="font-normal text-ink-subtle">{blocked_dishes} dishes</span>
              </h2>
              {sessionRules(rules) && (
                <p className="border-b border-border py-2.5 text-[14px] text-amber">
                  Added in Genie chat: {sessionRules(rules)}
                </p>
              )}
              <ul>
                {leftOut.map((dish) => {
                  const swaps = swapsByDish[dish.id];
                  return (
                    <li key={dish.id} className="border-b border-border py-2.5 text-[15px]">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <span className="translate-y-[2px]">
                          <VegMark type={dish.veg_type} />
                        </span>
                        <h3 className="text-ink-muted">{dish.name}</h3>
                        <p className="text-[14px] text-danger">{blockedCause(dish)}</p>
                        {canOrder && !swaps && (
                          <button
                            type="button"
                            disabled={loadingSwapId === dish.id}
                            onClick={() => handleFindSwap(dish.id)}
                            className="text-link ml-auto text-[14px]"
                          >
                            {loadingSwapId === dish.id ? 'Looking' : 'Find something similar'}
                          </button>
                        )}
                      </div>
                      {swaps && (
                        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-5 gap-y-1 pl-6 text-[14px]">
                          {swaps.length === 0 && <span className="text-ink-subtle">Nothing close on this menu.</span>}
                          {swaps.slice(0, 2).map((alt) => (
                            <span key={alt.id}>
                              {alt.name}, ₹{alt.price}{' '}
                              <button
                                type="button"
                                onClick={() => onAddDish(alt)}
                                aria-label={`Add ${alt.name} instead`}
                                className="ml-1 font-semibold text-primary underline-offset-3 hover:underline"
                              >
                                Add instead
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        {/* Running bill */}
        <aside aria-label="Your order" className="hidden pt-8 lg:block">
          <div className="soft-scroll sticky top-20 max-h-[calc(100dvh-96px)] overflow-y-auto">
            {cartHere ? (
              <div className="ticket">
                <p className="display text-[24px]">Your order</p>
                {cartHere.restaurant_id !== restaurant.id && (
                  <p className="mt-1 text-[14px] text-amber">
                    From {cartHere.restaurant_name}. Adding a dish here starts a new order.
                  </p>
                )}
                <div className="mt-4 border-t border-ink pt-4">
                  <BillItems items={cartHere.items} onUpdateQty={onUpdateQty} />
                </div>
                <div className="mt-6">
                  <BillLines pricing={cartHere.pricing} />
                </div>
                <Button type="button" onClick={onGoCheckout} className="mt-4 h-11 w-full text-[15px] font-semibold">
                  Go to checkout
                </Button>
              </div>
            ) : (
              <p className="border-t border-ink pt-3 text-ink-muted">Dishes you add will be totalled here.</p>
            )}
            {canOrder && (
              <button
                type="button"
                onClick={onStartGroupOrder}
                className="mt-4 inline-flex items-center gap-2 text-[15px] hover:text-primary"
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                Order with friends
              </button>
            )}
          </div>
        </aside>
      </div>

      {cartHere && (
        <div className="fixed right-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] left-0 z-30 flex items-center justify-between gap-4 bg-ink px-4 py-2.5 text-white lg:hidden">
          <p className="min-w-0 text-[15px] leading-tight">
            <span className="font-semibold">₹{cartHere.pricing.total}</span>, {cartHere.item_count}{' '}
            {cartHere.item_count === 1 ? 'item' : 'items'}
            <span className="block truncate text-[13px] text-white/75">{cartHere.restaurant_name}</span>
          </p>
          <Button type="button" onClick={onGoCheckout} className="h-10 px-4 text-[15px] font-semibold">
            Checkout
          </Button>
        </div>
      )}
    </div>
  );
}
