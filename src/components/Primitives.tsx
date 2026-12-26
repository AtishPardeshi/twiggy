import React from 'react';
import { Minus, Plus, Star } from 'lucide-react';
import type { ActiveRestrictions, CartItemView, Diet, DishView, OrderStatus, PricingBreakdown } from '../types';

/** Shared parts. Each one exists because at least three pages need it to look identical. */

export function TwiggyMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0">
      <path
        fill="var(--primary)"
        d="M12 2.5C7.6 2.5 4 6.1 4 10.5c0 5.3 6.2 10.2 7.4 11 .4.3.9.3 1.2 0 1.2-.8 7.4-5.7 7.4-11 0-4.4-3.6-8-8-8z"
      />
      <circle cx="12" cy="10.2" r="3" fill="#ffffff" />
    </svg>
  );
}

const VEG_LABEL: Record<DishView['veg_type'], string> = {
  veg: 'Vegetarian',
  egg: 'Contains egg',
  nonveg: 'Non-vegetarian',
};

export function VegMark({ type }: { type: DishView['veg_type'] }) {
  return <span className={`veg-dot ${type}`} role="img" aria-label={VEG_LABEL[type]} title={VEG_LABEL[type]} />;
}

export function Rating({ value }: { value: number }) {
  return (
    <span className="whitespace-nowrap">
      <Star className="mr-1 inline h-3 w-3 -translate-y-[1.5px] fill-current" aria-hidden="true" />
      <span className="visually-hidden">Rated </span>
      {value.toFixed(1)}
    </span>
  );
}

export const DIET_NAME: Record<Diet, string> = {
  veg: 'Vegetarian',
  jain: 'Jain',
  eggetarian: 'Vegetarian and egg',
  nonveg: 'Everything',
};

export function allergenName(a: string): string {
  return a.replace('_', ' ');
}

/** "Vegetarian, no peanut or soy" */
export function rulesPhrase(rules: Pick<ActiveRestrictions, 'diet' | 'allergens'>): string {
  const names = rules.allergens.map(allergenName);
  const last = names.pop();
  const list = last ? (names.length ? `${names.join(', ')} or ${last}` : last) : '';
  return list ? `${DIET_NAME[rules.diet]}, no ${list}` : DIET_NAME[rules.diet];
}

/** "Jain, no soy": the part of the rules that comes from the Genie conversation, not the profile. Empty when there is none. */
export function sessionRules(rules: ActiveRestrictions): string {
  const parts = rules.session_allergens.map((a) => `no ${allergenName(a)}`);
  if (rules.session_diet) parts.unshift(DIET_NAME[rules.session_diet]);
  return parts.join(', ');
}

/** Changes whenever the enforced rules do, so lists filtered by them know to reload. */
export function rulesKey(rules: ActiveRestrictions): string {
  return [rules.diet, ...rules.allergens].join();
}

/** The server explains a block in a full sentence that repeats the dish name; beside the dish we only need the cause. */
export function blockedCause(dish: DishView): string {
  return dish.blocked_reasons
    .map((r) => {
      const contains = r.match(/contains (.+)\.$/);
      if (contains) return `Contains ${contains[1].split(', ').map(allergenName).join(', ')}`;
      if (/not Jain-friendly/.test(r)) return 'Not Jain-friendly';
      if (/is non-?veg/.test(r)) return 'Not vegetarian';
      if (/is egg/.test(r)) return 'Contains egg';
      return r;
    })
    .join('. ');
}

export const STATUS_TEXT: Record<OrderStatus, string> = {
  PLACED: 'Sent to the kitchen',
  ACCEPTED: 'Accepted',
  PREPARING: 'Being cooked',
  OUT_FOR_DELIVERY: 'On the way',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export function isActiveOrder(status: OrderStatus): boolean {
  return status !== 'DELIVERED' && status !== 'CANCELLED';
}

export function Stepper({
  name,
  quantity,
  onChange,
}: {
  name: string;
  quantity: number;
  onChange: (next: number) => void;
}) {
  const btn =
    'flex h-full w-8 items-center justify-center text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink';
  return (
    <div className="inline-flex h-8 shrink-0 items-center overflow-hidden rounded-md border border-border-strong bg-surface">
      <button type="button" aria-label={`Remove one ${name}`} onClick={() => onChange(quantity - 1)} className={btn}>
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <span className="min-w-6 text-center text-[14px] font-semibold" aria-live="polite">
        {quantity}
      </span>
      <button type="button" aria-label={`Add one more ${name}`} onClick={() => onChange(quantity + 1)} className={btn}>
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function LeaderRow({
  label,
  value,
  className = '',
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-baseline gap-2 ${className}`}>
      <dt className="min-w-0">{label}</dt>
      <span className="leader" aria-hidden="true" />
      <dd className="shrink-0">{value}</dd>
    </div>
  );
}

export function BillItems({
  items,
  onUpdateQty,
}: {
  items: CartItemView[];
  onUpdateQty?: (dishId: string, qty: number) => void;
}) {
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.dish_id} className="flex items-start gap-2.5">
          <span className="mt-[3px] flex">
            <VegMark type={item.veg_type} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] leading-snug">
              {!onUpdateQty && <span className="text-ink-muted">{item.quantity} × </span>}
              {item.name}
            </p>
            {onUpdateQty && <p className="text-[13px] text-ink-subtle">₹{item.unit_price} each</p>}
          </div>
          {onUpdateQty && (
            <Stepper name={item.name} quantity={item.quantity} onChange={(q) => onUpdateQty(item.dish_id, q)} />
          )}
          <span className="min-w-12 shrink-0 text-right text-[15px] font-medium">₹{item.line_total}</span>
        </li>
      ))}
    </ul>
  );
}

export function BillLines({ pricing, totalLabel = 'To pay' }: { pricing: PricingBreakdown; totalLabel?: string }) {
  return (
    <dl className="space-y-1 text-[14px] text-ink-muted">
      <LeaderRow label="Items" value={`₹${pricing.subtotal}`} />
      {(pricing.discount ?? 0) > 0 && (
        <LeaderRow
          label={pricing.promo_code ? `Coupon ${pricing.promo_code}` : 'Coupon'}
          value={`−₹${pricing.discount}`}
          className="font-medium text-veg"
        />
      )}
      <LeaderRow label="Delivery" value={pricing.delivery_fee === 0 ? 'Free' : `₹${pricing.delivery_fee}`} />
      <LeaderRow label="Platform fee" value={`₹${pricing.platform_fee}`} />
      <LeaderRow label="GST" value={`₹${pricing.gst}`} />
      <div className="flex items-baseline justify-between border-t border-ink pt-2.5 !mt-3 text-ink">
        <dt className="text-[15px] font-semibold">{totalLabel}</dt>
        <dd className="display text-[28px]">₹{pricing.total}</dd>
      </div>
    </dl>
  );
}

export function ErrorNote({ children, onRetry }: { children: React.ReactNode; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-4 border-l-[3px] border-danger bg-danger-soft px-4 py-3 text-[14px] text-danger"
    >
      <span>{children}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="shrink-0 font-semibold underline underline-offset-3">
          Try again
        </button>
      )}
    </div>
  );
}
