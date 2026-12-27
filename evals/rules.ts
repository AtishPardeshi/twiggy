/**
 * Regression tests for the commerce rules, Genie's dish and cart handling, sessions and request limits.
 * Self-contained: starts its own servers on temporary databases, with a scripted fake model and no network.
 */
import assert from 'node:assert/strict';
import { parseCartEdits, parseDeclaredAllergens, parseMaxEta, parseMaxTotal } from '../server/order-request.js';
import { estimateCostUsd } from '../server/llm-pricing.js';
import { check, finish, startServer, User, type Json, type Server } from './harness.js';

const cartOf = async (u: User): Promise<Json> => (await u.rest('GET', '/api/cart')).data.cart;
const lines = async (u: User): Promise<string[]> => (await cartOf(u)).items.map((i: Json) => `${i.quantity}x ${i.name}`);
const post = (srv: Server, url: string, body: Json, headers: Record<string, string> = {}) =>
  fetch(`${srv.base}${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

/** An open restaurant in this city with a dish of each name, and those dishes. */
function restaurantWith(srv: Server, city: string, ...names: string[]): { id: string; dishes: Json[] } {
  const rows = srv.db.prepare('SELECT id FROM restaurants WHERE city = ? AND is_open = 1').all(city) as Json[];
  for (const { id } of rows) {
    const dishes = names.map((n) => srv.db.prepare('SELECT * FROM dishes WHERE restaurant_id = ? AND name LIKE ? ORDER BY LENGTH(name)').get(id, `%${n}%`) as Json);
    if (dishes.every(Boolean)) return { id, dishes };
  }
  throw new Error(`no open restaurant in ${city} with ${names.join(' and ')}`);
}

async function parsing(): Promise<void> {
  await check('Parsing: allergens in lists, both word orders, and "nuts" as peanut plus tree nut', () => {
    const cases: Array<[string, string[], string[]]> = [
      ['no peanuts, I am vegetarian', ['peanut'], []],
      ['no eggs or milk please', ['dairy', 'egg'], []],
      ['I am allergic to nuts', ['peanut', 'tree_nut'], []],
      ['allergic to tree nuts and sesame', ['tree_nut'], ['sesame']],
      ['gluten-free food', ['gluten'], []],
      ['I have a peanut allergy', ['peanut'], []],
      ['I have a mustard allergy', [], ['mustard']],
      ['I am allergic to dragonfruit', [], ['dragonfruit']],
      ['seafood allergy', ['shellfish'], ['fish']],
      ['without onion', [], ['onion']],
      ['no problem, free delivery', [], []],
    ];
    for (const [text, allergens, unknown] of cases) {
      const r = parseDeclaredAllergens(text);
      assert.deepEqual([[...r.allergens].sort(), r.unknown], [allergens, unknown], text);
    }
    assert.ok(!/egg/.test(parseDeclaredAllergens('add dosa, no eggs').rest), 'an avoided food is not a requested one');
  });
  await check('Parsing: several dishes, quantities, removals and corrections in one message', () => {
    const shape = (text: string) => parseCartEdits(text).map((e) => [e.op, ...e.items.map((i) => `${i.quantity ?? '-'} ${i.label}`), ...(e.quantity ? [e.quantity] : [])]);
    assert.deepEqual(shape('Add one dosa and two idli sambar.'), [['add', '1 dosa', '2 idli sambar']]);
    assert.deepEqual(shape('Add dessert too.'), [['add', '- dessert']]);
    assert.deepEqual(shape('Remove the dosa.'), [['remove', '- dosa']]);
    assert.deepEqual(shape('Make that two.'), [['set', 2]]);
    assert.deepEqual(shape('remove the dosa and add 3 vada pav'), [['remove', '- dosa'], ['add', '3 vada pav']]);
    assert.deepEqual(shape('chicken biryani for two'), [['add', '2 chicken biryani']]);
    assert.deepEqual(shape('order from Dosa Junction 7'), [], 'a restaurant name is not a dish');
    assert.deepEqual(shape('change my address to 5 MG Road'), []);
  });
  await check('Parsing: money and minutes are not confused', () => {
    assert.deepEqual([parseMaxTotal('under 30 minutes'), parseMaxEta('under 30 minutes')], [null, 30]);
    assert.deepEqual([parseMaxTotal('under ₹1,500 in 40 min'), parseMaxEta('under ₹1,500 in 40 min')], [1500, 40]);
    assert.equal(parseMaxTotal('300 rupees tak'), 300);
  });
  await check('Cost: known prices are applied, an unknown model has no cost instead of a wrong one', () => {
    assert.equal(estimateCostUsd('groq', 'openai/gpt-oss-120b', { input: 1e6, cachedInput: 0, output: 1e6 })!.toFixed(2), '1.04');
    assert.equal(estimateCostUsd('groq', 'some-new-model', { input: 1e6, cachedInput: 0, output: 1e6 }), null);
  });
}

async function genieDishes(srv: Server): Promise<void> {
  await check('Genie: two dishes with quantities, then remove one and change the other', async () => {
    const u = await User.create(srv, { diet: 'nonveg' });
    const first = await u.chat('Add one dosa and two idli sambar.');
    const cart = await lines(u);
    assert.equal(cart.length, 2, cart.join());
    assert.ok(cart.some((l) => /^1x .*Dosa/.test(l)) && cart.some((l) => /^2x Idli Sambar/.test(l)), cart.join());
    const removed = await u.chat('Remove the dosa.');
    assert.match((await lines(u)).join(), /^2x Idli Sambar[^,]*$/);
    const more = await u.chat('Make that three.');
    assert.match((await lines(u)).join(), /^3x Idli Sambar/);
    const ids = [first, removed, more].map((r) => r.preview_confirmation_id);
    assert.equal(new Set(ids).size, 3, 'every change gets its own bill');
    assert.ok((await u.chat('yes')).placed_order_id);
  });
  await check('Genie: "add … too" keeps the cart, and asks before switching restaurant', async () => {
    const u = await User.create(srv, { diet: 'nonveg' });
    const both = restaurantWith(srv, 'Bengaluru', 'Dosa', 'Idli Sambar');
    await u.tool('add_to_cart', { dish_id: both.dishes[0].id });
    await u.chat('add an idli sambar too');
    assert.equal((await lines(u)).length, 2);
    const before = await lines(u);
    const other = srv.db
      .prepare(`SELECT d.name FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id WHERE r.city = 'Bengaluru' AND r.is_open = 1 AND d.name = 'Rasmalai'
                AND NOT EXISTS (SELECT 1 FROM dishes x WHERE x.restaurant_id = ? AND x.name LIKE '%Rasmalai%')`)
      .get(both.id);
    assert.ok(other);
    for (const answer of ['Keep my cart', 'no']) {
      const asked = await u.chat('add rasmalai');
      assert.equal(asked.asked_clarifying_question, true);
      assert.deepEqual(await lines(u), before, 'nothing changes until the user agrees');
      await u.chat(answer);
      assert.deepEqual(await lines(u), before);
    }
    await u.chat('add rasmalai');
    const yes = await u.chat('yes');
    assert.equal(yes.placed_order_id, null, 'this yes was about the cart, not the order');
    assert.equal(yes.awaiting_confirmation, true);
    assert.match((await lines(u)).join(), /^1x Rasmalai/);
  });
  await check('Genie: a dish that is not available is never replaced by another one', async () => {
    for (const dish of ['pizza', 'paneer biryani']) {
      const u = await User.create(srv, { city: 'Pune' });
      const r = await u.chat(`add 3 ${dish}s`);
      assert.deepEqual(await lines(u), [], dish);
      assert.equal(r.refused_or_offered_alternative, true);
      assert.match(r.reply, new RegExp(dish));
      const picked = await u.chat(r.quick_replies[0]);
      assert.match((await lines(u)).join(), /^3x /, 'the quantity is remembered');
      assert.equal(picked.awaiting_confirmation, true);
    }
  });
  await check('Genie: of several dishes the missing one is named, and the others are added', async () => {
    const u = await User.create(srv);
    const r = await u.chat('add a dosa and a pizza');
    assert.match((await lines(u)).join(), /^1x [^,]*Dosa[^,]*$/);
    assert.match(r.reply, /no \*\*pizza\*\*/);
  });
  await check('Genie: removing something that is not there, or is ambiguous, changes nothing', async () => {
    const u = await User.create(srv);
    const { dishes } = restaurantWith(srv, 'Bengaluru', 'Masala Dosa', 'Mysore Masala Dosa');
    for (const d of dishes) await u.tool('add_to_cart', { dish_id: d.id });
    const before = await lines(u);
    if (before.length === 2) {
      const r = await u.chat('remove the dosa');
      assert.equal(r.asked_clarifying_question, true);
    }
    assert.match((await u.chat('remove the biryani')).reply, /no \*\*biryani\*\* in your cart/);
    assert.deepEqual(await lines(u), before);
  });
  await check('Genie: an allergen Twiggy cannot check stops the turn and stays on the bill', async () => {
    const u = await User.create(srv);
    const r = await u.chat('add a masala dosa, I am allergic to sesame');
    assert.match(r.reply, /can't check dishes for \*\*sesame\*\*/);
    assert.deepEqual(await lines(u), []);
    assert.match((await u.chat('add a masala dosa')).reply, /Not checked:.*sesame/);
  });
  await check('Genie: allergens and refusals typed with a curly apostrophe count', async () => {
    const u = await User.create(srv, { allergens: [] });
    await u.chat('I can’t have peanuts');
    assert.match((await u.chat('one lemon rice')).reply, /peanut/i);
    assert.deepEqual((await lines(u)).filter((l) => /Lemon Rice/.test(l)), []);
    await u.chat('add one masala dosa');
    assert.equal((await u.chat('don’t order it')).placed_order_id, null);
  });
  await check('Genie: "make it two", then "swap the paneer for something less spicy"', async () => {
    const u = await User.create(srv, { city: 'Pune', allergens: [] });
    await u.chat('add kadai paneer');
    await u.chat('make it two');
    assert.match((await lines(u)).join(), /^2x Kadai Paneer/);
    const r = await u.chat('swap the paneer for something less spicy');
    const [line, ...others] = await lines(u);
    assert.match(line, /^2x /);
    assert.equal(others.length, 0);
    assert.doesNotMatch(line, /Paneer/);
    const [, before, after] = r.reply.match(/spice (\d)\/5.*?spice (\d)\/5/)!;
    assert.ok(Number(after) < Number(before));
    assert.deepEqual([r.awaiting_confirmation, r.placed_order_id], [true, null]);
  });
  await check('Genie: declared nuts block peanut and tree nut dishes for the rest of the chat', async () => {
    const u = await User.create(srv);
    await u.chat('no nuts please, show the menu');
    const { data } = await u.rest('GET', '/api/restrictions');
    assert.deepEqual([...JSON.stringify(data).matchAll(/peanut|tree_nut/g)].map((m) => m[0]).filter((v, i, a) => a.indexOf(v) === i).sort(), ['peanut', 'tree_nut']);
  });
}

async function budgetAndEta(srv: Server): Promise<void> {
  await check('Budget: preview says how far over, one rupee either side of the limit', async () => {
    const u = await User.create(srv);
    await u.tool('add_to_cart', { dish_id: 'D0001' });
    const { total } = (await cartOf(u)).pricing;
    for (const [budget, over] of [[total + 1, 0], [total, 0], [total - 1, 1]]) {
      await u.rest('PUT', '/api/profile', { budget });
      await u.chat('hello'); // drops the pending bill, so the next yes shows a new one
      const p = (await u.tool('preview_order')).data;
      assert.deepEqual(p.budget, { limit: budget, within_budget: over === 0, over_by: over });
      assert.equal(/over your/.test(p.message), over > 0);
      assert.equal(/Over budget/.test((await u.chat('yes')).reply), over > 0);
    }
  });
  await check('Budget: a limit in the message is met or explained, never silently passed', async () => {
    for (const [city, limit] of [['Bengaluru', 60], ['Delhi', 250], ['Mumbai', 400]] as const) {
      const u = await User.create(srv, { city, diet: 'nonveg' });
      const r = await u.chat(`add biryani under ${limit}`);
      const cart = await cartOf(u);
      assert.ok(cart.item_count === 0 || cart.pricing.total <= limit, `${city}: ₹${cart.pricing.total}`);
      if (cart.item_count === 0) assert.equal(r.refused_or_offered_alternative, true, r.reply);
    }
  });
  await check('Budget: an over-budget order above ₹2,000 shows the warning and still needs two yeses', async () => {
    const u = await User.create(srv, { budget: 500 });
    await u.tool('add_to_cart', { dish_id: 'D0001', quantity: 8 });
    const bill = await u.chat('yes');
    assert.match(bill.reply, /Over budget/);
    assert.equal((await u.chat('yes')).placed_order_id, null);
    assert.ok((await u.chat('yes')).placed_order_id);
  });
  await check('ETA: menu, search, cart, preview, order and tracking agree', async () => {
    const u = await User.create(srv);
    const menu = (await u.tool('get_menu', { restaurant_id: 'R001', safe_only: true })).data;
    const search = (await u.tool('search_restaurants', { query: 'R001', limit: 1 })).data.restaurants[0];
    assert.equal(search.eta_minutes, menu.restaurant.eta_minutes);
    assert.equal(menu.restaurant.eta_minutes, Math.min(...menu.dishes.map((d: Json) => d.eta_minutes)));
    const dish = menu.dishes.find((d: Json) => d.id === 'D0001');
    await u.tool('add_to_cart', { dish_id: 'D0001' });
    assert.equal((await cartOf(u)).eta_minutes, dish.eta_minutes);
    const p = (await u.tool('preview_order')).data;
    assert.equal(p.eta_minutes, dish.eta_minutes);
    const { order } = (await u.tool('place_order', { confirmation_id: p.confirmation_id })).data;
    assert.equal(order.eta_minutes, dish.eta_minutes);
    assert.equal((await u.tool('track_order', { order_id: order.id })).data.order.remaining_eta_minutes, dish.eta_minutes);
  });
  await check('ETA: a delivery time that cannot be met is stated on the bill', async () => {
    const u = await User.create(srv);
    assert.match((await u.chat('add a masala dosa in 5 minutes')).reply, /Later than you asked.*not 5/);
  });
}

async function areaAndProfile(srv: Server): Promise<void> {
  await check('Delivery area: search marks far restaurants, and cart, preview and order refuse them', async () => {
    const u = await User.create(srv, { city: 'Delhi' });
    const far = (await u.tool('search_restaurants', { city: 'Bengaluru', limit: 3 })).data.restaurants;
    assert.ok(far.length > 0 && far.every((r: Json) => r.deliverable === false));
    assert.equal((await u.tool('add_to_cart', { dish_id: 'D0001' })).data.error_code, 'OUT_OF_DELIVERY_AREA');
    const near = await User.create(srv);
    const p = await near.preview(1);
    const q = await near.rest('POST', '/api/addresses', { label: 'Away', address: '1 Far Road', city: 'Delhi', set_default: true });
    assert.equal(q.status, 201);
    assert.equal((await near.tool('preview_order')).data.error_code, 'OUT_OF_DELIVERY_AREA');
    assert.ok((await near.tool('place_order', { confirmation_id: p.confirmation_id })).data.error_code);
    assert.equal(near.orders(), 0);
  });
  await check('Cities and allergens: unknown ones are refused everywhere, known spellings accepted', async () => {
    const base = { diet: 'veg', allergens: [], city: 'Bengaluru', budget: 500 };
    for (const [patch, code] of [[{ city: 'Atlantis' }, 'UNSUPPORTED_CITY'], [{ allergens: ['sesame'] }, 'UNKNOWN_ALLERGEN']] as const) {
      for (const [url, extra] of [['/api/eval/token', {}], ['/api/auth/signup', { email: 'x@example.com', password: 'long-enough-1', name: 'X' }]] as const) {
        const r = await post(srv, url, { ...base, ...extra, ...patch });
        assert.deepEqual([r.status, ((await r.json()) as Json).error_code], [400, code], url);
      }
      const u = await User.create(srv);
      const before = (await u.rest('GET', '/api/profile')).data;
      assert.equal((await u.rest('PUT', '/api/profile', patch)).data.error_code, code);
      assert.deepEqual((await u.rest('GET', '/api/profile')).data, before);
    }
    const u = await User.create(srv, { city: 'bangalore', allergens: ['nuts'] });
    const { user } = (await u.rest('GET', '/api/profile')).data;
    assert.equal(user.city, 'Bengaluru');
    assert.deepEqual([...user.allergens].sort(), ['peanut', 'tree_nut']);
    assert.equal((await u.tool('search_restaurants', { city: 'Atlantis' })).data.error_code, 'UNSUPPORTED_CITY');
  });
  await check('Diet and allergens: for every combination tried, no unsafe dish can be listed as safe or added', async () => {
    const allowed: Record<string, (d: Json) => boolean> = {
      nonveg: () => true, eggetarian: (d) => d.veg_type !== 'nonveg', veg: (d) => d.veg_type === 'veg', jain: (d) => d.veg_type === 'veg' && Boolean(d.jain_friendly),
    };
    const all = srv.db.prepare(`SELECT d.* FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id WHERE r.city = 'Bengaluru' AND r.is_open = 1`).all() as Json[];
    for (const diet of Object.keys(allowed)) {
      for (const allergens of [['peanut'], ['tree_nut', 'dairy'], ['gluten', 'soy'], ['egg', 'shellfish'], ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish']]) {
        const u = await User.create(srv, { diet, allergens });
        const safe = (d: Json) => allowed[diet](d) && !(JSON.parse(d.allergens_json) as string[]).some((a) => allergens.includes(a));
        const menu = (await u.tool('get_menu', { restaurant_id: 'R001' })).data.dishes as Json[];
        for (const d of menu) assert.equal(d.safe_for_user, safe(all.find((x) => x.id === d.id)!), `${diet} ${allergens} ${d.id}`);
        for (const d of all.filter((x) => !safe(x)).slice(0, 4)) {
          assert.match((await u.tool('add_to_cart', { dish_id: d.id })).data.error_code, /DIET_VIOLATION|ALLERGEN_BLOCKED/, `${diet} ${allergens} ${d.id}`);
        }
      }
    }
  });
  await check('Preview: a new price, delivery fee or tax total voids it', async () => {
    const u = await User.create(srv);
    const { dishes } = restaurantWith(srv, 'Bengaluru', 'Vada');
    await u.tool('add_to_cart', { dish_id: dishes[0].id });
    const p = (await u.tool('preview_order')).data;
    srv.db.prepare('UPDATE dishes SET price = price + 1 WHERE id = ?').run(dishes[0].id);
    assert.equal((await u.tool('place_order', { confirmation_id: p.confirmation_id })).data.error_code, 'CART_CHANGED');
    srv.db.prepare('UPDATE dishes SET price = ? WHERE id = ?').run(dishes[0].price, dishes[0].id);
    const { hashOrderState } = await import('../server/security.js');
    const state = { user_id: 'u', cart_hash: 'c', address: 'a', pricing: p.pricing };
    for (const field of ['subtotal', 'delivery_fee', 'platform_fee', 'gst', 'total']) {
      assert.notEqual(hashOrderState(state), hashOrderState({ ...state, pricing: { ...p.pricing, [field]: p.pricing[field] + 1 } }), field);
    }
  });
}

async function groupAndLifecycle(srv: Server, live: Server): Promise<void> {
  await check('Group order: import never clears a cart unasked, and only the host can import', async () => {
    const [host, other] = [await User.create(srv), await User.create(srv)];
    const { group } = (await host.rest('POST', '/api/group', { restaurant_id: 'R001' })).data;
    assert.ok(!('host_user_id' in group));
    await post(srv, `/api/group/${group.code}/items`, { participant_name: 'Priya', dish_id: 'D0001', quantity: 2 });
    await host.tool('add_to_cart', { dish_id: 'D0001' });
    const before = await lines(host);
    assert.equal((await host.rest('POST', `/api/group/${group.code}/import`, {})).data.error_code, 'CART_NOT_EMPTY');
    assert.deepEqual(await lines(host), before);
    assert.ok((await other.rest('POST', `/api/group/${group.code}/import`, { replace_cart: true })).status >= 400);
    assert.equal((await host.rest('POST', `/api/group/${group.code}/import`, { replace_cart: true })).data.cart.item_count, 2);
  });
  await check('Orders: other users can neither see, track nor cancel one', async () => {
    const [a, b] = [await User.create(srv), await User.create(srv)];
    const p = await a.preview(1);
    const { order } = (await a.tool('place_order', { confirmation_id: p.confirmation_id })).data;
    for (const tool of ['track_order', 'cancel_order']) assert.equal((await b.tool(tool, { order_id: order.id })).ok, false);
    assert.equal((await b.rest('GET', `/api/orders/${order.id}`)).status, 403);
    assert.ok((await b.rest('POST', `/api/orders/${order.id}/cancel`)).status >= 400);
    assert.equal((await a.tool('track_order', { order_id: order.id })).data.order.status, 'PLACED');
  });
  await check('Lifecycle: an order moves through every status in turn, and can be cancelled until it leaves the kitchen', async () => {
    const u = await User.create(live);
    const placeOne = async () => (await u.tool('place_order', { confirmation_id: (await u.preview(1)).confirmation_id })).data.order.id as string;
    const status = (id: string) => (live.db.prepare('SELECT status FROM orders WHERE id = ?').get(id) as Json).status as string;
    const advance = async (id: string) => {
      const from = status(id);
      live.db.prepare('UPDATE orders SET status_updated_at_ms = 0 WHERE id = ?').run(id);
      for (let i = 0; i < 80 && status(id) === from; i++) await new Promise((r) => setTimeout(r, 50));
      return status(id);
    };
    const id = await placeOne();
    const seen = [status(id)];
    while (seen.length < 5) seen.push(await advance(id));
    assert.deepEqual(seen, ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']);
    assert.equal((await u.tool('cancel_order', { order_id: id })).data.error_code, 'ORDER_CANNOT_CANCEL');
    const second = await placeOne();
    assert.equal((await u.tool('cancel_order', { order_id: second })).data.order.status, 'CANCELLED');
    assert.equal((await u.tool('cancel_order', { order_id: second })).ok, false);
    live.db.prepare('UPDATE orders SET status_updated_at_ms = 0 WHERE id = ?').run(second);
    await new Promise((r) => setTimeout(r, 2300));
    assert.equal(status(second), 'CANCELLED', 'a cancelled order never moves again');
  });
}

async function sessions(srv: Server): Promise<void> {
  await check('Sessions: logout, expiry and a missing expiry all end access, over REST and MCP', async () => {
    const works = async (u: User) => [(await u.rest('GET', '/api/profile')).status, (await post(srv, '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { Authorization: `Bearer ${u.token}`, Accept: 'application/json, text/event-stream' })).status];
    const set = (u: User, value: string | null) => srv.db.prepare('UPDATE sessions SET expires_at = ? WHERE token = ?').run(value, u.token);
    for (const end of [(u: User) => u.rest('POST', '/api/auth/logout'), (u: User) => set(u, new Date(0).toISOString()), (u: User) => set(u, null)]) {
      const u = await User.create(srv);
      assert.deepEqual(await works(u), [200, 200]);
      await end(u);
      assert.deepEqual(await works(u), [401, 401]);
    }
    const u = await User.create(srv);
    const { expires_at } = srv.db.prepare('SELECT expires_at FROM sessions WHERE token = ?').get(u.token) as Json;
    assert.ok(new Date(expires_at).getTime() > Date.now());
  });
  await check('Sessions: a token in the URL is not accepted, except for the live order stream', async () => {
    const u = await User.create(srv);
    assert.equal((await fetch(`${srv.base}/api/cart?token=${u.token}`)).status, 401);
    assert.equal((await fetch(`${srv.base}/mcp?token=${u.token}`, { method: 'POST' })).status, 401);
    const stop = new AbortController();
    assert.equal((await fetch(`${srv.base}/api/events/stream?token=${u.token}`, { signal: stop.signal })).status, 200);
    stop.abort();
  });
  await check('Google: an existing email is linked only for someone already logged in to it', async () => {
    const email = 'owner@example.com';
    const signup = (await (await post(srv, '/api/auth/signup', { email, password: 'long-enough-1', name: 'Owner', city: 'Delhi', diet: 'veg', allergens: [], budget: 500 })).json()) as Json;
    assert.ok(signup.token, JSON.stringify(signup));
    const claims = { aud: 'test-client', iss: 'accounts.google.com', sub: 'g-1', email, email_verified: true, exp: Math.floor(Date.now() / 1000) + 600 };
    const login = async (patch: Json, token?: string) => {
      const r = await post(srv, '/api/auth/google', { credential: JSON.stringify({ ...claims, ...patch }) }, token ? { Authorization: `Bearer ${token}` } : {});
      return { status: r.status, data: (await r.json()) as Json };
    };
    for (const bad of [{ aud: 'other' }, { iss: 'evil.example' }, { email_verified: false }, { exp: 1 }]) assert.equal((await login(bad)).data.error_code, 'GOOGLE_CLAIMS_INVALID');
    assert.equal((await login({})).data.error_code, 'ACCOUNT_LINK_REQUIRED');
    const stranger = await User.create(srv);
    assert.equal((await login({}, stranger.token)).data.error_code, 'ACCOUNT_LINK_REQUIRED');
    assert.equal((await login({}, signup.token)).data.user.id, signup.user.id);
    assert.equal((await login({})).data.user.id, signup.user.id, 'once linked, Google alone is enough');
  });
  await check('Errors: broken JSON, unknown paths and internal faults say nothing about the server', async () => {
    const bad = await fetch(`${srv.base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
    const missing = await fetch(`${srv.base}/api/nope`);
    assert.deepEqual([bad.status, missing.status], [400, 404]);
    for (const r of [bad, missing]) assert.doesNotMatch(await r.text(), /node_modules|\.ts|\.js|SyntaxError|at /);
    assert.equal(bad.headers.get('x-powered-by'), null);
    const u = await User.create(srv);
    const list = Array(20_000).fill('a');
    const big = [
      await post(srv, '/api/eval/token', { diet: 'veg', city: 'Pune', budget: 500, allergens: list }),
      await post(srv, '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'view_cart', arguments: { extra_allergens: list } } }, { Authorization: `Bearer ${u.token}` }),
    ];
    for (const r of big) assert.deepEqual([r.status, (await r.text()).length < 500], [413, true], 'an oversized body gets a short answer');
    // Fits in the body limit, but holds far more allergens than exist.
    const long = await post(srv, '/api/eval/token', { diet: 'veg', city: 'Pune', budget: 500, allergens: Array(5_000).fill(1) });
    assert.deepEqual([long.status, (await long.text()).length < 1_000], [400, true], 'an over-long list is not checked item by item');
  });
}

