import { getDb } from './db.js';
import { ORDER_LIFECYCLE, type OrderStatus } from './types.js';
import { hydrateOrderRow, orderEvents } from './commerce.js';

const NEXT_NOTE: Record<OrderStatus, string> = {
  PLACED: 'Order placed. Waiting for restaurant confirmation.',
  ACCEPTED: 'Restaurant accepted your order and queued it in the kitchen.',
  PREPARING: 'Chef is freshly preparing your dishes.',
  OUT_FOR_DELIVERY: 'Delivery partner picked up your order and is on the way!',
  DELIVERED: 'Delivered to your doorstep. Enjoy your meal!',
  CANCELLED: 'Order cancelled.',
};

let timer: NodeJS.Timeout | null = null;

export function tickOrderSimulator(): number {
  const tickMs = Number(process.env.SIMULATOR_TICK_MS || 4500);
  const db = getDb();
  const activeRows = db
    .prepare(`
      SELECT * FROM orders
      WHERE status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY')
    `)
    .all();

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let advanced = 0;

  for (const row of activeRows) {
    const updatedMs = Number(row.status_updated_at_ms || 0);
    if (nowMs - updatedMs < tickMs) continue;

    const currentStatus = String(row.status) as OrderStatus;
    const idx = ORDER_LIFECYCLE.indexOf(currentStatus);
    if (idx < 0 || idx >= ORDER_LIFECYCLE.length - 1) continue;

    const nextStatus = ORDER_LIFECYCLE[idx + 1];
    const orderId = String(row.id);

    const moved = db.prepare(`
      UPDATE orders
      SET status = ?, updated_at = ?, status_updated_at_ms = ?
      WHERE id = ? AND status = ?
    `).run(nextStatus, nowIso, nowMs, orderId, currentStatus).changes;
    if (!moved) continue; // cancelled in the meantime

    db.prepare(`
      INSERT INTO order_events (order_id, status, note, timestamp)
      VALUES (?, ?, ?, ?)
    `).run(orderId, nextStatus, NEXT_NOTE[nextStatus], nowIso);

    const freshRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (freshRow) {
      const order = hydrateOrderRow(freshRow);
      orderEvents.emit('order_update', order);
      orderEvents.emit(`order:${order.id}`, order);
      orderEvents.emit(`user:${order.user_id}`, order);
    }
    advanced++;
  }
  return advanced;
}

export function startOrderSimulator(): void {
  if (process.env.DISABLE_SIMULATOR === '1') return;
  if (timer) return;
  timer = setInterval(() => {
    try {
      tickOrderSimulator();
    } catch (err) {
      console.error('[simulator] error:', err);
    }
  }, 2000);
  timer.unref();
}

export function stopOrderSimulator(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
