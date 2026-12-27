import { Button } from '@/components/ui/button';
import type { MemoryItem, OrderView } from '../types';
import { OrderProgress } from '../components/Cards';
import { isActiveOrder, STATUS_TEXT } from '../components/Primitives';

const DAY = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const TIME = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });

/** Orders arrive newest first; the date is printed once per day, as in a ledger. */
function groupByDay(orders: OrderView[]): Array<{ day: string; orders: OrderView[] }> {
  const groups: Array<{ day: string; orders: OrderView[] }> = [];
  for (const o of orders) {
    const day = DAY.format(new Date(o.created_at));
    const last = groups[groups.length - 1];
    if (last?.day === day) last.orders.push(o);
    else groups.push({ day, orders: [o] });
  }
  return groups;
}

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
  const active = orders.filter((o) => isActiveOrder(o.status));
  const past = orders.filter((o) => !isActiveOrder(o.status));

  return (
    <div className="mx-auto max-w-[1180px] px-4 pt-7 pb-20 sm:px-6 sm:pt-10">
      <h1 className="display text-[38px] sm:text-[52px]">Orders</h1>

      {orders.length === 0 ? (
        <div className="mt-8 border-t border-ink pt-6">
          <p className="max-w-md text-[16px] text-ink-muted">
            Your orders will be listed here, and you can follow each one from the kitchen to your door.
          </p>
          <Button type="button" onClick={onGoExplore} className="mt-5 h-11 px-5 text-[15px] font-semibold">
            Browse restaurants
          </Button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div>
            {active.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => onOpenOrder(o.id)}
                className="mb-3 block w-full border-t border-ink pt-5 pb-6 text-left hover:bg-surface-subtle"
              >
                <span className="flex items-end justify-between gap-6">
                  <span className="min-w-0">
                    <span className="block font-semibold text-primary">{STATUS_TEXT[o.status]}</span>
                    <span className="display mt-1 block truncate pb-1 text-[30px]">{o.restaurant_name}</span>
                  </span>
                  <span className="display shrink-0 pb-1 text-[30px]">{o.remaining_eta_minutes} min</span>
                </span>
                <span className="mt-3 block">
                  <OrderProgress status={o.status} />
                </span>
              </button>
            ))}

            {past.length > 0 && (
              <section aria-label="Past orders" className="border-t border-ink">
                {groupByDay(past).map((g) => (
                  <div key={g.day} className="grid gap-x-6 border-b border-border sm:grid-cols-[104px_minmax(0,1fr)]">
                    <h2 className="pt-3.5 text-[15px] text-ink-subtle">{g.day}</h2>
                    <ul className="divide-y divide-border">
                      {g.orders.map((o) => (
                        <li key={o.id}>
                          <button
                            type="button"
                            onClick={() => onOpenOrder(o.id)}
                            className="group grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-5 py-3 text-left hover:bg-surface-subtle"
                          >
                            <span className="truncate text-[17px] font-semibold group-hover:text-primary">
                              {o.restaurant_name}
                            </span>
                            <span
                              className={`text-right text-[17px] font-medium ${
                                o.status === 'CANCELLED' ? 'text-ink-subtle line-through' : ''
                              }`}
                            >
                              ₹{o.pricing.total}
                            </span>
                            <span className="truncate text-[15px] text-ink-muted">
                              {o.items.map((i) => `${i.quantity} × ${i.name}`).join(', ')}
                            </span>
                            <span className="text-right text-[14px] text-ink-subtle">
                              {o.status === 'CANCELLED' ? (
                                <span className="text-danger">Cancelled</span>
                              ) : (
                                TIME.format(new Date(o.created_at))
                              )}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            )}
          </div>

          {memory.length > 0 && (
            <section aria-labelledby="again-heading">
              <h2 id="again-heading" className="border-b border-ink pb-2.5 text-[19px] font-semibold">
                Your regulars
              </h2>
              <ul>
                {memory.slice(0, 6).map((m) => (
                  <li key={m.dish_id} className="flex items-center gap-4 border-b border-border py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{m.dish_name}</p>
                      <p className="truncate text-[14px] text-ink-subtle">
                        {m.safe_now ? `${m.restaurant_name}, ₹${m.unit_price}` : 'No longer fits your food rules'}
                      </p>
                    </div>
                    {m.safe_now && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => onReorderFavorite(m)}
                        aria-label={`Order ${m.dish_name} again`}
                        className="h-8 border-border-strong px-3 text-[15px] hover:border-ink"
                      >
                        Order again
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
