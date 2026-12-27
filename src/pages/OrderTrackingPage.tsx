import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { OrderStatus, OrderView } from '../types';
import { BillItems, BillLines, isActiveOrder, STATUS_TEXT } from '../components/Primitives';

const STEPS: Array<{ status: OrderStatus; label: string; desc: string }> = [
  { status: 'PLACED', label: 'Sent to the kitchen', desc: 'Waiting for the restaurant to accept' },
  { status: 'ACCEPTED', label: 'Accepted', desc: 'The restaurant confirmed your order' },
  { status: 'PREPARING', label: 'Being cooked', desc: 'Your dishes are on the stove' },
  { status: 'OUT_FOR_DELIVERY', label: 'On the way', desc: 'A rider has your food' },
  { status: 'DELIVERED', label: 'Delivered', desc: 'Handed over at your door' },
];

const TIME = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });
const DATE = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
const PAYMENT: Record<string, string> = { UPI_DEMO: 'UPI', CARD_DEMO: 'card', COD_DEMO: 'cash on delivery' };

export function OrderTrackingPage({
  order,
  onBack,
  onCancel,
}: {
  order: OrderView | null;
  onBack: () => void;
  onCancel: (orderId: string) => void;
}) {
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (!order) {
    return (
      <div className="mx-auto max-w-[1080px] px-4 pt-10 pb-28 sm:px-6">
        <h1 className="display text-[38px]">We can’t find that order</h1>
        <p className="mt-3 text-ink-muted">It may belong to another account.</p>
        <button type="button" onClick={onBack} className="text-link mt-5">
          Back to your orders
        </button>
      </div>
    );
  }

  const active = isActiveOrder(order.status);
  const cancelled = order.status === 'CANCELLED';
  const delivered = order.status === 'DELIVERED';
  const currentIdx = STEPS.findIndex((s) => s.status === order.status);

  return (
    <div className="mx-auto max-w-[1080px] px-4 pt-6 pb-20 sm:px-6 sm:pt-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-[15px] text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Orders
      </button>

      <div className="mt-5 grid grid-cols-1 gap-x-20 gap-y-12 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          {/* The only question on this page while food is coming: how long. */}
          <div aria-live="polite">
            <h1
              className={`display text-[56px] sm:text-[88px] ${
                cancelled ? 'text-danger' : delivered ? 'text-veg' : 'text-primary'
              }`}
            >
              {active ? `${order.remaining_eta_minutes} min` : STATUS_TEXT[order.status]}
            </h1>
            <p className="mt-3 text-[18px]">
              {active ? `${STATUS_TEXT[order.status]} at ${order.restaurant_name}` : order.restaurant_name}
              {!active && <span className="text-ink-muted">, {DATE.format(new Date(order.created_at))}</span>}
            </p>
            <p className="mt-1 text-ink-muted">To {order.delivery_address}</p>
          </div>

          {!cancelled && (
            <ol className="mt-10">
              {STEPS.map((step, idx) => {
                const done = idx < currentIdx || delivered;
                const now = idx === currentIdx && active;
                const event = order.events.find((e) => e.status === step.status);
                return (
                  <li
                    key={step.status}
                    aria-current={now ? 'step' : undefined}
                    className={`grid grid-cols-[76px_minmax(0,1fr)] border-l-[3px] pb-6 pl-5 last:pb-0 ${
                      done ? (delivered ? 'border-veg' : 'border-primary') : now ? 'border-primary' : 'border-border'
                    }`}
                  >
                    <span className="text-[15px] text-ink-subtle">
                      {event ? TIME.format(new Date(event.timestamp)) : ''}
                    </span>
                    <span>
                      <span
                        className={`block text-[17px] leading-tight ${
                          now ? 'font-semibold text-primary' : done ? 'font-medium' : 'text-ink-subtle'
                        }`}
                      >
                        {step.label}
                      </span>
                      {(now || done) && (
                        <span className="mt-0.5 block text-[15px] text-ink-muted">{event?.note ?? step.desc}</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          {order.can_cancel && (
            <div className="mt-8 border-t border-border pt-4">
              {confirmCancel ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                  <p className="font-medium">Cancel this order?</p>
                  <Button
                    type="button"
                    onClick={() => {
                      onCancel(order.id);
                      setConfirmCancel(false);
                    }}
                    className="h-9 bg-danger px-4 text-[15px] hover:bg-danger/85"
                  >
                    Cancel order
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmCancel(false)}
                    className="h-9 border-border-strong px-4 text-[15px]"
                  >
                    Keep it
                  </Button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmCancel(true)} className="text-link text-danger">
                  Cancel order
                </button>
              )}
            </div>
          )}
        </div>

        <aside aria-label="Bill" className="lg:pt-3">
          <div className="ticket">
            <h2 className="display text-[24px]">Bill</h2>
            <p className="mt-1 text-[13.5px] break-all text-ink-subtle">{order.id}</p>
            <div className="mt-4 border-t border-ink pt-4">
              <BillItems items={order.items} />
            </div>
            <div className="mt-6">
              <BillLines pricing={order.pricing} totalLabel={cancelled ? 'Order total' : 'Total'} />
            </div>
            <p className="mt-3 text-[14px] text-ink-muted">
              Simulated {PAYMENT[order.payment_method ?? 'UPI_DEMO'] ?? 'payment'}, nothing was charged.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
