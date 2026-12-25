import { ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
              <Card
                key={m.dish_id}
                size="sm"
                className="flex-row items-center gap-3 border border-[var(--border)] bg-[var(--surface)] p-3 ring-0"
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
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={!m.safe_now}
                  onClick={() => onReorderFavorite(m)}
                  className="h-7 shrink-0 border-[var(--border-strong)] px-2.5 text-[11.5px] font-semibold text-primary hover:bg-primary-soft hover:text-primary"
                >
                  {m.safe_now ? 'Repeat' : 'Blocked'}
                </Button>
              </Card>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-[16px] font-semibold text-[var(--ink)]">Order history</h2>
        {orders.length === 0 ? (
          <Card className="items-center gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-14 text-center ring-0">
            <p className="text-[15px] font-semibold text-[var(--ink)]">No orders yet</p>
            <p className="mt-1 text-[13px] text-[var(--ink-muted)]">Place your first order to see live tracking here.</p>
            <Button type="button" size="lg" onClick={onGoExplore} className="mt-4 h-9 px-4 text-[13px] font-semibold">
              Browse restaurants
            </Button>
          </Card>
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
                      {isActive && <span className="live-dot h-2 w-2 rounded-full bg-primary" aria-hidden="true" />}
                      <span className="text-[15px] font-semibold text-[var(--ink)]">{o.restaurant_name}</span>
                      <Badge
                        variant={o.status === 'CANCELLED' ? 'danger' : o.status === 'DELIVERED' ? 'veg' : 'outline'}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          isActive ? 'border-transparent bg-primary-soft text-primary' : ''
                        }`}
                      >
                        {o.status.replace(/_/g, ' ')}
                      </Badge>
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
