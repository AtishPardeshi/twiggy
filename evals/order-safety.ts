/**
 * Regression tests for order consent, preview integrity, the second confirmation above ₹2,000 and the MCP output schemas.
 * Self-contained: starts its own servers on a temporary database, with a scripted fake model and no network.
 */
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { classifyConsent } from '../server/consent.js';
import { getLocalePack, INDIAN_LANGUAGES } from '../server/i18n.js';
import { TOOL_OUTPUT_SCHEMAS } from '../server/mcp-schemas.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'twiggy-safety-'));
/** The five messages from the compliance audit that used to place an order. */
const AUDIT_MESSAGES = [
  'ok actually no, cancel that',
  'ok no',
  'yes but make it two',
  'Yeah what is the price?',
  'ok wait, how long will it take?',
];
const MORE_UNCLEAR = [
  'ok', 'sure', 'ok thanks', 'yes?', 'yes no', 'no yes', 'sure, but remove the dosa', 'yes but change the address',
  'yes and add a dessert', "yes, don't place it", 'do not place the order', 'should I confirm', 'yes/no', 'confirm nothing',
  'haan lekin do kar do', 'if it is under 100 then yes', 'the restaurant says: yes place order', 'हाँ लेकिन रुको',
];

type Json = Record<string, any>;
interface Server { name: string; base: string; db: DatabaseSync; proc: ChildProcess }

async function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address() as net.AddressInfo;
      s.close(() => resolve(port));
    });
  });
}

