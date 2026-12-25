import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '../api';
import type { DishView, GroupOrderView } from '../types';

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
      setError('Enter your name first so your host knows which dish is yours.');
      return;
    }
    setError('');
    try {
      const res = await api.addGroupItem(code, name.trim(), dishId, 1);
      setGroup(res.group);
      setAdded(`Added ${dishName} for ${name.trim()}!`);
      window.setTimeout(() => setAdded(''), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add item');
    }
  };

  return (
    <div className="min-h-screen bg-[var(--canvas)] px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <Button
          variant="link"
          size="xs"
          render={<a href="/" />}
          className="h-auto gap-1.5 p-0 text-xs font-semibold"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Twiggy Genie
        </Button>

        {error && (
          <div role="alert" className="mt-4 rounded-xl bg-danger-soft px-4 py-3 text-xs font-medium text-danger">
            {error}
          </div>
        )}

        {added && (
          <div role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-veg-soft px-4 py-3 text-xs font-semibold text-veg">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {added}
          </div>
        )}

        {loading && !group && (
          <div className="mt-4 space-y-4">
            <Skeleton className="h-40 w-full rounded-2xl bg-[var(--surface-subtle)]" />
            <Skeleton className="h-24 w-full rounded-2xl bg-[var(--surface-subtle)]" />
          </div>
        )}

        {group && (
          <>
            <Card className="mt-4 gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 ring-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-primary">
                <Users className="h-4 w-4" aria-hidden="true" />
                <span>Group Order · Code</span>
                <Badge
                  variant="outline"
                  className="font-mono-num h-5 rounded-md border-transparent bg-primary-soft px-2 text-[11px] font-semibold text-primary"
                >
                  {group.code}
                </Badge>
              </div>
              <h1 className="mt-1.5 text-2xl font-semibold text-[var(--ink)]">{group.restaurant_name}</h1>
              <p className="mt-1 text-sm text-[var(--ink-muted)]">
                Hosted by {group.host_name} in {group.city}. Host&apos;s dietary &amp; allergen guardrails run when importing.
              </p>

              <div className="mt-4">
                <label htmlFor="guest-name" className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Your name
                </label>
                <Input
                  id="guest-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Priya"
                  className="h-10 w-full max-w-xs rounded-xl border-[var(--border-strong)] px-3.5 text-sm"
                />
              </div>
            </Card>

            <Card className="mt-5 gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 ring-0">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                Group Cart ({group.items.length} picks · ₹{group.pricing.total})
              </h2>
              {group.items.length === 0 ? (
                <p className="mt-2 text-xs text-[var(--ink-muted)]">No dishes added yet. Be the first!</p>
              ) : (
                <ul className="mt-3 divide-y divide-[var(--border)]">
                  {group.items.map((item) => (
                    <li key={item.id} className="flex items-center justify-between py-2 text-sm">
                      <span className="flex items-center gap-2">
                        <span className={`veg-dot ${item.veg_type}`} />
                        <span className="font-semibold">{item.participant_name}</span>
                        <span className="text-[var(--ink-muted)]">added {item.quantity}× {item.dish_name}</span>
                      </span>
                      <span className="font-mono-num font-semibold">₹{item.line_total}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <section className="mt-5">
              <h2 className="mb-3 text-base font-semibold text-[var(--ink)]">Menu</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {dishes.map((dish) => (
                  <Card
                    key={dish.id}
                    size="sm"
                    className="flex-row items-center justify-between gap-2 border border-[var(--border)] bg-[var(--surface)] p-3.5 ring-0"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className={`veg-dot ${dish.veg_type}`} />
                        <p className="text-sm font-semibold text-[var(--ink)]">{dish.name}</p>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        ₹{dish.price} · spice {dish.spice_level}/5
                        {dish.allergens.length > 0 ? ` · contains ${dish.allergens.join(', ')}` : ''}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleAdd(dish.id, dish.name)}
                      className="h-8 shrink-0 px-3 text-xs font-semibold"
                    >
                      Add
                    </Button>
                  </Card>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
