import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Users } from 'lucide-react';
import { api } from '../api';
import type { DishView, GroupOrderView } from '../types';

export function GroupOrderPage({ code }: { code: string }) {
  const [group, setGroup] = useState<GroupOrderView | null>(null);
  const [dishes, setDishes] = useState<DishView[]>([]);
  const [name, setName] = useState('');
  const [added, setAdded] = useState<string>('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const res = await api.getGroup(code);
      setGroup(res.group);
      setDishes(res.dishes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Group order not found');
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
        <a href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Twiggy Genie
        </a>

        {error && (
          <div role="alert" className="mt-4 rounded-xl bg-[var(--danger-soft)] px-4 py-3 text-xs font-medium text-[var(--danger)]">
            {error}
          </div>
        )}

        {added && (
          <div role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-[var(--veg-soft)] px-4 py-3 text-xs font-semibold text-[var(--veg)]">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {added}
          </div>
        )}

        {group && (
          <>
            <header className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
                <Users className="h-4 w-4" aria-hidden="true" />
                Group Order · Code <code className="font-mono-num">{group.code}</code>
              </div>
              <h1 className="mt-1 text-2xl font-semibold text-[var(--ink)]">{group.restaurant_name}</h1>
              <p className="mt-1 text-sm text-[var(--ink-muted)]">
                Hosted by {group.host_name} in {group.city}. Host&apos;s dietary &amp; allergen guardrails run when importing.
              </p>

              <div className="mt-4">
                <label htmlFor="guest-name" className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Your name
                </label>
                <input
                  id="guest-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Priya"
                  className="w-full max-w-xs rounded-xl border border-[var(--border-strong)] px-3.5 py-2 text-sm"
                />
              </div>
            </header>

            <section className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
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
            </section>

            <section className="mt-5">
              <h2 className="mb-3 text-base font-semibold text-[var(--ink)]">Menu</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {dishes.map((dish) => (
                  <div key={dish.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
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
                    <button
                      type="button"
                      onClick={() => handleAdd(dish.id, dish.name)}
                      className="shrink-0 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
                    >
                      Add
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