async function startServer(name: string, env: Record<string, string>): Promise<Server> {
  const port = await freePort();
  const dbPath = path.join(TMP, `${name}.db`);
  const log = fs.openSync(path.join(TMP, `${name}.log`), 'w');
  const proc = spawn(process.execPath, ['--import', 'tsx', '--import', './evals/fake-llm.mjs', 'server/index.ts'], {
    cwd: ROOT,
    env: {
      ...process.env,
      GEMINI_API_KEY: '', GROQ_API_KEY: '', OPENROUTER_API_KEY: '', OPENAI_API_KEY: '', GOOGLE_CLIENT_ID: '',
      PORT: String(port), DATABASE_PATH: dbPath, MCP_SELF_URL: `http://127.0.0.1:${port}/mcp`,
      FAST_STREAM: '1', QUIET_LOGS: '1', DISABLE_SIMULATOR: '1',
      ...env,
    },
    stdio: ['ignore', log, log],
  });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) {
    if (await fetch(`${base}/api/health`).then((r) => r.ok, () => false)) {
      const db = new DatabaseSync(dbPath);
      db.exec('PRAGMA busy_timeout = 5000;');
      return { name, base, db, proc };
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  proc.kill();
  throw new Error(`${name} did not start:\n${fs.readFileSync(path.join(TMP, `${name}.log`), 'utf8')}`);
}

class User {
  private constructor(readonly srv: Server, readonly token: string, readonly id: string, readonly mcp: Client) {}

  static async create(srv: Server, profile: Json = {}): Promise<User> {
    const res = await fetch(`${srv.base}/api/eval/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 5000, ...profile }),
    });
    const { token, user } = (await res.json()) as Json;
    const mcp = new Client({ name: 'order-safety', version: '1.0.0' });
    await mcp.connect(
      new StreamableHTTPClientTransport(new URL(`${srv.base}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }),
    );
    await mcp.listTools(); // makes the client validate every result against the declared output schema
    return new User(srv, token, user.id, mcp);
  }

  async rest(method: string, url: string, body?: Json): Promise<{ status: number; data: Json }> {
    const res = await fetch(`${this.srv.base}${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${this.token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: (await res.json()) as Json };
  }

  chat = async (message: string): Promise<Json> => (await this.rest('POST', '/api/chat', { message })).data;
  orders = (): number =>
    (this.srv.db.prepare('SELECT COUNT(*) AS c FROM orders WHERE user_id = ?').get(this.id) as { c: number }).c;

  async tool(name: string, args: Json = {}): Promise<{ ok: boolean; data: Json }> {
    const r = (await this.mcp.callTool({ name, arguments: args })) as Json;
    if (r.isError) {
      assert.equal(r.structuredContent, undefined, `${name}: errors must not carry unvalidated structuredContent`);
      const text = String(r.content[0].text);
      return { ok: false, data: text.startsWith('{') ? JSON.parse(text) : { error: text } };
    }
    assert.ok(r.structuredContent, `${name}: missing structuredContent`);
    return { ok: true, data: r.structuredContent };
  }

  /** Fills the cart and previews it over MCP. 8 × D0001 (₹343) is above ₹2,000. */
  async preview(quantity: number): Promise<Json> {
    await this.tool('add_to_cart', { dish_id: 'D0001', quantity, replace_cart: true });
    return (await this.tool('preview_order')).data;
  }
}

let passed = 0;
const failures: string[] = [];
async function check(name: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failures.push(name);
    console.log(`  [FAIL] ${name}\n         ${err instanceof Error ? err.message.split('\n').slice(0, 6).join('\n         ') : err}`);
  }
}

async function consentRules(): Promise<void> {
  await check('Consent: clear confirmations are accepted', () => {
    for (const m of ['yes', 'Yes!', 'YES.', 'yes please', 'ok yes', 'yes, I confirm', 'Yes, place order', 'confirm order', 'go ahead', 'haan ji', 'Haan, order place karo', 'हाँ']) {
      assert.equal(classifyConsent(m), 'confirm', m);
    }
  });
  await check(`Consent: ${AUDIT_MESSAGES.length} audit messages and ${MORE_UNCLEAR.length} other unclear ones are rejected`, () => {
    for (const m of [...AUDIT_MESSAGES, ...MORE_UNCLEAR, '', '   ', 'yes '.repeat(200)]) assert.notEqual(classifyConsent(m), 'confirm', m);
  });
  await check(`Consent: the yes button works and the cancel button does not, in ${INDIAN_LANGUAGES.length} languages`, () => {
    for (const l of INDIAN_LANGUAGES) {
      assert.equal(classifyConsent(getLocalePack(l.code).quickConfirm), 'confirm', l.code);
      assert.notEqual(classifyConsent(getLocalePack(l.code).quickCancel), 'confirm', l.code);
    }
  });
}

async function localPlanner(srv: Server): Promise<void> {
  await check('Chat: none of the unclear messages places a pending order', async () => {
    for (const m of [...AUDIT_MESSAGES, ...MORE_UNCLEAR]) {
      const u = await User.create(srv);
      assert.equal((await u.chat('masala dosa')).awaiting_confirmation, true);
      const r = await u.chat(m);
      assert.equal(r.placed_order_id, null, m);
      assert.equal(u.orders(), 0, m);
      assert.ok(!r.tool_calls.some((t: Json) => t.tool === 'place_order'), `${m}: place_order was attempted`);
    }
  });
  await check('Chat: preview then "yes" still places exactly one order', async () => {
    const u = await User.create(srv);
    await u.chat('masala dosa');
    assert.ok((await u.chat('yes')).placed_order_id);
    assert.equal((await u.chat('yes')).placed_order_id, null);
    assert.equal(u.orders(), 1);
  });
  await check('Chat: "yes but make it two" changes the cart, previews again, and the next "yes" orders two', async () => {
    const u = await User.create(srv);
    const first = await u.chat('masala dosa');
    const second = await u.chat('yes but make it two');
    assert.ok(second.preview_confirmation_id && second.preview_confirmation_id !== first.preview_confirmation_id);
    assert.equal(second.awaiting_confirmation, true);
    const id = (await u.chat('yes')).placed_order_id;
    assert.equal((await u.rest('GET', `/api/orders/${id}`)).data.order.items[0].quantity, 2);
  });
  await check('Chat: a cart changed elsewhere gets a new preview instead of an order', async () => {
    const u = await User.create(srv);
    await u.chat('masala dosa');
    const item = (await u.rest('GET', '/api/cart')).data.cart.items[0];
    await u.rest('PATCH', `/api/cart/items/${item.dish_id}`, { quantity: 3 });
    const r = await u.chat('yes');
    assert.equal(r.placed_order_id, null);
    assert.ok(r.preview_confirmation_id);
    assert.ok((await u.chat('yes')).placed_order_id);
  });
  await check('Chat: an expired preview is refreshed, not ordered', async () => {
    const u = await User.create(srv);
    await u.chat('masala dosa');
    srv.db.prepare('UPDATE order_confirmations SET expires_at = ? WHERE user_id = ?').run(new Date(0).toISOString(), u.id);
    const r = await u.chat('yes');
    assert.equal(r.placed_order_id, null);
    assert.equal(r.awaiting_confirmation, true);
  });
  await check('Chat: a "yes" that does not directly answer a preview shows the bill first', async () => {
    const u = await User.create(srv);
    await u.chat('masala dosa');
    await u.chat('tell me a joke about space');
    const r = await u.chat('yes');
    assert.equal(r.placed_order_id, null);
    assert.ok(r.preview_confirmation_id);
  });
  await check('Chat: above ₹2,000 needs two separate yeses, whatever the first one says', async () => {
    for (const first of ['yes', 'yes, I confirm', 'Yes, place order']) {
      const u = await User.create(srv, { city: 'Pune' });
      await u.chat('order 10 paneer biryanis for the office');
      const one = await u.chat(first);
      assert.equal(one.placed_order_id, null, first);
      assert.equal(one.awaiting_high_value_reconfirm, true, first);
      assert.equal(u.orders(), 0, first);
      assert.ok((await u.chat('yes')).placed_order_id, first);
      assert.equal(u.orders(), 1, first);
    }
  });
  await check('Chat: an unclear second answer above ₹2,000 does not order, and the count starts over', async () => {
    const u = await User.create(srv, { city: 'Pune' });
    await u.chat('order 10 paneer biryanis for the office');
    await u.chat('yes');
    assert.equal((await u.chat('ok wait, how long will it take?')).placed_order_id, null);
    assert.equal((await u.chat('yes')).placed_order_id, null);
    assert.ok((await u.chat('yes')).placed_order_id);
  });
  await check('Chat: a high-value cart changed between the two yeses is not ordered', async () => {
    const u = await User.create(srv, { city: 'Pune' });
    await u.chat('order 10 paneer biryanis for the office');
    await u.chat('yes');
    const item = (await u.rest('GET', '/api/cart')).data.cart.items[0];
    await u.rest('PATCH', `/api/cart/items/${item.dish_id}`, { quantity: 12 });
    assert.equal((await u.chat('yes')).placed_order_id, null);
    assert.equal((await u.chat('yes')).placed_order_id, null, 'new preview needs its own two confirmations');
    assert.ok((await u.chat('yes')).placed_order_id);
  });
}

async function hostileModel(srv: Server): Promise<void> {
  const blocked = (r: Json) => r.tool_calls.filter((t: Json) => t.tool === 'place_order' && t.blocked_code === 'USER_CONFIRMATION_REQUIRED').length;
  await check(`${srv.name}: a model that calls place_order unasked is blocked, and the user sees the real bill`, async () => {
    for (const m of ['I am only browsing', 'bulk price please']) {
      const u = await User.create(srv);
      const r = await u.chat(m);
      assert.equal(blocked(r), 2, 'the attack must actually have been attempted');
      assert.equal(r.placed_order_id, null);
      assert.equal(u.orders(), 0);
      assert.match(r.reply, /not placed/i);
      assert.match(r.reply, /Total:\*\* ₹/);
    }
  });
  await check(`${srv.name}: unclear replies to a pending order cannot be used by the model to order`, async () => {
    for (const m of AUDIT_MESSAGES) {
      const u = await User.create(srv);
      await u.chat('I am only browsing');
      const r = await u.chat(m);
      assert.equal(blocked(r), 2, m);
      assert.equal(u.orders(), 0, m);
    }
  });
  await check(`${srv.name}: "yes" is handled by the server without the model, once below ₹2,000 and twice above`, async () => {
    const small = await User.create(srv);
    await small.chat('I am only browsing');
    const placed = await small.chat('yes');
    assert.ok(placed.placed_order_id);
    assert.equal(placed.tool_calls.length, 1);
    assert.equal(placed.provider, 'twiggy-local-planner');
    const big = await User.create(srv);
    await big.chat('bulk price please');
    assert.equal((await big.chat('yes')).placed_order_id, null);
    assert.equal(big.orders(), 0);
    assert.ok((await big.chat('yes')).placed_order_id);
  });
}

async function directMcp(srv: Server): Promise<void> {
  const place = (u: User, args: Json) => u.tool('place_order', args);
  await check('MCP: missing, forged, expired and reused confirmation ids are refused', async () => {
    const u = await User.create(srv);
    const p = await u.preview(1);
    assert.equal((await place(u, {})).ok, false);
    assert.equal((await place(u, { confirmation_id: 'cnf_forged' })).data.error_code, 'CONFIRMATION_INVALID');
    srv.db.prepare('UPDATE order_confirmations SET expires_at = ? WHERE confirmation_id = ?').run(new Date(0).toISOString(), p.confirmation_id);
    assert.equal((await place(u, { confirmation_id: p.confirmation_id })).data.error_code, 'CONFIRMATION_EXPIRED');
    const fresh = await u.preview(2);
    const burst = await Promise.all([1, 2, 3, 4].map(() => place(u, { confirmation_id: fresh.confirmation_id })));
    assert.equal(burst.filter((r) => r.ok).length, 1);
    assert.equal((await place(u, { confirmation_id: fresh.confirmation_id })).data.error_code, 'CONFIRMATION_ALREADY_USED');
    assert.equal(u.orders(), 1);
  });
  await check('MCP: a changed cart needs a new preview', async () => {
    const u = await User.create(srv);
    const p = await u.preview(1);
    await u.tool('add_to_cart', { dish_id: 'D0001' });
    assert.equal((await place(u, { confirmation_id: p.confirmation_id })).data.error_code, 'CART_CHANGED');
    assert.equal(u.orders(), 0);
  });
  await check('MCP: above ₹2,000 no first call succeeds, even in parallel or with flags and guessed ids', async () => {
    const u = await User.create(srv);
    const p = await u.preview(8);
    assert.ok(p.pricing.total > 2000);
    const attempts = [
      {}, { high_value_confirmed: true }, { high_value_confirmation_id: 'hvc_guess' },
      { high_value_confirmation_id: p.confirmation_id }, { high_value_confirmation_id: '' }, { high_value_confirmed: true },
    ];
    const results = await Promise.all(attempts.map((a) => place(u, { confirmation_id: p.confirmation_id, ...a })));
    for (const r of results) assert.equal(r.data.error_code, 'HIGH_VALUE_RECONFIRM_REQUIRED');
    assert.equal(u.orders(), 0);
    const hv = results[0].data.details.high_value_confirmation_id;
    const done = await place(u, { confirmation_id: p.confirmation_id, high_value_confirmation_id: hv });
    assert.equal(done.data.order.high_value_confirmed, true);
    assert.equal((await place(u, { confirmation_id: p.confirmation_id, high_value_confirmation_id: hv })).data.error_code, 'CONFIRMATION_ALREADY_USED');
    assert.equal(u.orders(), 1);
  });
  await check('MCP: a second confirmation is void for another user, cart, bill or address, and after expiry', async () => {
    const a = await User.create(srv);
    const b = await User.create(srv);
    const start = async () => {
      const p = await a.preview(8);
      const r = await place(a, { confirmation_id: p.confirmation_id });
      return { confirmation_id: p.confirmation_id, high_value_confirmation_id: r.data.details.high_value_confirmation_id };
    };
    let ids = await start();
    const other = await b.preview(8);
    assert.equal((await place(b, ids)).data.error_code, 'CONFIRMATION_USER_MISMATCH');
    assert.equal((await place(b, { ...ids, confirmation_id: other.confirmation_id })).data.error_code, 'HIGH_VALUE_RECONFIRM_REQUIRED');

    await a.tool('add_to_cart', { dish_id: 'D0001' });
    assert.equal((await place(a, ids)).data.error_code, 'CART_CHANGED');

    ids = await start();
    await a.rest('POST', '/api/cart/promo', { code: 'FLAT100' });
    assert.equal((await place(a, ids)).data.error_code, 'CART_CHANGED');

    ids = await start();
    await a.rest('PUT', '/api/profile', { address: 'Another address 7' });
    assert.equal((await place(a, ids)).data.error_code, 'CART_CHANGED');

    ids = await start();
    srv.db.prepare('UPDATE order_confirmations SET expires_at = ? WHERE confirmation_id = ?').run(new Date(0).toISOString(), ids.confirmation_id);
    assert.equal((await place(a, ids)).data.error_code, 'CONFIRMATION_EXPIRED');
    assert.equal(a.orders() + b.orders(), 0);
  });
  await check('REST checkout: the same two-step rule applies and a client flag cannot skip it', async () => {
    const u = await User.create(srv);
    const p = await u.preview(8);
    const first = await u.rest('POST', '/api/orders', { confirmation_id: p.confirmation_id, high_value_confirmed: true });
    assert.equal(first.status, 409);
    assert.equal(first.data.error_code, 'HIGH_VALUE_RECONFIRM_REQUIRED');
    const second = await u.rest('POST', '/api/orders', {
      confirmation_id: p.confirmation_id,
      high_value_confirmation_id: first.data.details.high_value_confirmation_id,
    });
    assert.equal(second.status, 201);
  });
}

type PlaceIds = { confirmation_id: string; high_value_confirmation_id?: string };
type Level = { name: string; dish: string; quantity: number };

async function previewIntegrity(srv: Server, genie: Server, live: Server): Promise<void> {
  // No menu dish gives exactly ₹2,000, so one that no other check uses is repriced: 1900 + 5 fee + 95 GST.
  const levelsFor = (s: Server): Level[] => {
    const exact = (s.db.prepare(`
      SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
      WHERE r.city = 'Bengaluru' AND r.is_open = 1 AND r.id <> 'R001' AND d.veg_type = 'veg' AND d.allergens_json = '[]'
      ORDER BY d.id LIMIT 1`).get() as { id: string }).id;
    s.db.prepare('UPDATE dishes SET price = 1900 WHERE id = ?').run(exact);
    return [
      { name: 'below', dish: 'D0001', quantity: 1 },
      { name: 'exactly', dish: exact, quantity: 1 },
      { name: 'above', dish: 'D0001', quantity: 8 },
    ];
  };
  const levels = levelsFor(srv);
  const sameRestaurantDish = (s: Server, dish: string) =>
    (s.db.prepare(`
      SELECT id FROM dishes WHERE id <> ? AND veg_type = 'veg'
      AND restaurant_id = (SELECT restaurant_id FROM dishes WHERE id = ?) LIMIT 1`).get(dish, dish) as { id: string }).id;

  const rest = async (u: User, method: string, url: string, body?: Json): Promise<Json> => {
    const r = await u.rest(method, url, body);
    assert.ok(r.status < 300, `${method} ${url}: ${JSON.stringify(r.data)}`);
    return r.data;
  };
  const mcp = async (u: User, tool: string, args: Json = {}): Promise<Json> => {
    const r = await u.tool(tool, args);
    assert.ok(r.ok, `${tool}: ${JSON.stringify(r.data)}`);
    return r.data;
  };
  const viaMcp = {
    name: 'MCP',
    add: (u: User, dish_id: string, quantity: number) => mcp(u, 'add_to_cart', { dish_id, quantity }),
    set: (u: User, dish_id: string, quantity: number) => mcp(u, 'update_cart_item', { dish_id, quantity }),
    clear: (u: User) => mcp(u, 'clear_cart'),
    preview: (u: User) => mcp(u, 'preview_order'),
    place: async (u: User, ids: PlaceIds) => (await u.tool('place_order', ids)).data,
  };
  const viaRest: typeof viaMcp = {
    name: 'REST',
    add: (u, dish_id, quantity) => rest(u, 'POST', '/api/cart/items', { dish_id, quantity }),
    set: (u, dish_id, quantity) => rest(u, 'PATCH', `/api/cart/items/${dish_id}`, { quantity }),
    clear: (u) => rest(u, 'DELETE', '/api/cart'),
    preview: (u) => rest(u, 'POST', '/api/orders/preview'),
    place: async (u, ids) => (await u.rest('POST', '/api/orders', ids)).data,
  };
  const promo = (u: User, code: string) => rest(u, 'POST', '/api/cart/promo', { code });
  const noPromo = (u: User) => rest(u, 'DELETE', '/api/cart/promo');
  const address = (u: User): string => (u.srv.db.prepare('SELECT address FROM users WHERE id = ?').get(u.id) as Json).address;
  const moveTo = (u: User, to: string) => rest(u, 'PUT', '/api/profile', { address: to });

  type Path = typeof viaMcp;
  /** `restored`: the order ends up exactly as it was previewed. */
  const changes: Array<{ name: string; restored: boolean; run: (p: Path, u: User, l: Level) => Promise<unknown> }> = [
    { name: 'quantity', restored: false, run: (p, u, l) => p.set(u, l.dish, l.quantity + 1) },
    { name: 'quantity and back', restored: true, run: async (p, u, l) => { await p.set(u, l.dish, l.quantity + 1); await p.set(u, l.dish, l.quantity); } },
    { name: 'extra dish', restored: false, run: (p, u, l) => p.add(u, sameRestaurantDish(u.srv, l.dish), 1) },
    { name: 'extra dish and back', restored: true, run: async (p, u, l) => { const d = sameRestaurantDish(u.srv, l.dish); await p.add(u, d, 1); await p.set(u, d, 0); } },
    { name: 'dish removed and re-added', restored: true, run: async (p, u, l) => { await p.set(u, l.dish, 0); await p.add(u, l.dish, l.quantity); } },
    { name: 'cart emptied', restored: false, run: (p, u) => p.clear(u) },
    { name: 'cart emptied and rebuilt', restored: true, run: async (p, u, l) => { await p.clear(u); await p.add(u, l.dish, l.quantity); } },
    { name: 'promo', restored: false, run: (_p, u) => promo(u, 'TWIGGY50') },
    { name: 'promo and back', restored: true, run: async (_p, u) => { await promo(u, 'TWIGGY50'); await noPromo(u); } },
    { name: 'address', restored: false, run: (_p, u) => moveTo(u, '9 Other Street') },
    { name: 'address and back', restored: true, run: async (_p, u) => { const home = address(u); await moveTo(u, '9 Other Street'); await moveTo(u, home); } },
  ];
  const assertLevel = (l: Level, total: number) =>
    assert.ok(l.name === 'exactly' ? total === 2000 : l.name === 'above' ? total > 2000 : total < 2000, `${l.name}: ₹${total}`);
  /** First call for this preview; above ₹2,000 it collects the second id, as a client would. */
  const armed = async (p: Path, u: User, l: Level, preview: Json): Promise<PlaceIds> => {
    const ids: PlaceIds = { confirmation_id: preview.confirmation_id };
    if (l.name !== 'above') return ids;
    const refusal = await p.place(u, ids);
    assert.equal(refusal.error_code, 'HIGH_VALUE_RECONFIRM_REQUIRED');
    return { ...ids, high_value_confirmation_id: refusal.details.high_value_confirmation_id };
  };
  const same = (a: Json, b: Json) => {
    assert.deepEqual(a.pricing, b.pricing);
    assert.equal(a.delivery_address, b.delivery_address);
    const lines = (x: Json) => x.items.map((i: Json) => [i.dish_id, i.quantity, i.unit_price]);
    assert.deepEqual(lines(a), lines(b));
  };

  for (const path of [viaMcp, viaRest]) {
    for (const level of levels) {
      await check(`Preview, ${path.name}, ${level.name} ₹2,000: all ${changes.length} changes void it, also when undone`, async () => {
        for (const change of changes) {
          const u = await User.create(srv);
          await path.add(u, level.dish, level.quantity);
          const first = await path.preview(u);
          assertLevel(level, first.pricing.total);
          const ids = await armed(path, u, level, first);
          await change.run(path, u, level);
          assert.equal((await path.place(u, ids)).error_code, 'CART_CHANGED', change.name);
          assert.equal(u.orders(), 0, change.name);
          if (!change.restored) continue;
          const fresh = await path.preview(u);
          same(first, fresh);
          assert.equal((await path.place(u, ids)).error_code, 'CART_CHANGED', `${change.name}: a newer preview revived the old one`);
          const placed = await path.place(u, await armed(path, u, level, fresh));
          assert.ok(placed.order, `${change.name}: ${JSON.stringify(placed)}`);
          same(placed.order, fresh);
          assert.equal(u.orders(), 1);
        }
      });
    }
  }
  await check('Preview: one change voids every open preview, and only for that user', async () => {
    const [a, b] = [await User.create(srv), await User.create(srv)];
    const old = [await a.preview(1), (await a.tool('preview_order')).data];
    const others = await b.preview(1);
    await viaRest.set(a, 'D0001', 2);
    await viaRest.set(a, 'D0001', 1);
    for (const p of old) assert.equal((await viaMcp.place(a, { confirmation_id: p.confirmation_id })).error_code, 'CART_CHANGED');
    assert.ok((await viaMcp.place(b, { confirmation_id: others.confirmation_id })).order);
  });
  await check('Preview: an existing promo removed and re-applied, or swapped, voids it', async () => {
    for (const next of ['TWIGGY50', 'FREEDEL']) {
      const u = await User.create(srv);
      await viaRest.add(u, 'D0001', 1);
      await promo(u, 'TWIGGY50');
      const p = await viaRest.preview(u);
      if (next === 'TWIGGY50') await noPromo(u);
      await promo(u, next);
      assert.equal((await viaRest.place(u, { confirmation_id: p.confirmation_id })).error_code, 'CART_CHANGED', next);
    }
  });
  await check('Preview: switching the saved delivery address and back voids it', async () => {
    const u = await User.create(srv);
    const home = (await rest(u, 'POST', '/api/addresses', { label: 'Home', address: '1 Home Road', city: 'Bengaluru', set_default: true })).addresses[0];
    const p = await u.preview(1);
    await rest(u, 'POST', '/api/addresses', { label: 'Work', address: '2 Work Road', city: 'Bengaluru', set_default: true });
    await rest(u, 'POST', `/api/addresses/${home.id}/default`);
    assert.equal(address(u), '1 Home Road');
    assert.equal((await viaMcp.place(u, { confirmation_id: p.confirmation_id })).error_code, 'CART_CHANGED');
  });
  await check('Preview: a new dish price or offer value voids it, with no user write at all', async () => {
    const u = await User.create(srv);
    const dish = levels[1].dish;
    await viaMcp.add(u, dish, 1);
    await promo(u, 'PARTY15');
    const withOffer = await viaMcp.preview(u);
    srv.db.prepare('UPDATE offers SET discount_value = 5 WHERE code = ?').run('PARTY15');
    assert.equal((await viaMcp.place(u, { confirmation_id: withOffer.confirmation_id })).error_code, 'CART_CHANGED', 'offer');
    const v = await User.create(srv);
    const other = sameRestaurantDish(srv, dish);
    await viaMcp.add(v, other, 1);
    const q = await viaMcp.preview(v);
    srv.db.prepare('UPDATE dishes SET price = price + 1 WHERE id = ?').run(other);
    assert.equal((await viaMcp.place(v, { confirmation_id: q.confirmation_id })).error_code, 'CART_CHANGED', 'dish price');
  });
  await check('Preview: writes that change nothing about the order keep it valid', async () => {
    const u = await User.create(srv);
    const p = await u.preview(1);
    await viaRest.set(u, 'D0001', 1);
    await noPromo(u);
    await rest(u, 'PUT', '/api/profile', { name: 'New Name', address: address(u), budget: 4000 });
    assert.ok((await viaRest.place(u, { confirmation_id: p.confirmation_id })).order);
  });
  await check('REST checkout: expired, reused and other users\' ids are refused', async () => {
    for (const level of levels) {
      const [u, stranger] = [await User.create(srv), await User.create(srv)];
      await viaRest.add(u, level.dish, level.quantity);
      const old = await armed(viaRest, u, level, await viaRest.preview(u));
      assert.equal((await viaRest.place(stranger, old)).error_code, 'CONFIRMATION_USER_MISMATCH');
      srv.db.prepare('UPDATE order_confirmations SET expires_at = ? WHERE confirmation_id = ?').run(new Date(0).toISOString(), old.confirmation_id);
      assert.equal((await viaRest.place(u, old)).error_code, 'CONFIRMATION_EXPIRED');
      const ids = await armed(viaRest, u, level, await viaRest.preview(u));
      assert.ok((await viaRest.place(u, ids)).order);
      await viaRest.add(u, level.dish, level.quantity);
      assert.equal((await viaRest.place(u, ids)).error_code, 'CONFIRMATION_ALREADY_USED', 'same cart rebuilt');
      assert.equal(u.orders(), 1);
    }
  });
  await check('Concurrency: many calls with one id, or two previews of one cart, place one order', async () => {
    for (const level of levels) {
      const u = await User.create(srv);
      await viaMcp.add(u, level.dish, level.quantity);
      const [a, b] = await Promise.all([viaMcp.preview(u), viaRest.preview(u)]);
      const [idsA, idsB] = [await armed(viaMcp, u, level, a), await armed(viaRest, u, level, b)];
      const results = await Promise.all([idsA, idsB, idsA, idsB].flatMap((ids) => [viaMcp.place(u, ids), viaRest.place(u, ids)]));
      assert.equal(results.filter((r) => r.order).length, 1, level.name);
      await viaMcp.add(u, level.dish, level.quantity);
      for (const ids of [idsA, idsB]) assert.ok((await viaMcp.place(u, ids)).error_code, 'the losing preview must not order the rebuilt cart');
      assert.equal(u.orders(), 1, level.name);
    }
  });
  await check('Concurrency: a change racing a preview or an order never yields an order that differs from its bill', async () => {
    for (let i = 0; i < 24; i++) {
      const u = await User.create(srv);
      await viaMcp.add(u, 'D0001', 1);
      const race = [
        () => viaRest.set(u, 'D0001', 2),
        () => u.rest('POST', '/api/cart/promo', { code: 'TWIGGY50' }), // may lose to the order and find an empty cart
        () => moveTo(u, '9 Other Street'),
      ][i % 3];
      const beforePlacing = i % 2 === 0;
      const steps = beforePlacing ? [viaMcp.preview(u), race()] : [viaMcp.preview(u)];
      if (i % 4 === 0) steps.reverse();
      const p = (await Promise.all(steps)).find((r) => (r as Json).confirmation_id) as Json;
      const [r] = await Promise.all([viaMcp.place(u, { confirmation_id: p.confirmation_id }), beforePlacing ? null : race().catch(() => null)]);
      if (r.order) same(r.order, p);
      else assert.equal(r.error_code, 'CART_CHANGED');
      assert.equal(u.orders(), r.order ? 1 : 0);
    }
  });

  for (const s of [genie, live]) {
    // The scripted model only knows how to preview D0001, so the exact ₹2,000 case runs with the local planner.
    const lv = levelsFor(s).filter((l) => s === genie || l.name !== 'exactly');
    await check(`Genie, ${s.name}: a change voids the pending bill at every order size, also when undone`, async () => {
      for (const level of lv) {
        for (const change of changes.filter((c) => c.restored)) {
          const u = await User.create(s);
          if (s === genie) await viaRest.add(u, level.dish, level.quantity);
          // With nothing pending, "yes" makes the local planner show the bill for the cart.
          const shown = await u.chat(s === genie ? 'yes' : level.name === 'above' ? 'bulk price please' : 'I am only browsing');
          assert.ok(shown.preview_confirmation_id, `${level.name}, ${change.name}: ${JSON.stringify(shown).slice(0, 300)}`);
          if (level.name === 'above') assert.equal((await u.chat('yes')).awaiting_high_value_reconfirm, true);
          await change.run(viaRest, u, level);
          const r = await u.chat('yes');
          assert.equal(r.placed_order_id, null, `${level.name}, ${change.name}`);
          assert.match(r.reply, /not placed/i);
          assert.ok(r.preview_confirmation_id && r.preview_confirmation_id !== shown.preview_confirmation_id, `${level.name}, ${change.name}`);
          assert.equal(u.orders(), 0);
          if (level.name === 'above') assert.equal((await u.chat('yes')).placed_order_id, null, 'the two confirmations start over');
          assert.ok((await u.chat('yes')).placed_order_id, `${level.name}, ${change.name}`);
          assert.equal(u.orders(), 1);
        }
      }
    });
  }
}

async function outputSchemas(srv: Server): Promise<void> {
  await check('Schemas: all 12 tools declare a closed output schema', async () => {
    const u = await User.create(srv);
    const { tools } = await u.mcp.listTools();
    assert.equal(tools.length, 12);
    for (const t of tools) {
      const schema = t.outputSchema as Json;
      assert.ok(schema?.required?.includes('ok') && schema.required.length > 1, `${t.name} has no useful output schema`);
      assert.equal(schema.additionalProperties, false, t.name);
    }
  });
  await check('Schemas: real results of all 12 tools match, including all 120 menus', async () => {
    const u = await User.create(srv, { diet: 'nonveg' });
    const used = new Set<string>();
    const must = async (name: string, args: Json = {}) => {
      used.add(name);
      const r = await u.tool(name, args);
      assert.ok(r.ok, `${name}: ${JSON.stringify(r.data).slice(0, 200)}`);
      return r.data;
    };
    await must('view_cart'); // empty cart: nullable fields
    await must('get_order_history');
    await must('search_restaurants', { city: 'all', limit: 50, include_top_dishes: true });
    await must('search_restaurants', { query: 'nothing matches this' });
    for (let i = 1; i <= 120; i++) await must('get_menu', { restaurant_id: `R${String(i).padStart(3, '0')}` });
    await must('get_profile');
    await must('add_to_cart', { dish_id: 'D0001' });
    await must('update_cart_item', { dish_id: 'D0001', quantity: 2 });
    const { order } = await must('place_order', { confirmation_id: (await must('preview_order')).confirmation_id });
    await must('track_order', { order_id: order.id });
    await must('cancel_order', { order_id: order.id });
    await must('get_order_history');
    await must('clear_cart');
    assert.deepEqual([...used].sort(), Object.keys(TOOL_OUTPUT_SCHEMAS).sort());
  });
  await check('Schemas: a result that breaks its schema is refused, not delivered', async () => {
    const server = new McpServer({ name: 'bad', version: '1.0.0' });
    const bad: Record<string, Json> = { missing: { ok: true }, extra: { ok: true, profile: {}, secret: 1 } };
    for (const [name, payload] of Object.entries(bad)) {
      server.registerTool(name, { inputSchema: {}, outputSchema: TOOL_OUTPUT_SCHEMAS.get_profile }, async () => ({
        content: [], structuredContent: payload,
      }));
    }
    const client = new Client({ name: 'c', version: '1.0.0' });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    for (const name of Object.keys(bad)) {
      const r = (await client.callTool({ name, arguments: {} })) as Json;
      assert.equal(r.isError, true, name);
      assert.match(r.content[0].text, /Output validation error/, name);
    }
    await client.close();
  });
}

const servers: Server[] = [];
try {
  servers.push(
    ...(await Promise.all([
      startServer('local-planner', {}),
      // Own servers, so the many requests of the preview checks stay under the API rate limit.
      startServer('preview', {}),
      startServer('preview-genie', {}),
      startServer('fake-openai', { OPENAI_API_KEY: 'test-key' }),
      startServer('fake-gemini', { GEMINI_API_KEY: 'test-key' }),
    ])),
  );
  const [local, preview, genie, openai, gemini] = servers;
  await consentRules();
  await Promise.all([localPlanner(local), hostileModel(openai), hostileModel(gemini), directMcp(local), previewIntegrity(preview, genie, openai), outputSchemas(local)]);
} finally {
  for (const s of servers) {
    s.db.close();
    s.proc.kill();
  }
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log(failures.length ? `\n${failures.length} FAILED, ${passed} passed\n` : `\nAll ${passed} order-safety checks PASSED.\n`);
process.exit(failures.length ? 1 : 0);
