import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { MemoryItem, OrderView } from '../types';
import { getFoodImage } from '../foodImages';

export function OrdersPage({
  orders,
  memory,
  onOpenOrder,
  onReorderFavorite,
  onGoExplore,
}: {
  orders: OrderView[];
  memory: MemoryItem[];
  onOpenOrder: (orderId: string) => void;
  onReorderFavorite: (item: MemoryItem) => void;
  onGoExplore: () => void;
}) {
  return (
    <div className="mx-auto max-w-[960px] space-y-8 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-[26px] font-semibold text-[var(--ink)]">My orders</h1>
        <p className="mt-1 text-[13.5px] text-[var(--ink-muted)]">
          Track active deliveries in real time or reorder past favourites.
        </p>
      </div>

      {memory.length > 0 && (
        <section>
          <h2 className="mb-3 text-[16px] font-semibold text-[var(--ink)]">Order again</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {memory.slice(0, 3).map((m) => (
              <div
                key={m.dish_id}
                className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"
              >
                <img
                  src={getFoodImage(m.cuisine, m.dish_name)}
                  alt={m.dish_name}
                  className="h-12 w-12 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-[var(--ink)]">{m.dish_name}</p>
                  <p className="truncate text-[11.5px] text-[var(--ink-subtle)]">{m.restaurant_name}</p>
                </div>
                <button
                  type="button"
                  disabled={!m.safe_now}
                  onClick={() => onReorderFavorite(m)}
                  className="shrink-0 rounded-lg border border-[var(--border-strong)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                >
                  {m.safe_now ? 'Repeat' : 'Blocked'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-[16px] font-semibold text-[var(--ink)]">Order history</h2>
        {orders.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-14 text-center">
            <p className="text-[15px] font-semibold text-[var(--ink)]">No orders yet</p>
            <p className="mt-1 text-[13px] text-[var(--ink-muted)]">Place your first order to see live tracking here.</p>
            <button
              type="button"
              onClick={onGoExplore}
              className="mt-4 rounded-lg bg-[var(--accent)] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              Browse restaurants
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((o) => {
              const isActive = !['DELIVERED', 'CANCELLED'].includes(o.status);
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onOpenOrder(o.id)}
                  className="flex w-full items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition-colors hover:border-[var(--border-strong)]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {isActive && <span className="live-dot h-2 w-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />}
                      <span className="text-[15px] font-semibold text-[var(--ink)]">{o.restaurant_name}</span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          o.status === 'CANCELLED'
                            ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                            : o.status === 'DELIVERED'
                              ? 'bg-[var(--veg-soft)] text-[var(--veg)]'
                              : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        }`}
                      >
                        {o.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[12.5px] text-[var(--ink-muted)]">
                      {o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                    </p>
                    <p className="font-mono-num mt-1 text-[11px] text-[var(--ink-subtle)]">
                      {o.id} · {new Date(o.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono-num text-[14.5px] font-semibold text-[var(--ink)]">₹{o.pricing.total}</span>
                    <ChevronRight className="h-4 w-4 text-[var(--ink-subtle)]" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
