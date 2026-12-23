import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  MapPin,
  ShieldCheck,
  Star,
  XCircle,
} from 'lucide-react';
import type { DishView, OrderPreview, OrderStatus, OrderView, RestaurantView, ToolTraceItem } from '../types';
import { getFoodImage } from '../foodImages';

const STATUS_STEPS: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];

export function FormattedText({ text }: { text: string }) {
  const blocks = text.split(/\n\n+/);
  return (
    <div className="space-y-2 text-[14px] leading-[1.55] text-[var(--ink)]">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n');
        const isBulletList = lines.every((l) => l.trim().startsWith('•') || l.trim().startsWith('- '));
        if (isBulletList) {
          return (
            <ul key={bIdx} className="space-y-1.5">
              {lines.map((line, lIdx) => (
                <li key={lIdx} className="flex items-start gap-2.5 text-[13.5px]">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--ink-subtle)]" aria-hidden="true" />
                  <span>{renderInline(line.replace(/^\s*(?:•|-)\s*/, ''))}</span>
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={bIdx} className="whitespace-pre-line">
            {renderInline(block)}
          </p>
        );
      })}
    </div>
  );
}

function renderInline(line: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-[var(--ink)]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <span key={key++} className="text-[var(--ink-muted)]">
          {token.slice(1, -1)}
        </span>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={key++} className="font-mono-num rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[12px] text-[var(--ink)]">
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts;
}