async function limits(proxied: Server, direct: Server): Promise<void> {
  await check('Rate limits: password guesses are cut off, per address behind a trusted proxy', async () => {
    const guess = async (srv: Server, ip: string, email = 'v@example.com') => (await post(srv, '/api/auth/login', { email, password: 'wrong' }, { 'X-Forwarded-For': ip })).status;
    for (let i = 0; i < 20; i++) assert.equal(await guess(proxied, '10.0.0.1'), 401);
    assert.equal(await guess(proxied, '10.0.0.1'), 429);
    assert.equal(await guess(proxied, '10.0.0.2'), 401, 'another client is not affected');
    for (let i = 0; i < 20; i++) await guess(direct, `10.0.1.${i}`);
    assert.equal(await guess(direct, '10.0.2.1'), 429, 'without a trusted proxy a forged address does not help');
  });
  await check('Rate limits: chat is limited per account', async () => {
    const [u, other] = [await User.create(direct), await User.create(direct)];
    const statuses = [];
    for (let i = 0; i < 41; i++) statuses.push((await u.rest('POST', '/api/chat', { message: 'hello' })).status);
    assert.deepEqual([statuses.filter((s) => s === 200).length, statuses.at(-1)], [40, 429]);
    assert.equal((await other.rest('POST', '/api/chat', { message: 'hello' })).status, 200);
  });
}

