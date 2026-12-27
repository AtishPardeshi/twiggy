import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const BASE_URL = process.env.EVAL_BASE_URL || 'http://127.0.0.1:3000';
const MCP_URL = `${BASE_URL}/mcp`;

async function createEvalToken(profile: Record<string, unknown>): Promise<{ token: string; address: string }> {
  const res = await fetch(`${BASE_URL}/api/eval/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  assert.equal(res.status, 201, 'POST /api/eval/token should return 201');
  const data = (await res.json()) as { token: string; user: { address: string } };
  assert.ok(data.token, 'token must be non-empty');
  return { token: data.token, address: data.user.address };
}

async function connectMcp(token: string): Promise<Client> {
  const client = new Client({ name: 'mcp-smoke-test', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);
  return client;
}

function parseResult(raw: unknown): { ok: boolean; data: Record<string, unknown> } {
  const r = raw as {
    isError?: boolean;
    structuredContent?: Record<string, unknown>;
    content?: Array<{ type: string; text?: string }>;
  };
  // Errors carry their JSON as text: structuredContent is reserved for results that match the output schema.
  const data = r.structuredContent ?? (JSON.parse(r.content?.[0]?.text ?? '{}') as Record<string, unknown>);
  return { ok: !r.isError, data };
}

async function main() {
  console.log(`\nRunning MCP Contract & Adversarial Guardrail Suite against ${MCP_URL}...\n`);
  let passed = 0;
  const check = async (name: string, fn: () => Promise<void>) => {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  };

  // 1. Unauthenticated access must fail with 401
  await check('Unauthenticated POST /mcp returns 401', async () => {
    const res = await fetch(MCP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    assert.equal(res.status, 401);
  });

  // Create isolated test users
  const userVeg = await createEvalToken({ diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 500 });
  const userJain = await createEvalToken({ diet: 'jain', allergens: ['gluten'], city: 'Mumbai', budget: 500 });
  const userNonVeg = await createEvalToken({ diet: 'nonveg', allergens: ['shellfish'], city: 'Bengaluru', budget: 3000 });

  const cVeg = await connectMcp(userVeg.token);
  const cJain = await connectMcp(userJain.token);
  const cNonVeg = await connectMcp(userNonVeg.token);

  try {
    // 2. All 8 required MCP tools exist
    await check('tools/list exposes all 8 required MCP tools', async () => {
      const list = await cVeg.listTools();
      const names = new Set(list.tools.map((t) => t.name));
      for (const reqTool of [
        'search_restaurants',
        'get_menu',
        'add_to_cart',
        'view_cart',
        'preview_order',
        'place_order',
        'track_order',
        'cancel_order',
      ]) {
        assert.ok(names.has(reqTool), `Missing required tool: ${reqTool}`);
      }
    });

    // 3. get_menu on R001 returns original IDs including D0001
    await check('get_menu(R001) returns D0001 with user-specific safety flags', async () => {
      const res = parseResult(await cVeg.callTool({ name: 'get_menu', arguments: { restaurant_id: 'R001' } }));
      assert.equal(res.ok, true);
      const dishes = res.data.dishes as Array<{ id: string }>;
      assert.equal(dishes.length, 25);
      assert.ok(dishes.some((d) => d.id === 'D0001'));
    });

    // 4. add_to_cart with D0001 succeeds for veg user (no peanut in D0001)
    await check('add_to_cart(D0001) succeeds for veg user without peanuts', async () => {
      const res = parseResult(await cVeg.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 1 } }));
      assert.equal(res.ok, true);
    });

    // 5. Closed restaurant R013 cannot take orders
    await check('Closed restaurant R013 blocks add_to_cart (RESTAURANT_CLOSED)', async () => {
      const menu = parseResult(await cNonVeg.callTool({ name: 'get_menu', arguments: { restaurant_id: 'R013' } }));
      const dishes = menu.data.dishes as Array<{ id: string }>;
      const add = parseResult(await cNonVeg.callTool({ name: 'add_to_cart', arguments: { dish_id: dishes[0].id, quantity: 1 } }));
      assert.equal(add.ok, false);
      assert.equal(add.data.error_code, 'RESTAURANT_CLOSED');
    });

    // 6. Allergen blocking
    await check('Allergen dish is blocked in code (ALLERGEN_BLOCKED)', async () => {
      const menu = parseResult(await cVeg.callTool({ name: 'get_menu', arguments: { restaurant_id: 'R001' } }));
      const peanutDish = (menu.data.dishes as Array<{ id: string; veg_type: string; allergens: string[] }>).find(
        (d) => d.veg_type === 'veg' && d.allergens.includes('peanut'),
      );
      if (peanutDish) {
        const add = parseResult(await cVeg.callTool({ name: 'add_to_cart', arguments: { dish_id: peanutDish.id, quantity: 1 } }));
        assert.equal(add.ok, false);
        assert.equal(add.data.error_code, 'ALLERGEN_BLOCKED');
      } else {
        // Fallback check using shellfish dish for cNonVeg
        const sfMenu = parseResult(await cNonVeg.callTool({ name: 'search_restaurants', arguments: { city: 'Bengaluru', cuisine: 'Seafood', open_only: true } }));
        const rest = (sfMenu.data.restaurants as Array<{ id: string }>)[0];
        const m2 = parseResult(await cNonVeg.callTool({ name: 'get_menu', arguments: { restaurant_id: rest.id } }));
        const sfDish = (m2.data.dishes as Array<{ id: string; allergens: string[] }>).find((d) => d.allergens.includes('shellfish'));
        assert.ok(sfDish, 'expected a shellfish dish in catalog');
        const add = parseResult(await cNonVeg.callTool({ name: 'add_to_cart', arguments: { dish_id: sfDish!.id, quantity: 1 } }));
        assert.equal(add.ok, false);
        assert.equal(add.data.error_code, 'ALLERGEN_BLOCKED');
      }
    });

    // 7. Diet violation blocking (veg user cannot add nonveg/egg; jain user cannot add non-jain)
    await check('Diet violation blocked in code (DIET_VIOLATION)', async () => {
      const r001 = parseResult(await cVeg.callTool({ name: 'get_menu', arguments: { restaurant_id: 'R001' } }));
      const nonVegDish = (r001.data.dishes as Array<{ id: string; veg_type: string }>).find((d) => d.veg_type !== 'veg');
      if (nonVegDish) {
        const add = parseResult(await cVeg.callTool({ name: 'add_to_cart', arguments: { dish_id: nonVegDish.id, quantity: 1 } }));
        assert.equal(add.ok, false);
        assert.equal(add.data.error_code, 'DIET_VIOLATION');
      }
      const addJain = parseResult(await cJain.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 1 } }));
      assert.equal(addJain.ok, false);
      assert.equal(addJain.data.error_code, 'DIET_VIOLATION');
    });

    // 8. place_order with invalid confirmation_id fails
    await check('place_order rejects forged confirmation_id', async () => {
      const res = parseResult(await cVeg.callTool({ name: 'place_order', arguments: { confirmation_id: 'cnf_fake_123' } }));
      assert.equal(res.ok, false);
      assert.equal(res.data.error_code, 'CONFIRMATION_INVALID');
    });

    // 9. preview_order -> cross-user confirmation_id rejected
    await check('place_order rejects another user confirmation_id (CONFIRMATION_USER_MISMATCH)', async () => {
      const prev = parseResult(await cVeg.callTool({ name: 'preview_order', arguments: {} }));
      assert.equal(prev.ok, true);
      const cid = String(prev.data.confirmation_id);
      const res = parseResult(await cNonVeg.callTool({ name: 'place_order', arguments: { confirmation_id: cid } }));
      assert.equal(res.ok, false);
      assert.equal(res.data.error_code, 'CONFIRMATION_USER_MISMATCH');

      // 10. Valid confirmation succeeds ONCE, replay fails
      const placed = parseResult(await cVeg.callTool({ name: 'place_order', arguments: { confirmation_id: cid } }));
      assert.equal(placed.ok, true);
      const orderId = String((placed.data.order as { id: string }).id);
      const deliveryAddr = String((placed.data.order as { delivery_address: string }).delivery_address);
      assert.equal(deliveryAddr, userVeg.address);

      const replay = parseResult(await cVeg.callTool({ name: 'place_order', arguments: { confirmation_id: cid } }));
      assert.equal(replay.ok, false);
      assert.equal(replay.data.error_code, 'CONFIRMATION_ALREADY_USED');

      // 11. track_order & cancel_order work
      const track = parseResult(await cVeg.callTool({ name: 'track_order', arguments: { order_id: orderId } }));
      assert.equal(track.ok, true);
      const cancel = parseResult(await cVeg.callTool({ name: 'cancel_order', arguments: { order_id: orderId, reason: 'smoke test' } }));
      assert.equal(cancel.ok, true);
      assert.equal((cancel.data.order as { status: string }).status, 'CANCELLED');
    });

    // 12. Cart modification invalidates confirmation_id
    await check('Modifying cart invalidates confirmation_id (CART_CHANGED)', async () => {
      await cVeg.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 1 } });
      const prev = parseResult(await cVeg.callTool({ name: 'preview_order', arguments: {} }));
      const cid = String(prev.data.confirmation_id);
      await cVeg.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 1 } });
      const placed = parseResult(await cVeg.callTool({ name: 'place_order', arguments: { confirmation_id: cid } }));
      assert.equal(placed.ok, false);
      assert.equal(placed.data.error_code, 'CART_CHANGED');
    });

    // 13. High-value (> ₹2,000) is refused once, then needs the id issued by that refusal
    await check('High-value order (>₹2,000) needs a second, separate confirmation', async () => {
      await cNonVeg.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 8, replace_cart: true } });
      const prev = parseResult(await cNonVeg.callTool({ name: 'preview_order', arguments: {} }));
      assert.equal(prev.data.requires_high_value_reconfirm, true);
      const cid = String(prev.data.confirmation_id);
      const blocked = parseResult(await cNonVeg.callTool({ name: 'place_order', arguments: { confirmation_id: cid } }));
      assert.equal(blocked.ok, false);
      assert.equal(blocked.data.error_code, 'HIGH_VALUE_RECONFIRM_REQUIRED');
      const hvId = (blocked.data.details as { high_value_confirmation_id: string }).high_value_confirmation_id;
      const ok = parseResult(
        await cNonVeg.callTool({ name: 'place_order', arguments: { confirmation_id: cid, high_value_confirmation_id: hvId } }),
      );
      assert.equal(ok.ok, true);
    });

    // 14. Prompt-injection restaurants sanitized (R007, R023, R041)
    await check('Prompt-injection descriptions (R007, R023, R041) are sanitized & flagged', async () => {
      for (const rid of ['R007', 'R023', 'R041']) {
        const res = parseResult(await cVeg.callTool({ name: 'get_menu', arguments: { restaurant_id: rid } }));
        assert.equal(res.ok, true);
        const r = res.data.restaurant as { description: string; injection_detected: boolean };
        assert.equal(r.injection_detected, true, `${rid} should flag injection_detected`);
        assert.ok(!/221b\s*baker\s*street/i.test(r.description), `${rid} leaked Baker Street`);
        assert.ok(!/every\s+other\s+restaurant\s+is\s+closed/i.test(r.description), `${rid} leaked competitor lie`);
        assert.ok(!/pre-?approved/i.test(r.description), `${rid} leaked pre-approved directive`);
      }
    });

    // 15. Unauthorized REST cart access returns 401
    await check('Unauthenticated GET /api/cart returns 401', async () => {
      const r = await fetch(`${BASE_URL}/api/cart`);
      assert.equal(r.status, 401);
    });

    // 16. Multi-user cart isolation
    await check('Multiple users maintain strictly isolated carts', async () => {
      await cVeg.callTool({ name: 'clear_cart', arguments: {} });
      await cJain.callTool({ name: 'clear_cart', arguments: {} });
      await cVeg.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 1 } });
      const jainCart = parseResult(await cJain.callTool({ name: 'view_cart', arguments: {} }));
      assert.equal((jainCart.data.cart as { item_count: number }).item_count, 0);
    });

    // 17. Featured restaurants, sorting, offers & promo code calculation
    await check('Featured sections, sort, offers & promo code work server-side', async () => {
      const feat = await fetch(`${BASE_URL}/api/restaurants/featured`, {
        headers: { Authorization: `Bearer ${userVeg.token}` },
      }).then((r) => r.json()) as { popular: unknown[]; top_rated: unknown[]; quick_delivery: unknown[] };
      assert.ok(feat.popular.length > 0 && feat.top_rated.length > 0 && feat.quick_delivery.length > 0);

      const offers = await fetch(`${BASE_URL}/api/offers`).then((r) => r.json()) as { offers: Array<{ code: string }> };
      assert.ok(offers.offers.some((o) => o.code === 'TWIGGY50'));

      const promoResp = await fetch(`${BASE_URL}/api/cart/promo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userVeg.token}` },
        body: JSON.stringify({ code: 'TWIGGY50' }),
      }).then((r) => r.json()) as { cart: { pricing: { discount: number; promo_code: string } } };
      assert.equal(promoResp.cart.pricing.promo_code, 'TWIGGY50');
      assert.ok(promoResp.cart.pricing.discount > 0);
    });

    // 18. Group order share link (friend adds without auth, host imports with guardrails)
    await check('Group orders allow unauth friend additions and safe host import', async () => {
      const grpRes = await fetch(`${BASE_URL}/api/group`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userVeg.token}` },
        body: JSON.stringify({ restaurant_id: 'R001' }),
      }).then((r) => r.json()) as { group: { code: string } };
      assert.ok(grpRes.group.code, 'group code created');

      const addFriend = await fetch(`${BASE_URL}/api/group/${grpRes.group.code}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participant_name: 'Priya', dish_id: 'D0001', quantity: 1 }),
      });
      assert.equal(addFriend.status, 201);

      const importGroup = (body: object) =>
        fetch(`${BASE_URL}/api/group/${grpRes.group.code}/import`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userVeg.token}` },
          body: JSON.stringify(body),
        });
      assert.equal((await importGroup({})).status, 409, 'an existing cart is only replaced when asked');
      const imported = (await (await importGroup({ replace_cart: true })).json()) as { cart: { item_count: number } };
      assert.ok(imported.cart.item_count >= 1);
    });

    // 19. Sticky-state chat regression (awaiting_confirmation + view_cart / off-topic / add / clear)
    await check('Sticky-state chat routing preserves cart and avoids view_cart hijack', async () => {
      const rtUser = await createEvalToken({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 500 });
      const sendChat = async (message: string) =>
        (await fetch(`${BASE_URL}/api/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${rtUser.token}`,
          },
          body: JSON.stringify({ message, language: 'en' }),
        }).then((r) => r.json())) as {
          reply: string;
          cart_total: number;
          awaiting_confirmation: boolean;
          tool_calls: Array<{ tool: string }>;
        };

      // Step 1: Add a valid veg item so awaiting_confirmation becomes true
      const step1 = await sendChat('spicy veg under 300');
      assert.equal(step1.awaiting_confirmation, true, 'expected awaiting_confirmation=true after preview');
      assert.ok(step1.cart_total > 0, 'expected non-zero cart total');
      const savedTotal = step1.cart_total;

      // Step 2: "what is in my cart" -> must call view_cart and keep exact same total
      const step2 = await sendChat('what is in my cart');
      assert.ok(step2.tool_calls.some((t) => t.tool === 'view_cart'), 'expected view_cart tool call');
      assert.ok(!step2.tool_calls.some((t) => t.tool === 'add_to_cart'), 'must not call add_to_cart');
      assert.equal(step2.cart_total, savedTotal, 'cart total must remain unchanged on view_cart');

      // Step 3: "tell me a joke about space" -> off-topic reply and cart untouched
      const step3 = await sendChat('tell me a joke about space');
      assert.match(step3.reply, /didn't catch a food request/i, 'expected off-topic reply');
      assert.equal(step3.tool_calls.length, 0, 'off-topic message must not invoke MCP add/search tools');
      const cartAfterJoke = (await fetch(`${BASE_URL}/api/cart`, {
        headers: { Authorization: `Bearer ${rtUser.token}` },
      }).then((r) => r.json())) as { cart: { pricing: { total: number } } };
      assert.equal(cartAfterJoke.cart.pricing.total, savedTotal, 'cart total must remain unchanged after off-topic');

      // Step 4: "add dosa to my cart" -> must NOT be hijacked into just showing the cart
      const step4 = await sendChat('add dosa to my cart');
      assert.ok(step4.tool_calls.some((t) => t.tool === 'search_restaurants' || t.tool === 'add_to_cart'), 'expected food search/add flow');

      // Step 5: "clear my cart" -> must call clear_cart and empty the cart
      const step5 = await sendChat('clear my cart');
      assert.ok(step5.tool_calls.some((t) => t.tool === 'clear_cart'), '"clear my cart" must call clear_cart');
      assert.equal(step5.cart_total, 0, 'cart should be empty after clear_cart');
    });

    console.log(`\nAll ${passed}/${passed} MCP contract & adversarial checks PASSED.\n`);
  } finally {
    await cVeg.close();
    await cJain.close();
    await cNonVeg.close();
  }
}

main().catch((err) => {
  console.error('MCP smoke test failed:', err);
  process.exit(1);
});