export function ToolTracePanel({ traces }: { traces: ToolTraceItem[] }) {
  const [expanded, setExpanded] = useState(false);
  if (!traces.length) return null;

  const blockedCount = traces.filter((t) => !t.ok).length;
  const totalMs = traces.reduce((s, t) => s + t.duration_ms, 0);

  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[11.5px] font-medium text-[var(--ink-subtle)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink-muted)]"
      >
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{traces.length} tool step{traces.length > 1 ? 's' : ''}</span>
        <span className="font-mono-num text-[11px]">{totalMs}ms</span>
        {blockedCount > 0 && (
          <span className="rounded-md bg-[var(--danger-soft)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--danger)]">
            {blockedCount} blocked
          </span>
        )}
      </button>

      {expanded && (
        <ul className="mt-1.5 divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {traces.map((t) => (
            <li key={t.id} className="px-3 py-2 text-[11.5px]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  {t.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--veg)]" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 shrink-0 text-[var(--danger)]" aria-hidden="true" />
                  )}
                  <code className="font-mono-num text-[11.5px] font-medium text-[var(--ink)]">{t.tool}</code>
                  {t.blocked_code && (
                    <span className="font-mono-num rounded bg-[var(--danger-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--danger)]">
                      {t.blocked_code}
                    </span>
                  )}
                </div>
                <span className="font-mono-num shrink-0 text-[10.5px] text-[var(--ink-subtle)]">{t.duration_ms}ms</span>
              </div>
              <p className="mt-1 pl-[22px] text-[11px] text-[var(--ink-muted)]">{t.summary}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SpiceLabel({ level }: { level: number }) {
  if (level <= 0) {
    return <span className="text-[11px] text-[var(--ink-subtle)]">Mild</span>;
  }
  const label = level >= 4 ? 'Hot' : level === 3 ? 'Medium' : 'Light';
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] text-[var(--ink-muted)]" title={`Spice ${level}/5`}>
      <Flame className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function DishMiniCard({
  dish,
  onAdd,
}: {
  dish: DishView;
  onAdd?: (dish: DishView) => void;
}) {
  const img = getFoodImage(undefined, dish.name);
  return (
    <div className="flex gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 transition-colors hover:border-[var(--border-strong)]">
      <img
        src={img}
        alt={dish.name}
        className="h-[72px] w-[72px] shrink-0 rounded-lg bg-[var(--surface-subtle)] object-cover"
        loading="lazy"
      />
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className={`veg-dot ${dish.veg_type}`} title={dish.veg_type} />
              <span className="truncate text-[13px] font-medium text-[var(--ink)]">{dish.name}</span>
            </div>
          </div>
          <p className="mt-0.5 truncate text-[11.5px] text-[var(--ink-subtle)]">
            {dish.restaurant_name ?? 'Kitchen'} · {dish.eta_minutes} min
          </p>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono-num text-[12.5px] font-semibold text-[var(--ink)]">₹{dish.price}</span>
            <SpiceLabel level={dish.spice_level} />
          </div>
          {onAdd && (
            <button
              type="button"
              onClick={() => onAdd(dish)}
              disabled={!dish.safe_for_user || dish.restaurant_is_open === false}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1 text-[11.5px] font-semibold text-[var(--veg)] transition-colors hover:border-[var(--veg)] hover:bg-[var(--veg-soft)]"
            >
              {!dish.safe_for_user ? 'Blocked' : dish.restaurant_is_open === false ? 'Closed' : 'Add'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function RestaurantMiniCard({
  restaurant,
  onInspect,
}: {
  restaurant: RestaurantView;
  onInspect: (restaurantId: string) => void;
}) {
  const img = getFoodImage(restaurant.cuisine, restaurant.name);
  return (
    <button
      type="button"
      onClick={() => onInspect(restaurant.id)}
      className="group flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] text-left transition-[border-color,box-shadow] hover:border-[var(--border-strong)] hover:shadow-sm"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-subtle)]">
        <img
          src={img}
          alt={restaurant.name}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          loading="lazy"
        />
        {restaurant.is_open && restaurant.offer_label && (
          <span className="absolute bottom-2 left-2 rounded-md bg-black/75 px-2 py-0.5 text-[10.5px] font-semibold text-white backdrop-blur-xs">
            {restaurant.offer_label}
          </span>
        )}
        {!restaurant.is_open && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs font-medium text-white">
            Currently closed
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col justify-between p-3">
        <div>
          <div className="flex items-start justify-between gap-2">
            <span className="truncate text-[14px] font-semibold text-[var(--ink)]">{restaurant.name}</span>
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[var(--veg)] px-1.5 py-0.5 font-mono-num text-[10.5px] font-semibold text-white">
              {restaurant.rating.toFixed(1)}
              <Star className="h-2.5 w-2.5 fill-white text-white" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-0.5 truncate text-[12px] text-[var(--ink-muted)]">{restaurant.cuisine}</p>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2 text-[11.5px] text-[var(--ink-muted)]">
          <span className="font-mono-num">{restaurant.eta_minutes} min</span>
          <span className="font-mono-num">
            {restaurant.price_for_two ? `₹${restaurant.price_for_two} for two` : `${restaurant.safe_dish_count} safe`}
          </span>
        </div>
      </div>
    </button>
  );
}

export function OrderPreviewCard({
  preview,
  onConfirm,
  onCancel,
  busy,
}: {
  preview: OrderPreview;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--surface)]">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-[14px] font-semibold text-[var(--ink)]">{preview.restaurant_name}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-[var(--ink-muted)]">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Delivery in ~{preview.eta_minutes} min</span>
          </p>
        </div>
        <span className="font-mono-num shrink-0 text-[11px] text-[var(--ink-subtle)]">
          #{preview.confirmation_id.slice(-6).toUpperCase()}
        </span>
      </div>

      <div className="px-4 py-3">
        <ul className="space-y-2 text-[13px]">
          {preview.items.map((item) => (
            <li key={item.dish_id} className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2">
                <span className={`veg-dot ${item.veg_type}`} />
                <span className="truncate text-[var(--ink)]">
                  {item.quantity} × {item.name}
                </span>
              </span>
              <span className="font-mono-num shrink-0 font-medium text-[var(--ink)]">₹{item.line_total}</span>
            </li>
          ))}
        </ul>

        <div className="mt-3 space-y-1.5 border-t border-dashed border-[var(--border-strong)] pt-3 text-[12px] text-[var(--ink-muted)]">
          <div className="flex justify-between">
            <span>Item total</span>
            <span className="font-mono-num">₹{preview.pricing.subtotal}</span>
          </div>
          <div className="flex justify-between">
            <span>Delivery fee</span>
            <span className="font-mono-num">
              {preview.pricing.delivery_fee === 0 ? 'Free' : `₹${preview.pricing.delivery_fee}`}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Taxes &amp; charges</span>
            <span className="font-mono-num">₹{preview.pricing.platform_fee + preview.pricing.gst}</span>
          </div>
          <div className="flex justify-between border-t border-[var(--border)] pt-2 text-[13.5px] font-semibold text-[var(--ink)]">
            <span>To pay</span>
            <span className="font-mono-num">₹{preview.pricing.total}</span>
          </div>
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-lg bg-[var(--canvas)] px-3 py-2 text-[11.5px] text-[var(--ink-muted)]">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-subtle)]" aria-hidden="true" />
          <span className="leading-snug">{preview.delivery_address}</span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11.5px] text-[var(--veg)]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Matches {preview.guardrail_summary.diet_checked} diet
          </span>
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {preview.guardrail_summary.allergens_checked.length > 0
              ? `No ${preview.guardrail_summary.allergens_checked.join(', ')}`
              : 'Allergens checked'}
          </span>
        </div>

        {preview.requires_high_value_reconfirm && (
          <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-[var(--amber-soft)] px-3 py-2 text-[11.5px] text-[var(--amber)]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Orders above ₹{preview.high_value_threshold} require a second confirmation before payment.</span>
          </div>
        )}

        <div className="mt-3.5 flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="flex-1 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            {preview.requires_high_value_reconfirm
              ? 'Continue to second confirmation'
              : `Place order · ₹${preview.pricing.total}`}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export function OrderLiveCard({
  order,
  onCancel,
}: {
  order: OrderView;
  onCancel?: (orderId: string) => void;
}) {
  const isCancelled = order.status === 'CANCELLED';
  const isDelivered = order.status === 'DELIVERED';
  const currentIdx = STATUS_STEPS.indexOf(order.status);

  const statusText: Record<OrderStatus, string> = {
    PLACED: 'Order placed',
    ACCEPTED: 'Accepted by kitchen',
    PREPARING: 'Preparing your food',
    OUT_FOR_DELIVERY: 'On the way',
    DELIVERED: 'Delivered',
    CANCELLED: 'Cancelled',
  };

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {!isCancelled && !isDelivered && (
              <span className="live-dot h-2 w-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
            )}
            <span
              className={`text-[12px] font-semibold ${
                isCancelled ? 'text-[var(--danger)]' : isDelivered ? 'text-[var(--veg)]' : 'text-[var(--ink)]'
              }`}
            >
              {statusText[order.status]}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[14px] font-semibold text-[var(--ink)]">{order.restaurant_name}</p>
          <p className="font-mono-num mt-0.5 text-[11px] text-[var(--ink-subtle)]">{order.id}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono-num text-[14px] font-semibold text-[var(--ink)]">₹{order.pricing.total}</p>
          {!isCancelled && !isDelivered && (
            <p className="font-mono-num mt-0.5 text-[11.5px] font-medium text-[var(--accent)]">
              {order.remaining_eta_minutes} min away
            </p>
          )}
        </div>
      </div>

      {!isCancelled && (
        <div className="mt-4 flex items-center gap-1">
          {STATUS_STEPS.map((step, idx) => {
            const done = idx <= currentIdx;
            return (
              <div key={step} className="flex flex-1 flex-col gap-1.5">
                <div
                  className={`h-1 w-full rounded-full ${
                    done ? (isDelivered ? 'bg-[var(--veg)]' : 'bg-[var(--accent)]') : 'bg-[var(--border)]'
                  }`}
                />
                <span
                  className={`text-[10px] leading-tight ${
                    idx === currentIdx ? 'font-semibold text-[var(--ink)]' : 'text-[var(--ink-subtle)]'
                  }`}
                >
                  {step === 'OUT_FOR_DELIVERY'
                    ? 'On way'
                    : step === 'PREPARING'
                      ? 'Cooking'
                      : step === 'ACCEPTED'
                        ? 'Accepted'
                        : step === 'PLACED'
                          ? 'Placed'
                          : 'Delivered'}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-[11.5px] text-[var(--ink-muted)]">
        <span className="truncate">{order.events[order.events.length - 1]?.note ?? 'Updating status'}</span>
        {order.can_cancel && onCancel && (
          <button
            type="button"
            onClick={() => onCancel(order.id)}
            className="shrink-0 text-[11.5px] font-medium text-[var(--danger)] hover:underline"
          >
            Cancel order
          </button>
        )}
      </div>
    </div>
  );
}
