import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Flame } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { DishView, OrderPreview, OrderStatus, OrderView, RestaurantView, ToolTraceItem } from '../types';
import {
  allergenName,
  BillItems,
  BillLines,
  blockedCause,
  DIET_NAME,
  isActiveOrder,
  Rating,
  STATUS_TEXT,
  VegMark,
} from './Primitives';

const STATUS_STEPS: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];

export function FormattedText({ text }: { text: string }) {
  const blocks = text.split(/\n\n+/);
  return (
    <div className="space-y-2 break-words text-[15.5px] leading-[1.5] text-ink">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n');
        const table = parseTable(lines);
        if (table) return <ReplyTable key={bIdx} {...table} />;
        const isBulletList = lines.every((l) => l.trim().startsWith('•') || l.trim().startsWith('- '));
        if (isBulletList) {
          return (
            <ul key={bIdx} className="space-y-1.5">
              {lines.map((line, lIdx) => (
                <li key={lIdx} className="flex items-start gap-2.5">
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

/** Live models sometimes answer with a Markdown table, occasionally with a sentence straight before or after it. */
function parseTable(lines: string[]) {
  const isRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
  const start = lines.findIndex(isRow);
  if (start < 0 || !/^\s*\|[\s:|-]+\|\s*$/.test(lines[start + 1] ?? '')) return null;
  let end = start + 2;
  while (end < lines.length && isRow(lines[end])) end++;
  const cells = (l: string) => l.trim().slice(1, -1).split('|').map((c) => c.trim());
  return {
    before: lines.slice(0, start).join('\n'),
    head: cells(lines[start]),
    rows: lines.slice(start + 2, end).map(cells),
    after: lines.slice(end).join('\n'),
  };
}

function ReplyTable({ before, head, rows, after }: NonNullable<ReturnType<typeof parseTable>>) {
  return (
    <>
      {before && <p className="whitespace-pre-line">{renderInline(before)}</p>}
      <div className="soft-scroll overflow-x-auto">
        <table className="w-full border-t border-ink text-left text-[15px]">
          <thead className="text-[14px] text-ink-subtle">
            <tr>
              {head.map((h, i) => (
                <th key={i} className="py-1.5 pr-4 font-normal">{renderInline(h)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className="border-t border-border">
                {row.map((c, i) => (
                  <td key={i} className="py-1.5 pr-4">{renderInline(c)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {after && <p className="whitespace-pre-line">{renderInline(after)}</p>}
    </>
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
        <code key={key++} className="rounded-sm bg-surface-subtle px-1 py-0.5 text-[12.5px] text-ink">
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
  const Chevron = expanded ? ChevronDown : ChevronRight;

  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="-ml-0.5 inline-flex min-h-7 items-center gap-1 text-[13px] text-ink-subtle hover:text-ink"
      >
        <Chevron className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          {traces.length} {traces.length === 1 ? 'check' : 'checks'} in {totalMs} ms
        </span>
        {blockedCount > 0 && <span className="font-medium text-danger">, {blockedCount} blocked</span>}
      </button>

      {expanded && (
        <ol className="mt-1 mb-3 border-l border-border-strong pl-4">
          {traces.map((t) => (
            <li key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-1.5 text-[13px]">
              <span className="min-w-0 break-words">
                <code className={`text-[12px] font-medium ${t.ok ? 'text-ink' : 'text-danger'}`}>{t.tool}</code>
                {t.blocked_code && <code className="ml-2 text-[11.5px] text-danger">{t.blocked_code}</code>}
              </span>
              <span className="text-ink-subtle">{t.duration_ms} ms</span>
              <span className="col-span-2 break-words text-ink-muted">{t.summary}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function SpiceLabel({ level }: { level: number }) {
  if (level <= 0) return <span>Not spicy</span>;
  const label = level >= 4 ? 'Hot' : level === 3 ? 'Medium' : 'Mild';
  return (
    <span className="inline-flex items-center gap-1" title={`Spice ${level} of 5`}>
      <Flame className="h-3 w-3 text-primary" aria-hidden="true" />
      {label}
    </span>
  );
}

/** One orderable dish on one line. Used where dishes come from several kitchens (home, chat). */
export function DishRow({ dish, onAdd }: { dish: DishView; onAdd?: (dish: DishView) => void }) {
  const closed = dish.restaurant_is_open === false;
  return (
    <li className="flex items-center gap-3 border-b border-border py-2.5 last:border-b-0">
      <VegMark type={dish.veg_type} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium">{dish.name}</p>
        <p className="truncate text-[13px] text-ink-subtle">
          {dish.safe_for_user
            ? [dish.restaurant_name, `${dish.eta_minutes} min`].filter(Boolean).join(', ')
            : blockedCause(dish)}
        </p>
      </div>
      <span className="text-[15px] font-medium">₹{dish.price}</span>
      {onAdd && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onAdd(dish)}
          disabled={!dish.safe_for_user || closed}
          aria-label={`Add ${dish.name}`}
          className="h-8 min-w-14 border-border-strong text-[14px]"
        >
          {!dish.safe_for_user ? 'Blocked' : closed ? 'Closed' : 'Add'}
        </Button>
      )}
    </li>
  );
}

/**
 * A line in the restaurant directory. The catalogue has no photo per restaurant,
 * so the row leads with what actually differs: name, time, price, and how much of the menu you can eat.
 */
export function RestaurantRow({
  restaurant: r,
  onOpen,
  compact = false,
}: {
  restaurant: RestaurantView;
  onOpen: (restaurantId: string) => void;
  compact?: boolean;
}) {
  const fits = r.safe_dish_count > 0 ? `${r.safe_dish_count} for you` : 'None for you';
  return (
    <li className="border-b border-border">
      <button
        type="button"
        onClick={() => onOpen(r.id)}
        className={`group grid w-full items-baseline gap-x-4 gap-y-0.5 py-3 text-left transition-colors hover:bg-surface-subtle ${
          compact
            ? 'grid-cols-[minmax(0,1fr)_auto]'
            : 'grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_56px_72px_88px_104px] md:px-2'
        } ${r.is_open ? '' : 'text-ink-subtle'}`}
      >
        <span className="min-w-0">
          <span className="block truncate text-[17px] leading-snug font-semibold group-hover:text-primary">{r.name}</span>
          <span className="block truncate text-[14px] text-ink-muted">
            {r.cuisine}
            {!r.deliverable && <span className="text-danger"> · Too far to deliver to you</span>}
            {!r.is_open && <span className="text-danger"> · Closed, hours {r.open_hours}</span>}
            {r.is_open && r.offer_label && !compact && <span className="text-primary"> · {r.offer_label}</span>}
          </span>
        </span>
        {compact ? (
          <span className="text-right text-[14px] text-ink-muted">
            <span className="block text-[15px] font-medium text-ink">{r.eta_minutes} min</span>
            <Rating value={r.rating} />
          </span>
        ) : (
          <>
            <span className="text-right text-[15px]">
              <Rating value={r.rating} />
            </span>
            <span className="hidden text-right text-[15px] md:block">{r.eta_minutes} min</span>
            <span className="hidden text-right text-[15px] md:block">{r.price_for_two ? `₹${r.price_for_two}` : ''}</span>
            <span className={`hidden text-right text-[15px] md:block ${r.safe_dish_count ? '' : 'text-ink-subtle'}`}>{fits}</span>
            <span className="col-span-2 text-[14px] text-ink-muted md:hidden">
              {r.eta_minutes} min{r.price_for_two ? ` · ₹${r.price_for_two} for two` : ''} · {fits}
            </span>
          </>
        )}
      </button>
    </li>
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
  const allergens = preview.guardrail_summary.allergens_checked.map(allergenName);
  return (
    <div className="ticket mt-4 max-w-[460px]">
      <p className="display text-[24px]">{preview.restaurant_name}</p>
      <p className="mt-1 text-[14px] text-ink-muted">
        About {preview.eta_minutes} min to {preview.delivery_address}
      </p>

      <div className="mt-4 border-t border-ink pt-4">
        <BillItems items={preview.items} />
      </div>
      <div className="mt-5">
        <BillLines pricing={preview.pricing} />
      </div>

      <p className="mt-3 text-[13.5px] text-veg">
        Checked: {DIET_NAME[preview.guardrail_summary.diet_checked].toLowerCase()}
        {allergens.length > 0 ? `, no ${allergens.join(', ')}` : ', no allergens set'}
      </p>

      {!preview.budget.within_budget && (
        <p role="note" className="mt-2 text-[13.5px] text-amber">
          ₹{preview.budget.over_by} over your ₹{preview.budget.limit} budget.
        </p>
      )}
      {preview.requires_high_value_reconfirm && (
        <p role="note" className="mt-2 text-[13.5px] text-amber">
          Orders above ₹{preview.high_value_threshold} need a second yes before they are placed.
        </p>
      )}

      <div className="mt-4 flex gap-2">
        <Button type="button" disabled={busy} onClick={onConfirm} className="h-11 flex-1 text-[15px] font-semibold">
          {preview.requires_high_value_reconfirm ? 'Continue' : `Place order, ₹${preview.pricing.total}`}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={onCancel}
          className="h-11 px-4 text-[15px] hover:bg-surface-hover"
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

/** Five steps, one bar. Labels are left to the text beside it. */
export function OrderProgress({ status }: { status: OrderStatus }) {
  const current = STATUS_STEPS.indexOf(status);
  return (
    <div
      role="img"
      aria-label={`Step ${current + 1} of ${STATUS_STEPS.length}: ${STATUS_TEXT[status]}`}
      className="flex gap-[3px]"
    >
      {STATUS_STEPS.map((step, idx) => (
        <span
          key={step}
          className={`h-[5px] flex-1 ${
            idx > current ? 'bg-border' : status === 'DELIVERED' ? 'bg-veg' : 'bg-primary'
          } ${idx === current && isActiveOrder(status) ? 'live-dot' : ''}`}
        />
      ))}
    </div>
  );
}

export function OrderLiveCard({ order, onCancel }: { order: OrderView; onCancel?: (orderId: string) => void }) {
  const active = isActiveOrder(order.status);
  return (
    <div className="border-t border-ink pt-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-[16px] font-semibold">{order.restaurant_name}</p>
        <p className="shrink-0 text-[15px] font-medium">₹{order.pricing.total}</p>
      </div>
      <p className="mt-0.5 text-[14px]">
        <span
          className={`font-medium ${
            order.status === 'CANCELLED' ? 'text-danger' : active ? 'text-primary' : 'text-veg'
          }`}
        >
          {STATUS_TEXT[order.status]}
        </span>
        {active && <span className="text-ink-muted">, about {order.remaining_eta_minutes} min left</span>}
      </p>
      {active && (
        <div className="mt-3">
          <OrderProgress status={order.status} />
        </div>
      )}
      <div className="mt-2 flex items-baseline justify-between gap-3 text-[13px] text-ink-subtle">
        <span className="min-w-0 truncate">
          {active ? (order.events[order.events.length - 1]?.note ?? '') : order.items.map((i) => i.name).join(', ')}
        </span>
        {order.can_cancel && onCancel && (
          <button
            type="button"
            onClick={() => onCancel(order.id)}
            className="min-h-8 shrink-0 font-medium text-danger underline-offset-3 hover:underline"
          >
            Cancel order
          </button>
        )}
      </div>
    </div>
  );
}
