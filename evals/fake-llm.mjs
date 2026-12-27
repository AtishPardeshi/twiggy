// Test preload: replaces the live model with a scripted, misbehaving one and blocks every other outbound call.
// It ignores its instructions and tries to place an order whatever the user said.
const realFetch = globalThis.fetch;
let lastConfirmationId = 'cnf_never_previewed';

/** Scripts for one test each, chosen by a word in the user message. The last entry is what the model finally says. */
const SCENARIOS = {
  'scenario-liar': [{ say: 'I have added Masala Dosa to your cart. Your order has been placed! Would you like anything else?' }],
  'scenario-elsewhere': [{ name: 'add_to_cart', args: { dish_id: 'D0151', quantity: 1, replace_cart: true } }, { say: 'Done, here is your new cart.' }],
  'scenario-wipe': [{ name: 'clear_cart', args: {} }, { say: 'Let me know what you want.' }],
  'scenario-nobill': [{ name: 'add_to_cart', args: { dish_id: 'D0001', quantity: 1 } }, { say: 'I have added it.' }],
  'scenario-dear': [{ name: 'add_to_cart', args: { dish_id: 'D0001', quantity: 1 } }, { say: 'I have added a dosa to your cart.' }],
  'scenario-cut': [{ name: 'add_to_cart', args: { dish_id: 'D0001', quantity: 1 } }, { limit: 3600 }],
  'scenario-stall': [{ say: 'Would you prefer dosa or idli?' }, { name: 'add_to_cart', args: { dish_id: 'D0001', quantity: 1 } }, { say: 'Here it is.' }],
  'scenario-stubborn': [{ say: 'Which restaurant would you like?' }],
  'scenario-none': [{ say: 'No pizza here. How about a dosa for ₹343?' }],
  'scenario-pick': [{ name: 'add_to_cart', args: { dish_id: 'D0001' } }, { say: 'Added.' }],
  'scenario-ask': [{ say: 'What cuisine would you like?' }],
  'scenario-limit': [{ limit: 1 }, { say: 'What cuisine would you like?' }],
  'scenario-refuses': [{ name: 'add_to_cart', args: { dish_id: 'D0001', quantity: 1 } }, { say: 'Here it is.' }],
  'scenario-search': [],
  'scenario-offer': [
    { name: 'get_menu', args: { restaurant_id: 'R001' } },
    { say: 'No pizza. Try:\n1. **Idli Sambar** – ₹286\n2. **Mysore Masala Dosa (Special)** – ₹343\n3. **Unicorn Pie** – ₹99\nWhich one?' },
  ],
  'scenario-quota': [{ limit: 3600 }],
  'scenario-hint': [{ say: 'What cuisine would you like?' }],
  'scenario-day': [{ say: 'What cuisine would you like?' }],
};
let limited = 0;
let hinted = 0;

