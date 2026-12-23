import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Star,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { DishView, OrderPreview, OrderStatus, OrderView, RestaurantView, ToolTraceItem } from '../types';

const STATUS_STEPS: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];

export function FormattedText({ text }: { text: string }) {
  // Safe declarative markdown subset (bold, italic, inline code, bullet lists, paragraphs). No dangerouslySetInnerHTML.
  const blocks = text.split(/\n\n+/);
  return (
    <div className="space-y-2 text-[14px] leading-relaxed text-[var(--ink)]">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n');
        const isBulletList = lines.every((l) => l.trim().startsWith('•') || l.trim().startsWith('- '));
        if (isBulletList) {
          return (
            <ul key={bIdx} className="space-y-1 pl-1">
              {lines.map((line, lIdx) => (
                <li key={lIdx} className="flex items-start gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden="true" />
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
        <em key={key++} className="text-[var(--ink-muted)] italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={key++} className="font-mono-num rounded bg-[var(--surface-subtle)] px-1 py-0.5 text-[12px]">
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
    <div className="mb-2.5 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--canvas)]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11.5px] font-medium text-[var(--ink-muted)] transition hover:bg-[var(--surface-subtle)]"
      >
        <span className="flex items-center gap-1.5">
          {expanded ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
          <Wrench className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
          <span className="font-semibold text-[var(--ink)]">{traces.length} MCP tool call{traces.length > 1 ? 's' : ''}</span>
          <span className="font-mono-num text-[10.5px] text-[var(--ink-subtle)]">({totalMs} ms)</span>
          {blockedCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--danger-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--danger)]">
              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
              {blockedCount} blocked
            </span>
          )}
        </span>
        <span className="text-[10.5px] text-[var(--ink-subtle)]">{expanded ? 'Hide trace' : 'Inspect'}</span>
      </button>

      {expanded && (
        <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)] bg-[var(--surface)] px-3 py-1">
          {traces.map((t) => (
            <li key={t.id} className="py-2 text-[11.5px]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  {t.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--veg)]" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 shrink-0 text-[var(--danger)]" aria-hidden="true" />
                  )}
                  <code className="font-mono-num font-semibold text-[var(--ink)]">{t.tool}</code>
                  {t.blocked_code && (
                    <span className="font-mono-num rounded bg-[var(--danger-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--danger)]">
                      {t.blocked_code}
                    </span>
                  )}
                </div>
                <span className="font-mono-num shrink-0 text-[10.5px] text-[var(--ink-subtle)]">{t.duration_ms}ms</span>
              </div>
              <p className="mt-0.5 pl-5 text-[11px] text-[var(--ink-muted)]">{t.summary}</p>
              <pre className="font-mono-num mt-1 ml-5 overflow-x-auto rounded-lg bg-[var(--canvas)] px-2 py-1 text-[10px] text-[var(--ink-subtle)]">
                {JSON.stringify(t.args)}
              </pre>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SpicePips({ level }: { level: number }) {
  if (level <= 0) {
    return <span className="text-[10.5px] font-medium text-[var(--ink-subtle)]">Mild / Sweet</span>;
  }
  return (
    <span className="inline-flex items-center gap-0.5" title={`Spice level ${level} of 5`}>
      <Flame className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
      <span className="font-mono-num text-[10.5px] font-medium text-[var(--ink-muted)]">{level}/5</span>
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
  return (
    <div className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 transition hover:border-[var(--border-strong)]">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className={`veg-dot ${dish.veg_type}`} title={dish.veg_type} />
            <span className="text-[13px] font-semibold leading-tight text-[var(--ink)]">{dish.name}</span>
          </div>
          <span className="font-mono-num shrink-0 text-[13px] font-semibold text-[var(--ink)]">₹{dish.price}</span>
        </div>
        {dish.restaurant_name && (
          <p className="mt-1 truncate text-[11px] text-[var(--ink-muted)]">{dish.restaurant_name}</p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <SpicePips level={dish.spice_level} />
          <span className="inline-flex items-center gap-0.5 text-[10.5px] text-[var(--ink-muted)]">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {dish.eta_minutes}m
          </span>
          <span className="inline-flex items-center gap-0.5 text-[10.5px] text-[var(--ink-muted)]">
            <Star className="h-3 w-3 fill-[var(--amber)] text-[var(--amber)]" aria-hidden="true" />
            {dish.rating.toFixed(1)}
          </span>
          {dish.jain_friendly && (
            <span className="rounded-full bg-[var(--amber-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--amber)]">
              Jain
            </span>
          )}
        </div>
      </div>

      {onAdd && (
        <button
          type="button"
          onClick={() => onAdd(dish)}
          disabled={!dish.safe_for_user || dish.restaurant_is_open === false}
          className="mt-2.5 w-full rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] py-1.5 text-[11.5px] font-semibold text-[var(--accent)] transition hover:bg-[var(--accent)] hover:text-white"
        >
          {!dish.safe_for_user ? 'Blocked by guardrail' : dish.restaurant_is_open === false ? 'Closed' : '+ Add to cart'}
        </button>
      )}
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
  return (
    <button
      type="button"
      onClick={() => onInspect(restaurant.id)}
      className="flex flex-col items-start rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left transition hover:border-[var(--accent)]"
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span className="truncate text-[13px] font-semibold text-[var(--ink)]">{restaurant.name}</span>
        <span
          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
            restaurant.is_open ? 'bg-[var(--veg-soft)] text-[var(--veg)]' : 'bg-[var(--danger-soft)] text-[var(--danger)]'
          }`}
        >
          {restaurant.is_open ? 'Open' : 'Closed'}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--ink-muted)]">
        <span>{restaurant.cuisine}</span>
        <span>·</span>
        <span className="font-mono-num inline-flex items-center gap-0.5">
          <Star className="h-3 w-3 fill-[var(--amber)] text-[var(--amber)]" aria-hidden="true" />
          {restaurant.rating.toFixed(1)}
        </span>
        <span>·</span>
        <span className="font-mono-num">{restaurant.eta_minutes}m</span>
      </div>
      {restaurant.injection_detected && (
        <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[var(--amber-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--amber)]">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          Injection neutralized
        </span>
      )}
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
    <div className="mt-3 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-xs">
      <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">Order Preview</p>
          <p className="text-[13.5px] font-semibold text-[var(--ink)]">{preview.restaurant_name}</p>
        </div>
        <span className="font-mono-num rounded-lg bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)]">
          {preview.confirmation_id.slice(0, 12)}
        </span>
      </div>

      <div className="space-y-2.5 px-4 py-3 text-[12.5px]">
        <ul className="space-y-1.5">
          {preview.items.map((item) => (
            <li key={item.dish_id} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <span className={`veg-dot ${item.veg_type}`} />
                <span className="font-medium text-[var(--ink)]">
                  {item.quantity}× {item.name}
                </span>
              </span>
              <span className="font-mono-num font-semibold text-[var(--ink)]">₹{item.line_total}</span>
            </li>
          ))}
        </ul>

        <div className="border-t border-dashed border-[var(--border)] pt-2 text-[11.5px] text-[var(--ink-muted)]">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="font-mono-num">₹{preview.pricing.subtotal}</span>
          </div>
          <div className="flex justify-between">
            <span>Delivery + Platform + GST</span>
            <span className="font-mono-num">
              ₹{preview.pricing.delivery_fee + preview.pricing.platform_fee + preview.pricing.gst}
            </span>
          </div>
          <div className="mt-1 flex justify-between text-[13.5px] font-bold text-[var(--ink)]">
            <span>Total</span>
            <span className="font-mono-num">₹{preview.pricing.total}</span>
          </div>
        </div>

        <div className="flex items-start gap-1.5 rounded-xl bg-[var(--canvas)] px-3 py-2 text-[11.5px] text-[var(--ink-muted)]">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-[var(--ink)]">Locked profile address:</strong> {preview.delivery_address} · ~{preview.eta_minutes} min
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--veg-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--veg)]">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            {preview.guardrail_summary.diet_checked} verified
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--veg-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--veg)]">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            Allergens clear
          </span>
          {preview.requires_high_value_reconfirm && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--amber-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--amber)]">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              &gt;₹{preview.high_value_threshold} double-confirm
            </span>
          )}
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="flex-1 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[var(--accent-hover)]"
          >
            {preview.requires_high_value_reconfirm ? 'Confirm (Step 1 of 2)' : `Confirm & Pay ₹${preview.pricing.total}`}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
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
  const currentIdx = STATUS_STEPS.indexOf(order.status);

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono-num text-[11px] font-semibold text-[var(--ink-muted)]">{order.id}</span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                isCancelled
                  ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                  : order.status === 'DELIVERED'
                    ? 'bg-[var(--veg-soft)] text-[var(--veg)]'
                    : 'bg-[var(--accent-soft)] text-[var(--accent)]'
              }`}
            >
              {!isCancelled && order.status !== 'DELIVERED' && (
                <span className="live-pulse h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
              )}
              {order.status.replace(/_/g, ' ')}
            </span>
          </div>
          <p className="mt-0.5 text-[14px] font-semibold text-[var(--ink)]">{order.restaurant_name}</p>
        </div>
        <div className="text-right">
          <p className="font-mono-num text-[14px] font-bold text-[var(--ink)]">₹{order.pricing.total}</p>
          {!isCancelled && order.status !== 'DELIVERED' && (
            <p className="font-mono-num text-[11px] text-[var(--ink-muted)]">ETA {order.remaining_eta_minutes}m</p>
          )}
        </div>
      </div>

      {!isCancelled && (
        <div className="mt-4">
          <div className="flex items-center justify-between gap-1">
            {STATUS_STEPS.map((step, idx) => {
              const done = idx <= currentIdx;
              return (
                <div key={step} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    className={`h-1.5 w-full rounded-full transition-all ${
                      done ? 'bg-[var(--accent)]' : 'bg-[var(--border)]'
                    }`}
                  />
                  <span
                    className={`text-center text-[9.5px] font-medium leading-tight ${
                      done ? 'text-[var(--ink)]' : 'text-[var(--ink-subtle)]'
                    }`}
                  >
                    {step === 'OUT_FOR_DELIVERY'
                      ? 'On way'
                      : step === 'PREPARING'
                        ? 'Cooking'
                        : step.charAt(0) + step.slice(1).toLowerCase()}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-[11.5px] text-[var(--ink-muted)]">
        <span className="truncate">{order.events[order.events.length - 1]?.note ?? 'Processing order'}</span>
        {order.can_cancel && onCancel && (
          <button
            type="button"
            onClick={() => onCancel(order.id)}
            className="shrink-0 rounded-lg border border-[#f2c4bf] bg-[var(--danger-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--danger)] hover:opacity-90"
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