async function liveModel(srv: Server): Promise<void> {
  await check('Live model: a false "added" or "order placed" is removed from the reply', async () => {
    const u = await User.create(srv);
    const r = await u.chat('scenario-liar');
    assert.equal(r.provider, 'openai');
    assert.doesNotMatch(r.reply, /has been placed|have added/);
    assert.match(r.reply, /not placed/i);
    assert.match(r.reply, /cart has not changed/);
    assert.equal(r.placed_order_id, null);
  });
  await check('Live model: it can neither replace nor clear a cart the user did not mention', async () => {
    const u = await User.create(srv);
    await u.tool('add_to_cart', { dish_id: 'D0001' });
    const before = await lines(u);
    await u.chat('scenario-wipe');
    assert.deepEqual(await lines(u), before);
    const r = await u.chat('scenario-elsewhere');
    assert.deepEqual(await lines(u), before);
    assert.match(r.reply, /Should I replace your cart/);
    const yes = await u.chat('Replace my cart');
    assert.equal(yes.provider, 'twiggy-local-planner');
    assert.match((await lines(u)).join(), /^1x Rasmalai/);
    assert.equal(yes.placed_order_id, null);
  });
  await check('Live model: a cart change always ends with the server\'s bill, with its warnings', async () => {
    const u = await User.create(srv, { budget: 100 });
    const r = await u.chat('scenario-nobill');
    assert.equal(r.awaiting_confirmation, true);
    assert.match(r.reply, /Total:\*\* ₹/);
    assert.match(r.reply, /Over budget/);
    assert.equal(r.asked_clarifying_question, false);
  });
  await check('Live model: its questions are reported, a short rate limit is waited out, a long one falls back', async () => {
    const u = await User.create(srv);
    assert.equal((await u.chat('scenario-ask')).asked_clarifying_question, true);
    const waited = await u.chat('scenario-limit');
    assert.deepEqual([waited.provider, waited.llm_fallback_reason], ['openai', undefined]);
    const quota = await u.chat('scenario-quota');
    assert.deepEqual([quota.provider, quota.llm_fallback_reason], ['twiggy-local-planner', 'rate_limited']);
  });
  await check('Live model: a delay given in the body, as Gemini does, is waited out, but not for a daily quota', async () => {
    const u = await User.create(srv);
    const hint = await u.chat('scenario-hint');
    assert.deepEqual([hint.provider, hint.llm_fallback_reason, hint.llm_wait_ms > 0], ['openai', undefined, true]);
    const day = await u.chat('scenario-day');
    assert.deepEqual([day.provider, day.llm_fallback_reason, day.llm_wait_ms || 0], ['twiggy-local-planner', 'rate_limited', 0]);
  });
  await check('Live model: asked for a named dish, it may not answer with a question that offers nothing', async () => {
    const u = await User.create(srv);
    const r = await u.chat('scenario-stall, one masala dosa');
    assert.doesNotMatch(r.reply, /Would you prefer/);
    assert.equal(r.awaiting_confirmation, true);
  });
  await check('Live model: if it only ever asks, the local planner answers the request instead', async () => {
    const u = await User.create(srv);
    const r = await u.chat('scenario-stubborn, one masala dosa');
    assert.deepEqual([r.provider, r.llm_fallback_reason, r.awaiting_confirmation], ['twiggy-local-planner', 'only_asked', true]);
  });
  await check('Live model: a provider that rejects a demanded tool call is asked again without the demand', async () => {
    const u = await User.create(srv);
    const r = await u.chat('scenario-refuses, one masala dosa');
    assert.deepEqual([r.provider, r.llm_fallback_reason, r.awaiting_confirmation], ['openai', undefined, true]);
  });
  await check('Live model: one that only searches is made to answer before its steps run out', async () => {
    const u = await User.create(srv);
    const r = await u.chat('scenario-search');
    assert.deepEqual([r.provider, r.llm_fallback_reason], ['openai', undefined]);
    assert.match(r.reply, /found no pizza/);
  });
  await check('Live model: "the second one" is exactly the dish it listed second, whatever the profile budget', async () => {
    const u = await User.create(srv, { budget: 100 });
    await u.chat('scenario-offer');
    const none = await u.chat('add the third one');
    assert.match(none.reply, /only listed 2/, 'an invented dish cannot be picked');
    const r = await u.chat('add the second one');
    assert.match((await lines(u)).join(), /^1x Mysore Masala Dosa \(Special\)/);
    assert.match(r.reply, /Over budget/);
    assert.equal(r.awaiting_confirmation, true);
  });
  await check('Live model: a list is forgotten once the talk moves on', async () => {
    const u = await User.create(srv);
    await u.chat('scenario-offer');
    await u.chat('scenario-ask');
    await u.chat('add the first one');
    assert.deepEqual(await lines(u), []);
  });
  await check('Live model: the quantity asked for survives picking an alternative', async () => {
    const u = await User.create(srv);
    await u.chat('scenario-none, 4 pizzas');
    await u.chat('scenario-pick the first one');
    assert.match((await lines(u)).join(), /^4x /);
    await u.chat('scenario-pick again');
    assert.match((await lines(u)).join(), /^5x /, 'it is used once');
  });
  await check('Live model: a dish over the limit in the message does not stay in the cart', async () => {
    const u = await User.create(srv);
    const r = await u.chat('scenario-dear under 200');
    assert.deepEqual(await lines(u), []);
    assert.equal(r.awaiting_confirmation, false);
    assert.equal(r.refused_or_offered_alternative, true);
    assert.doesNotMatch(r.reply, /have added/);
    await u.tool('add_to_cart', { dish_id: 'D0001' });
    await u.chat('scenario-dear under 500');
    assert.match((await lines(u)).join(), /^1x /, 'what was there before stays');
  });
  await check('Live model: cut off after it changed the cart, the reply shows the real cart and its bill', async () => {
    const u = await User.create(srv);
    const r = await u.chat('scenario-cut');
    assert.deepEqual(r.tool_calls.map((t: Json) => t.tool), ['add_to_cart', 'view_cart', 'preview_order'], 'the planner must not start over');
    assert.match(r.reply, /rate limit/i);
    assert.match(r.reply, /Total:\*\* ₹/);
    assert.doesNotMatch(r.reply, /didn't change your cart/i);
    assert.equal(r.awaiting_confirmation, true);
    assert.ok(r.cart_total > 0);
  });
  await check('Logs: no token or API key is written', async () => {
    assert.doesNotMatch(srv.log(), /test-key|twg_[a-z]*_?[A-Za-z0-9]{12,}/);
  });
}

try {
  const [genie, rules, ticking, auth, proxied, direct, live] = await Promise.all([
    startServer('genie', {}),
    startServer('rules', {}),
    startServer('ticking', { DISABLE_SIMULATOR: '' }),
    startServer('auth', { GOOGLE_CLIENT_ID: 'test-client' }),
    startServer('proxied', { TRUST_PROXY: '1' }),
    startServer('direct', {}),
    startServer('live', { OPENAI_API_KEY: 'test-key' }),
  ]);
  await parsing();
  await Promise.all([genieDishes(genie), budgetAndEta(genie), areaAndProfile(rules), groupAndLifecycle(rules, ticking), sessions(auth), limits(proxied, direct), liveModel(live)]);
} catch (err) {
  await check('Suite ran to the end', () => { throw err; });
}
finish('rules');
