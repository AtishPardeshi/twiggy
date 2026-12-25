import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { runGenieAgent } from '../server/agent.js';
import type { UserProfile } from '../server/types.js';

const PORT = 3017;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const MCP_URL = `${BASE_URL}/mcp`;

async function waitForServer(url: string, timeoutMs = 8000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  const srv = spawn('node', ['dist-server/index.js'], {
    env: {
      ...process.env,
      PORT: String(PORT),
      MCP_SELF_URL: MCP_URL,
      GEMINI_API_KEY: '',
      GROQ_API_KEY: '',
      OPENROUTER_API_KEY: '',
      OPENAI_API_KEY: '',
      DISABLE_SIMULATOR: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForServer(BASE_URL);

    // Mint a fresh veg user in Bengaluru via the public eval contract
    const tokRes = await fetch(`${BASE_URL}/api/eval/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 500 }),
    });
    assert.equal(tokRes.status, 201);
    const { token, user } = (await tokRes.json()) as { token: string; user: UserProfile };

    // Pretend Groq is configured and simulate: step 1 calls add_to_cart(D0001), step 2 returns HTTP 429
    const prevKey = process.env.GROQ_API_KEY;
    const prevModel = process.env.GROQ_MODEL;
    process.env.GROQ_API_KEY = 'gsk_mock_test_key_never_sent';
    process.env.GROQ_MODEL = 'openai/gpt-oss-120b';

    const realFetch = globalThis.fetch;
    let groqStep = 0;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith('https://api.groq.com/')) {
        groqStep += 1;
        if (groqStep === 1) {
          return new Response(
            JSON.stringify({
              usage: { prompt_tokens: 1200, completion_tokens: 60 },
              choices: [
                {
                  message: {
                    content: '',
                    tool_calls: [
                      {
                        id: 'call_mock_add_1',
                        type: 'function',
                        function: {
                          name: 'add_to_cart',
                          arguments: JSON.stringify({ dish_id: 'D0001', quantity: 1 }),
                        },
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            error: {
              code: 'rate_limit_exceeded',
              message: 'Rate limit reached (simulated 429 after add_to_cart).',
            },
          }),
          { status: 429, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return realFetch(input, init);
    };

    try {
      const result = await runGenieAgent({
        user,
        bearerToken: token,
        message: 'I have a cold and want something warm, veg, and light under ₹250',
        language: 'en',
        mcpUrl: MCP_URL,
        emit: () => {},
      });

      assert.equal(groqStep, 2, 'should have hit Groq step 1 (add_to_cart) then step 2 (429)');
      assert.ok(result.cart_total > 0, `expected real non-zero cart_total, got ${result.cart_total}`);
      assert.equal(result.awaiting_confirmation, true, 'expected awaiting_confirmation=true from preview_order');
      assert.ok(result.preview_confirmation_id, 'expected preview_confirmation_id');
      assert.ok(result.tool_calls.some((t) => t.tool === 'add_to_cart' && t.ok));
      assert.ok(result.tool_calls.some((t) => t.tool === 'view_cart' && t.ok));
      assert.ok(result.tool_calls.some((t) => t.tool === 'preview_order' && t.ok));
      assert.doesNotMatch(result.reply, /didn't change your cart/i, 'must NOT emit contradictory 0-match reply');
      assert.match(result.reply, /rate limit/i, 'should note the live model hit a rate limit');
      assert.match(result.reply, /yes/i, 'should ask user to confirm with "yes"');

      console.log('PASS: mid-turn 429 after add_to_cart returned real cart preview');
      console.log('  cart_total:', result.cart_total, 'confirmation_id:', result.preview_confirmation_id);
      console.log('  tools:', result.tool_calls.map((t) => t.tool).join(' -> '));
      console.log('  reply:', result.reply);
    } finally {
      globalThis.fetch = realFetch;
      if (prevKey === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = prevKey;
      if (prevModel === undefined) delete process.env.GROQ_MODEL;
      else process.env.GROQ_MODEL = prevModel;
    }
  } finally {
    srv.kill();
  }
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
