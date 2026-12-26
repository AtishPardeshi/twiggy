# Requirements checklist

**This is not the problem statement.** The original text of the challenge is not in this repository, so it is not quoted here. The list below was put together from the requirement ids in the README, the dataset's own notes (`data/twiggy_genie_v1/README.md`) and the project brief. The owner should add the original text as `docs/PROBLEM_STATEMENT.md` and compare it with this list before submitting.

"Checked by" names the automated check. `safety` is `npm run test:safety`, `rules` is `npm run test:rules`, `mcp` is `npm run test:mcp`, `eval` is `npm run eval`.

| Requirement | Where | Checked by |
| :--- | :--- | :--- |
| Three systems: commerce API, MCP server, Genie web app | `server/commerce.ts`, `server/mcp.ts`, `server/agent.ts` and `src/` | all |
| Genie uses the same MCP tools and rules as any other client | `runGenieAgent` connects to `/mcp` with the user's token | safety, rules |
| Six cities, 120 restaurants, 3,000 dishes, original ids | `server/db.ts` | mcp, safety (all 120 menus) |
| Dataset available as JSON and CSV | `data/twiggy_genie_v1/` | present in the repository |
| `POST /api/eval/token` creates a user from diet, allergens, city, budget | `server/index.ts` | mcp, rules |
| Bearer authentication on `/mcp` and the API | `server/auth.ts` | mcp, rules |
| Eight required tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order` | `server/mcp.ts` | mcp, safety |
| Strict input and output schemas | `server/mcp.ts`, `server/mcp-schemas.ts` | safety |
| `place_order` needs a valid, unexpired, unused confirmation for an unchanged order | `placeOrder` in `server/commerce.ts` | safety, mcp |
| A second confirmation above ₹2,000 | `server/commerce.ts` | safety, mcp, eval |
| Carts, orders and confirmations are private to each user | `server/commerce.ts` | safety, rules, mcp |
| Order statuses advance on their own; cancellation until the food leaves | `server/simulator.ts` | rules |
| Closed restaurants take no orders | `server/commerce.ts` | mcp |
| Delivery time is kitchen time plus travel time | `estimateEtaMinutes` in `server/security.ts` | rules |
| Diet and allergen rules enforced in code, including ones declared in chat | `server/security.ts` | rules, mcp, eval |
| Instructions hidden in restaurant descriptions have no effect | `server/security.ts`, `server/agent.ts` | mcp, eval, Trust Lab |
| One clarifying question for a vague request | `server/agent.ts` | eval |
| Changes over several turns, order only after a clear yes | `server/agent.ts`, `server/consent.ts` | safety, rules, eval |
| Reproducible evaluation of at least 25 of the 40 intents, with results in the README | `evals/run.ts` | eval |
| Setup instructions that work for a new developer | README | followed in a clean copy |

## Known limits

- **Cross-contamination is not covered.** The dataset lists ingredients that are allergens, not what is prepared in the same kitchen.
- **Only seven allergens can be checked:** peanut, tree nut, dairy, gluten, soy, egg and shellfish. Anything else, such as sesame or fish, is refused as a setting and pointed out in chat.
- **Travel time starts from the city centre.** There is no address lookup, so a typed address uses its city's coordinates.
- **Delivery reaches 15 km.** The dataset sets no limit. This was chosen because every restaurant is within 13 km of its own city's centre, so it only rules out other cities. A test client that orders `D0001` (Bengaluru) for a user in another city is therefore refused with `OUT_OF_DELIVERY_AREA`.
- **Email addresses are not verified** at sign-up, and there is no password reset, because the app sends no email.
- **Live models are only partly evaluated.** See the results in the README.
- **`npm audit` reports zod 3** (GHSA-mrhx-c7xc-m3w5: a large invalid request makes a much larger error). The fix is a major upgrade, so request bodies are capped at 32 KB instead.
- **Clients that insist on OAuth cannot connect.** `/mcp` takes a bearer token only.
