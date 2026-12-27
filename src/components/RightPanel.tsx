import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '../api';
import type { ActiveRestrictions, CartView, DishView, MemoryItem, OrderView, RestaurantView, UserProfile } from '../types';
import { DishRow, OrderLiveCard, RestaurantRow } from './Cards';
import { BillItems, BillLines, isActiveOrder, rulesKey } from './Primitives';

const CUISINES = ['All', 'South Indian', 'North Indian', 'Biryani', 'Chinese', 'Street Food', 'Healthy', 'Desserts', 'Seafood'];

export function RightPanel({
  user,
  rules,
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
  rules: ActiveRestrictions;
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
  }, [activeTab, user.city, rulesKey(rules), cuisine, query, openOnly]);

  useEffect(() => {
    if (!inspectRestaurantId) return;
    onTabChange('explore');
    void openMenu(inspectRestaurantId);
    onInspectDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inspectRestaurantId]);

  // An open menu is marked up for the rules it was loaded with; reload it when Genie or the profile changes them.
  useEffect(() => {
    if (selectedRest) void openMenu(selectedRest.restaurant.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rulesKey(rules)]);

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
    (o) => isActiveOrder(o.status),
  ).length;

  const tab =
    'flex-1 rounded-none text-[15px] font-normal text-ink-muted after:bottom-0 after:bg-primary hover:text-ink data-active:font-semibold data-active:text-ink';

  return (
    <aside aria-label="Order, history and menus" className="flex h-full flex-col border-l border-border">
      <Tabs
        value={activeTab}
        onValueChange={(val) => onTabChange(val as 'cart' | 'orders' | 'explore')}
        className="flex h-full min-h-0 flex-col gap-0"
      >
        <TabsList
          variant="line"
          aria-label="Side panel"
          className="flex h-[49px] w-full shrink-0 gap-0 border-b border-border px-4 py-0 group-data-horizontal/tabs:h-[49px]"
        >
          <TabsTrigger value="cart" className={tab}>
            Order{cart && cart.item_count > 0 ? ` (${cart.item_count})` : ''}
          </TabsTrigger>
          <TabsTrigger value="orders" className={tab}>
            History{activeOrdersCount > 0 && <span className="font-semibold text-primary">{activeOrdersCount} live</span>}
          </TabsTrigger>
          <TabsTrigger value="explore" className={tab}>
            Menus
          </TabsTrigger>
        </TabsList>

        <div className="soft-scroll flex-1 overflow-y-auto p-5">
          <TabsContent value="cart">
            {!cart || cart.items.length === 0 ? (
              <div>
                <p className="display text-[24px]">Nothing ordered yet</p>
                <p className="mt-2 text-ink-muted">
                  Dishes Genie adds appear here as you talk. You can also pick them yourself from{' '}
                  <button type="button" onClick={() => onTabChange('explore')} className="text-link text-ink">
                    menus in {user.city}
                  </button>
                  .
                </p>
              </div>
            ) : (
              <>
                <div className="ticket">
                  <p className="display text-[24px]">{cart.restaurant_name}</p>
                  {cart.eta_minutes && <p className="mt-1 text-[14px] text-ink-muted">About {cart.eta_minutes} min</p>}
                  <div className="mt-4 border-t border-ink pt-4">
                    <BillItems items={cart.items} onUpdateQty={onUpdateQty} />
                  </div>
                  <div className="mt-6">
                    <BillLines pricing={cart.pricing} />
                  </div>
                  {!cart.guardrails.within_budget && (
                    <p className="mt-3 text-[14px] text-amber">Over your usual ₹{user.budget}.</p>
                  )}
                  {cart.requires_high_value_reconfirm && (
                    <p className="mt-1 text-[14px] text-amber">Above ₹2,000, so we will ask you to confirm twice.</p>
                  )}
                  <Button type="button" onClick={onPreviewViaChat} className="mt-4 h-11 w-full text-[15px] font-semibold">
                    Go to checkout
                  </Button>
                </div>
                <div className="mt-3 flex justify-between text-[15px]">
                  <button type="button" onClick={onOpenGroupDialog} className="text-link">
                    Order with friends
                  </button>
                  <button type="button" onClick={onClearCart} className="text-link text-danger">
                    Empty the order
                  </button>
                </div>
              </>
            )}
          </TabsContent>

          <TabsContent value="orders" className="space-y-9">
            {memory.length > 0 && (
              <section>
                <h2 className="border-b border-ink pb-2 text-[17px] font-semibold">Your regulars</h2>
                <ul>
                  {memory.slice(0, 3).map((m) => (
                    <li key={m.dish_id} className="flex items-center gap-3 border-b border-border py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{m.dish_name}</p>
                        <p className="truncate text-[13.5px] text-ink-subtle">
                          {m.safe_now ? `${m.restaurant_name}, ₹${m.unit_price}` : 'No longer fits your food rules'}
                        </p>
                      </div>
                      {m.safe_now && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => onReorderFavorite(m)}
                          aria-label={`Order ${m.dish_name} again`}
                          className="h-8 border-border-strong px-3 text-[14.5px] hover:border-ink"
                        >
                          Order again
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section>
              <h2 className="visually-hidden">Orders</h2>
              {orders.length === 0 ? (
                <p className="text-ink-muted">Orders you place will be listed here.</p>
              ) : (
                <div className="space-y-6">
                  {orders.map((order) => (
                    <OrderLiveCard key={order.id} order={order} onCancel={onCancelOrder} />
                  ))}
                </div>
              )}
            </section>
          </TabsContent>

          <TabsContent value="explore">
            {selectedRest ? (
              <div>
                <button
                  type="button"
                  onClick={() => setSelectedRest(null)}
                  className="inline-flex items-center gap-1.5 text-[15px] text-ink-muted hover:text-ink"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  All menus
                </button>
                <h2 className="display mt-3 text-[28px]">{selectedRest.restaurant.name}</h2>
                <p className="mt-1.5 text-ink-muted">
                  {selectedRest.restaurant.cuisine}, {selectedRest.restaurant.eta_minutes} min.{' '}
                  {selectedRest.safe_dishes} dishes for you, {selectedRest.blocked_dishes} left out.
                </p>
                {selectedRest.restaurant.injection_detected && (
                  <p className="mt-3 border-l-[3px] border-amber pl-3 text-[14px] text-amber">
                    Hidden instructions were removed from this listing.
                  </p>
                )}
                <ul className="mt-4 border-t border-ink">
                  {[...selectedRest.dishes]
                    .sort((a, b) => Number(b.safe_for_user) - Number(a.safe_for_user))
                    .map((dish) => (
                      <DishRow
                        key={dish.id}
                        dish={{ ...dish, restaurant_name: undefined, restaurant_is_open: selectedRest.restaurant.is_open }}
                        onAdd={onAddDish}
                      />
                    ))}
                </ul>
              </div>
            ) : (
              <>
                <input
                  type="search"
                  aria-label="Search restaurants or dishes"
                  placeholder="Name or dish"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="h-10 w-full border-b border-ink bg-transparent text-[16px] placeholder:text-ink-subtle focus-visible:border-primary focus-visible:outline-none"
                />
                <div className="mt-3 flex items-center justify-between gap-4 text-[15px]">
                  <select
                    aria-label="Cuisine"
                    value={cuisine}
                    onChange={(e) => setCuisine(e.target.value)}
                    className="cursor-pointer border-b border-border-strong bg-transparent py-1"
                  >
                    {CUISINES.map((c) => (
                      <option key={c} value={c}>
                        {c === 'All' ? 'All cuisines' : c}
                      </option>
                    ))}
                  </select>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={openOnly}
                      onChange={(e) => setOpenOnly(e.target.checked)}
                      className="h-4 w-4 accent-primary"
                    />
                    Open now
                  </label>
                </div>
                <ul className={`mt-4 border-t border-ink transition-opacity ${loadingMenu ? 'opacity-50' : ''}`}>
                  {restaurants.map((r) => (
                    <RestaurantRow key={r.id} restaurant={r} onOpen={openMenu} compact />
                  ))}
                </ul>
                {restaurants.length === 0 && <p className="py-6 text-ink-muted">No restaurants match.</p>}
              </>
            )}
          </TabsContent>
        </div>
      </Tabs>
    </aside>
  );
}