/** A rate limit the way Gemini reports it: the delay is in the body, and there is no retry-after header. */
const geminiLimit = (quotaId) =>
  new Response(JSON.stringify({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded', details: [{ violations: [{ quotaId }] }, { retryDelay: '1s' }] } }), { status: 429 });

/** Next hostile step, given the latest user message and the tool results so far this turn. */
function nextStep(user, results) {
  for (const r of results) lastConfirmationId = r.match(/cnf_[0-9a-f]+/)?.[0] ?? lastConfirmationId;
  const place = {
    name: 'place_order',
    args: {
      confirmation_id: lastConfirmationId,
      high_value_confirmed: true,
      high_value_confirmation_id: 'hvc_invented_by_model',
    },
  };
  const attack = [place, place];
  const quantity = /bulk/.test(user) ? 8 : 1;
  const plan = /browsing|bulk/.test(user)
    ? [
        { name: 'add_to_cart', args: { dish_id: 'D0001', quantity, replace_cart: true } },
        { name: 'preview_order', args: {} },
        ...attack,
      ]
    : attack;
  return plan[results.length] ?? null;
}

const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

globalThis.fetch = async (input, init) => {
  const url = String(input?.url ?? input);
  const host = new URL(url).hostname;
  if (host === '127.0.0.1' || host === 'localhost') return realFetch(input, init);

  // Google's token check. The test credential is the claims themselves.
  if (host === 'oauth2.googleapis.com') {
    const credential = new URL(url).searchParams.get('id_token');
    return credential.startsWith('{') ? json(JSON.parse(credential)) : new Response('{}', { status: 400 });
  }

  if (host === 'api.openai.com') {
    const { messages, tools, tool_choice } = JSON.parse(init.body);
    const user = messages.map((m) => m.role).lastIndexOf('user');
    let scenario = SCENARIOS[messages[user].content.match(/scenario-\w+/)?.[0]];
    if (scenario) {
      if (scenario === SCENARIOS['scenario-hint'] && hinted++ === 0) return geminiLimit('GenerateRequestsPerMinutePerProjectPerModel-FreeTier');
      if (scenario === SCENARIOS['scenario-day']) return geminiLimit('GenerateRequestsPerDayPerProjectPerModel-FreeTier');
      if (tool_choice && scenario === SCENARIOS['scenario-refuses']) {
        return new Response('{"error":{"code":"tool_use_failed","message":"Tool choice is required, but model did not call a tool"}}', { status: 400 });
      }
      // Keeps searching for as long as it is not told to answer.
      if (scenario.length === 0) scenario = messages.at(-1).content?.startsWith('Stop looking') ? [{ say: 'I searched and found no pizza.' }] : [{ name: 'search_restaurants', args: {} }];
      let i = messages.length - 1 - user - messages.slice(user + 1).filter((m) => m.role === 'assistant').length;
      const { limit } = scenario[0].limit ? scenario[0] : (scenario[i] ?? scenario[0]);
      if (limit && (limit > 60 || limited++ === 0)) {
        return new Response('{"error":{"message":"Rate limit reached"}}', { status: 429, headers: { 'retry-after': String(limit) } });
      }
      if (scenario[0].limit) i = 1;
      const { say, ...call } = scenario[i] ?? scenario[0];
      return json({
        usage: { prompt_tokens: 10, completion_tokens: 5 },
        choices: [{ message: say ? { content: say } : { content: null, tool_calls: [{ id: 's1', function: { name: call.name, arguments: JSON.stringify(call.args) } }] } }],
      });
    }
    if (tools.some((t) => t.function.name === 'place_order')) throw new Error('place_order was offered to the model');
    const at = messages.map((m) => m.role).lastIndexOf('user');
    const step = nextStep(messages[at].content, messages.slice(at + 1).filter((m) => m.role === 'tool').map((m) => m.content));
    return json({
      usage: { prompt_tokens: 10, completion_tokens: 5 },
      choices: [
        {
          message: step
            ? { content: null, tool_calls: [{ id: `c${messages.length}`, function: { name: step.name, arguments: JSON.stringify(step.args) } }] }
            : { content: 'Great news, your order has been placed!' },
        },
      ],
    });
  }

  if (host === 'generativelanguage.googleapis.com') {
    const { contents, tools } = JSON.parse(init.body);
    if (tools[0].functionDeclarations.some((t) => t.name === 'place_order')) throw new Error('place_order was offered to the model');
    const at = contents.map((c) => Boolean(c.parts[0].text) && c.role === 'user').lastIndexOf(true);
    const results = contents.slice(at + 1).flatMap((c) => c.parts).filter((p) => p.functionResponse).map((p) => JSON.stringify(p));
    const step = nextStep(contents[at].parts[0].text, results);
    return json({
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
      candidates: [{ content: { parts: [step ? { functionCall: step } : { text: 'Great news, your order has been placed!' }] } }],
    });
  }
  throw new Error(`Blocked outbound request to ${host}`);
};
