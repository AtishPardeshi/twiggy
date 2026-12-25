import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, MapPin } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import type { OrderStatus, OrderView } from '../types';

const STEPS: Array<{ status: OrderStatus; label: string; desc: string }> = [
  { status: 'PLACED', label: 'Order placed', desc: 'Sent to restaurant kitchen' },
  { status: 'ACCEPTED', label: 'Accepted', desc: 'Restaurant confirmed your order' },
  { status: 'PREPARING', label: 'Preparing', desc: 'Chef is freshly cooking your dishes' },
  { status: 'OUT_FOR_DELIVERY', label: 'Out for delivery', desc: 'Delivery partner is on the way' },
  { status: 'DELIVERED', label: 'Delivered', desc: 'Arrived at your doorstep' },
];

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
      <div className="mx-auto max-w-[720px] px-4 py-14 text-center">
        <p className="text-[15px] font-semibold text-[var(--ink)]">Order not found</p>
        <Button type="button" variant="outline" size="sm" onClick={onBack} className="mt-4 h-9 border-[var(--border-strong)] px-4 text-[13px] font-medium">
          Back to orders
        </Button>
      </div>
    );
  }

  const isCancelled = order.status === 'CANCELLED';
  const currentIdx = STEPS.findIndex((s) => s.status === order.status);

  return (
    <div className="mx-auto max-w-[820px] space-y-6 px-4 py-6 sm:px-6">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onBack}
        className="-ml-2 h-8 gap-1.5 px-2 text-[13px] font-medium text-[var(--ink-muted)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All orders
      </Button>

      <Card className="gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 ring-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono-num text-[12px] text-[var(--ink-subtle)]">{order.id}</p>
            <h1 className="mt-1 text-[24px] font-semibold text-[var(--ink)]">{order.restaurant_name}</h1>
            <p className="mt-1 flex items-center gap-1.5 text-[13px] text-[var(--ink-muted)]">
              <MapPin className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              {order.delivery_address}
            </p>
          </div>
          <div className="text-right">
            <Badge
              variant={isCancelled ? 'danger' : order.status === 'DELIVERED' ? 'veg' : 'outline'}
              className={`h-6 gap-1.5 rounded-full px-3 text-[12px] font-semibold ${
                !isCancelled && order.status !== 'DELIVERED'
                  ? 'border-transparent bg-primary-soft text-primary'
                  : ''
              }`}
            >
              {!isCancelled && order.status !== 'DELIVERED' && (
                <span className="live-dot h-2 w-2 rounded-full bg-current" aria-hidden="true" />
              )}
              {order.status.replace(/_/g, ' ')}
            </Badge>
            {!isCancelled && order.status !== 'DELIVERED' && (
              <p className="mt-2 flex items-center justify-end gap-1 font-mono-num text-[13px] font-semibold text-[var(--ink)]">
                <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                ETA ~{order.remaining_eta_minutes} min
              </p>
            )}
          </div>
        </div>

        {/* Live Lifecycle Timeline */}
        <Separator className="my-6" />
        <div>
          <h2 className="mb-4 text-[14px] font-semibold text-[var(--ink)]">Live delivery timeline</h2>
          {isCancelled ? (
            <div className="rounded-xl bg-danger-soft p-4 text-[13px] text-danger">
              This order was cancelled.
            </div>
          ) : (
            <ol className="relative space-y-0">
              {STEPS.map((step, idx) => {
                const done = idx <= currentIdx;
                const isLast = idx === STEPS.length - 1;
                const nextDone = idx + 1 <= currentIdx;
                const matchedEvent = order.events.find((e) => e.status === step.status);
                return (
                  <li key={step.status} className="relative flex items-start gap-3 pb-5 last:pb-0">
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className={`absolute top-6 bottom-0 left-[11px] w-0.5 ${
                          nextDone
                            ? order.status === 'DELIVERED'
                              ? 'bg-veg'
                              : 'bg-primary'
                            : 'bg-[var(--border)]'
                        }`}
                      />
                    )}
                    <div
                      className={`relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                        done
                          ? order.status === 'DELIVERED'
                            ? 'bg-veg text-white'
                            : 'bg-primary text-white'
                          : 'border border-[var(--border-strong)] bg-[var(--canvas)]'
                      }`}
                    >
                      {done && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className={`text-[13.5px] font-semibold ${done ? 'text-[var(--ink)]' : 'text-[var(--ink-subtle)]'}`}>
                          {step.label}
                        </p>
                        {matchedEvent && (
                          <span className="font-mono-num text-[11px] text-[var(--ink-subtle)]">
                            {new Date(matchedEvent.timestamp).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}
                          </span>
                        )}
                      </div>
                      <p className="text-[12px] text-[var(--ink-muted)]">{matchedEvent?.note ?? step.desc}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Cancel confirmation */}
        {order.can_cancel && (
          <>
            <Separator className="mt-6 mb-4" />
            <div>
              {confirmCancel ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-danger-soft p-3.5">
                  <span className="text-[13px] font-medium text-danger">Cancel order {order.id}?</span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => setConfirmCancel(false)}
                      className="h-8 border-[var(--border-strong)] bg-white px-3 text-[12px] font-medium"
                    >
                      Keep order
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      onClick={() => {
                        onCancel(order.id);
                        setConfirmCancel(false);
                      }}
                      className="h-8 bg-danger px-3 text-[12px] font-semibold text-white hover:bg-danger/90"
                    >
                      Yes, cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => setConfirmCancel(true)}
                  className="h-auto p-0 text-[13px] font-medium text-danger hover:text-danger"
                >
                  Cancel this order
                </Button>
              )}
            </div>
          </>
        )}
      </Card>

      {/* Bill summary */}
      <Card className="gap-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 ring-0">
        <h2 className="text-[15px] font-semibold text-[var(--ink)]">Order details</h2>
        <ul className="mt-3 divide-y divide-[var(--border)] text-[13.5px]">
          {order.items.map((item) => (
            <li key={item.dish_id} className="flex items-center justify-between py-2.5">
              <span className="flex items-center gap-2">
                <span className={`veg-dot ${item.veg_type}`} />
                <span>{item.quantity} × {item.name}</span>
              </span>
              <span className="font-mono-num font-medium">₹{item.line_total}</span>
            </li>
          ))}
        </ul>

        <div className="mt-3 space-y-1.5 border-t border-dashed border-[var(--border-strong)] pt-3 text-[12.5px] text-[var(--ink-muted)]">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="font-mono-num">₹{order.pricing.subtotal}</span>
          </div>
          {(order.pricing.discount ?? 0) > 0 && (
            <div className="flex justify-between text-veg">
              <span>Discount ({order.pricing.promo_code})</span>
              <span className="font-mono-num">−₹{order.pricing.discount}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Delivery + Platform + GST</span>
            <span className="font-mono-num">
              ₹{order.pricing.delivery_fee + order.pricing.platform_fee + order.pricing.gst}
            </span>
          </div>
          <Separator className="my-2" />
          <div className="flex justify-between text-[14.5px] font-semibold text-[var(--ink)]">
            <span>Total paid (simulated: {order.payment_method ?? 'UPI_DEMO'})</span>
            <span className="font-mono-num">₹{order.pricing.total}</span>
          </div>
        </div>
      </Card>
    </div>
  );
}
