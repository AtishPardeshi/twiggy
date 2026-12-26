import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '../api';
import type { DishView, GroupOrderView } from '../types';
import { SpiceLabel } from './Cards';
import { allergenName, BillLines, ErrorNote, TwiggyMark, VegMark } from './Primitives';

export function GroupOrderPage({ code }: { code: string }) {
  const [group, setGroup] = useState<GroupOrderView | null>(null);
  const [dishes, setDishes] = useState<DishView[]>([]);
  const [name, setName] = useState('');
  const [added, setAdded] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getGroup(code);
      setGroup(res.group);
      setDishes(res.dishes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Group order not found');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const handleAdd = async (dishId: string, dishName: string) => {
    if (!name.trim()) {
      setError('Add your name first, so the host knows which dish is yours.');
      return;
    }
    setError('');
    try {
      const res = await api.addGroupItem(code, name.trim(), dishId, 1);
      setGroup(res.group);
      setAdded(`Added ${dishName} for ${name.trim()}`);
      window.setTimeout(() => setAdded(''), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add item');
    }
  };

  return (
    <div className="min-h-screen">
      <header className="flex h-14 items-center border-b border-border px-4 sm:px-6">
        <a href="/" className="display flex items-center gap-1.5 text-[24px]"><TwiggyMark />Twiggy</a>
      </header>
      <main className="mx-auto max-w-[1180px] px-4 pt-7 pb-20 sm:px-6 sm:pt-10">
        {loading && !group && (
          <div className="space-y-5" aria-hidden="true">
            <Skeleton className="h-14 w-80 max-w-full bg-surface-subtle" />
            <Skeleton className="h-72 w-full bg-surface-subtle" />
          </div>
        )}
        {!group && error && <ErrorNote onRetry={load}>{error}</ErrorNote>}

        {group && (
          <>
            <h1 className="display text-[38px] sm:text-[52px]">
              {group.host_name.split(' ')[0]} is ordering from {group.restaurant_name}
            </h1>
            <p className="mt-3 max-w-xl text-[16px] text-ink-muted">
              Add what you’d like. {group.host_name.split(' ')[0]} pays and places the order; dishes that break the host’s food
              rules are left out at that point.
            </p>

            <div className="mt-9 grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_380px]">
              <section aria-label="Menu" className="order-2 lg:order-1">
                <div className="mb-4 max-w-xs">
                  <label htmlFor="guest-name" className="mb-1 block text-[14px] text-ink-muted">Your name</label>
                  <input
                    id="guest-name"
                    type="text"
                    autoComplete="given-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-10 w-full rounded-md border border-border-strong px-3 text-[16px]"
                  />
                </div>
                {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
                <ul className="border-t border-ink">
                  {dishes.map((dish) => (
                    <li key={dish.id} className="flex items-center gap-4 border-b border-border py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2.5">
                          <span className="translate-y-[2px]"><VegMark type={dish.veg_type} /></span>
                          <h2 className="min-w-0 text-[17px] leading-snug font-medium">{dish.name}</h2>
                          <span className="leader" aria-hidden="true" />
                          <span className="text-[17px] font-medium">₹{dish.price}</span>
                        </div>
                        <p className="mt-0.5 flex flex-wrap gap-x-3.5 pl-6 text-[14px] text-ink-muted">
                          <SpiceLabel level={dish.spice_level} />
                          {dish.allergens.length > 0 && (
                            <span className="text-ink-subtle">Contains {dish.allergens.map(allergenName).join(', ')}</span>
                          )}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => handleAdd(dish.id, dish.name)}
                        aria-label={`Add ${dish.name}`}
                        className="h-8 min-w-16 border-border-strong text-[15px] hover:border-ink"
                      >
                        Add
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>

              <aside aria-label="Group bill" className="order-1 lg:sticky lg:top-6 lg:order-2 lg:self-start">
                <div className="ticket">
                  <div className="flex items-baseline justify-between">
                    <p className="display text-[24px]">So far</p>
                    <code className="text-[14px] text-ink-muted">{group.code}</code>
                  </div>
                  {group.items.length === 0 ? (
                    <p className="mt-3 text-ink-muted">Nobody has picked yet.</p>
                  ) : (
                    <>
                      <ul className="mt-4 space-y-3 border-t border-ink pt-4">
                        {group.items.map((item) => (
                          <li key={item.id} className="flex items-start gap-2.5">
                            <span className="mt-[3px] flex"><VegMark type={item.veg_type} /></span>
                            <span className="min-w-0 flex-1 leading-snug">
                              {item.quantity} × {item.dish_name}
                              <span className="block text-[14px] text-ink-subtle">{item.participant_name}</span>
                            </span>
                            <span className="font-medium">₹{item.line_total}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-6"><BillLines pricing={group.pricing} totalLabel="Total" /></div>
                    </>
                  )}
                  <p role="status" className="mt-3 min-h-5 text-[14px] text-veg">{added}</p>
                </div>
              </aside>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
