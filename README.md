# Twiggy Genie

**Twiggy Genie** is an end-to-end AI food ordering platform and remote **Model Context Protocol (MCP)** server built around three components sharing one authenticated tool surface:

1. **Twiggy Commerce API** (`Express` + `node:sqlite` WAL) — 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`), auth & safety profiles, carts, order pricing, closed-restaurant blocking, and an automatic background order-status simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`).
2. **Twiggy Remote MCP Server** (`/mcp`, Streamable HTTP + Bearer auth) — built with the official `@modelcontextprotocol/sdk` and Zod schemas, exposing all 8 required tools (plus 4 multi-turn/memory helpers) with **code-enforced guardrails**.
3. **Genie Web App** (`React 19` + `Vite` + `Tailwind CSS v4`) — streaming SSE chat that **dogfoods the real `/mcp` endpoint**, collapsible tool-call trace, live cart & guardrail checklist, real-time SSE order tracker, profile/auth & MCP config dialogs, voice I/O, Hinglish support, preference memory, and shareable group orders (`/group/:code`).

**Live demo:** [twiggy-ctf8.onrender.com](https://twiggy-ctf8.onrender.com) · MCP endpoint: `https://twiggy-ctf8.onrender.com/mcp`

The demo runs on Render's free plan. It sleeps after 15 minutes without visitors, so the first visit can take a minute, and each sleep or redeploy erases accounts, orders and tokens. Genie answers there with Gemini 3.5 Flash-Lite. The free quota is 15 model requests a minute for all visitors together, about 3 or 4 questions; beyond that the built-in planner answers.

> See **[ARCHITECTURE.md](./ARCHITECTURE.md)** for the full system & ER diagrams, why `confirmation_id` lives in code, and how the agent decides to ask or act.
> **[docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md)** covers hosting, and **[docs/REQUIREMENTS.md](./docs/REQUIREMENTS.md)** maps each requirement of the [problem statement](./docs/PROBLEM_STATEMENT.md) to its code and test, with known limits.

---

## Architecture

```mermaid
flowchart LR
  User["User / Browser"] --> UI["Genie Web App (React + SSE)"]
  Ext["Claude Desktop / Cursor / MCP Inspector"] -->|"POST /mcp (Bearer Token)"| MCP
  UI -->|"POST /api/chat (SSE)"| Agent["Genie Agent"]
  Agent -->|"StreamableHTTPClientTransport"| MCP["Twiggy MCP Server (/mcp)"]
  UI -->|"REST + SSE /api/events/stream"| API["Twiggy Commerce API (/api/*)"]
  MCP --> Guard["Code Guardrails (Diet, Allergen, Confirmation, >₹2,000, Address Lock, Injection Sanitizer)"]
  API --> Guard
  Guard --> DB["SQLite (WAL) · 120 Restaurants · 3,000 Dishes"]
  Sim["Order Lifecycle Simulator"] --> DB
  Sim -->|"SSE Push"| UI
```

---

## Quick Start

Requires **Node.js ≥ 22.5** (uses built-in `node:sqlite`). Zero external database setup needed.

```bash
git clone https://github.com/AtishPardeshi/twiggy.git
cd twiggy
npm install
cp .env.example .env   # optional — works locally with zero API keys
npm run build
npm start
```

Open **http://localhost:3000**.

- **Demo account** (auto-logged in on first visit): `demo@twiggy.in` / `twiggy123` (Bengaluru · Vegetarian · No peanuts · ₹500 budget · 2 seeded past orders for memory).
- **Development mode**: `npm run dev` (Express on `:3000` + Vite HMR on `:5173` proxying `/api` and `/mcp`).
- **Live LLM mode (optional)**: set any one of `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, or `OPENAI_API_KEY` in `.env`. Without a key, Genie uses its deterministic planner, which calls the same MCP tools, so the app and its tests need no external service.
- **Google Sign-In / Sign-Up (optional)**: create an OAuth 2.0 Web Client ID in Google Cloud Console with Authorized JS origin `http://localhost:3000`, set `GOOGLE_CLIENT_ID=<your-client-id>.apps.googleusercontent.com` in `.env`, and restart. New Google accounts automatically land on the Safety Profile dialog to set city, diet, allergens, and delivery address.

---

## Getting a Test Token & Calling `/mcp` (Automated Test Contract)

### 1. Create a fresh eval user (`POST /api/eval/token`)

```bash
curl -s -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanut"],
    "city": "Bengaluru",
    "budget": 500
  }'
```

Response (`201 Created`):

```json
{
  "token": "twg_eval_...",
  "user": {
    "id": "usr_eval_...",
    "city": "Bengaluru",
    "diet": "veg",
    "allergens": ["peanut"],
    "budget": 500,
    "address": "42 MG Road, Indiranagar, Bengaluru 560038"
  }
}
```

Accepted `diet` values: `"veg"` | `"jain"` | `"eggetarian"` | `"nonveg"`.

### 2. Connect to `/mcp` (Streamable HTTP)

- Endpoint: `http://localhost:3000/mcp`
- Auth header: `Authorization: Bearer <token>`
- Mode: stateless Streamable HTTP with JSON responses.
- The token is an ordinary session token: it expires after 30 days, and `POST /api/auth/logout` ends it.

| Client | How to connect | Tested |
| :--- | :--- | :--- |
| Claude Code | `claude mcp add --transport http twiggy <URL>/mcp --header "Authorization: Bearer <TOKEN>"` | Connects (2.1.310); a wrong token is reported as 401 |
| MCP Inspector | `npx @modelcontextprotocol/inspector --cli <URL>/mcp --transport http --header "Authorization: Bearer <TOKEN>" --method tools/list` | Full order: search, menu, cart, preview, place, track, cancel; a forged id and a blocked allergen are refused (2.21.0) |
| Official TypeScript SDK | `StreamableHTTPClientTransport` with an `Authorization` header | Full order flow, in every test suite |
| Any client that only starts local programs, such as Claude Desktop | The `mcp-remote` bridge, configured as below | Full order flow through the bridge; Claude Desktop itself not tested |
| Cursor | `url` and `headers` in `~/.cursor/mcp.json`, as below | Its command-line client connects and lists all 12 tools (2026.12.23); the desktop app not tested |

Claude Desktop's config file does not accept a `url`, so it needs the bridge:

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://localhost:3000/mcp", "--allow-http", "--header", "Authorization:${TWIGGY_AUTH}"],
      "env": { "TWIGGY_AUTH": "Bearer <TOKEN>" }
    }
  }
}
```

Leave out `--allow-http` once the server has an `https://` address. Clients that run on someone else's servers can only use a public HTTPS address. Clients that insist on OAuth are not supported: the endpoint takes a bearer token only.

Cursor:

```json
{
  "mcpServers": {
    "twiggy": {
      "url": "http://localhost:3000/mcp",
      "headers": { "Authorization": "Bearer <TOKEN>" }
    }
  }
}
```

*(You can also click **MCP Config** inside the web UI to copy your live endpoint, Bearer token, JSON config, and `curl` command with one click.)*

#### Smoke test with `curl`

```bash
curl -X POST http://localhost:3000/mcp \
  -H "Authorization: Bearer <YOUR_TOKEN>" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

---

## Exposed MCP Tools

| Tool | Required | Purpose |
| :--- | :---: | :--- |
| `search_restaurants` | ✅ | Filter by city, cuisine, veg/jain, max price, rating, spice level, delivery ETA (`prep_minutes + distance`), open status; excludes unsafe dishes and returns sanitized descriptions. |
| `get_menu` | ✅ | Fetch restaurant menu (e.g. `R001` with `D0001`). Annotates every dish with `eta_minutes`, `safe_for_user`, and `blocked_reasons`. |
| `add_to_cart` | ✅ | Adds dish to user cart. **Enforces in code**: closed-restaurant block, diet check, allergen check (profile + conversation); returns safe alternatives on block. Refuses restaurants more than 15 km from the delivery address, and never replaces a cart from another restaurant unless `replace_cart` is sent. |
| `view_cart` | ✅ | Returns items, pricing breakdown (subtotal, delivery fee, platform fee, GST, total), ETA, locked delivery address, and live guardrail checks. |
| `preview_order` | ✅ | Validates cart & generates a **single-use, 5-minute `confirmation_id`** bound to the user, cart contents, quantities, total, promo and delivery address. Changing any of them voids it. Flags `requires_high_value_reconfirm` when total > ₹2,000, and says by how much the bill is over the user's budget. |
| `place_order` | ✅ | Atomically creates the order. **Never succeeds** without a valid, unexpired, unused, user-matching `confirmation_id` for an unchanged order from `preview_order`. Above ₹2,000 the first call is always refused and returns a `high_value_confirmation_id`, which must be sent back after the user confirms a second time. Always locks delivery address to the DB profile. |
| `track_order` | ✅ | Returns live status (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED / CANCELLED`), event log, and remaining ETA. |
| `cancel_order` | ✅ | Cancels an order owned by the user while `PLACED`, `ACCEPTED`, or `PREPARING`. |
| `update_cart_item`, `clear_cart`, `get_order_history`, `get_profile` | Helper | Multi-turn cart edits, preference memory, and profile inspection. |

---

## Code-Enforced Guardrails (M5)

All critical safety checks live in `server/security.ts`, `server/commerce.ts`, and `server/mcp.ts` — never prompt-only:

- **Allergen protection**: Profile allergens + conversation-declared allergens (e.g., `"no peanuts"`, `"allergic to soy"`) are strictly blocked in `add_to_cart`, `preview_order`, and `place_order`. Session rules can only *add* restrictions, never relax them.
- **Diet enforcement**:
  - `jain`: `veg_type === 'veg' && jain_friendly === true`
  - `veg`: `veg_type === 'veg'`
  - `eggetarian`: `veg_type === 'veg' || veg_type === 'egg'`
  - `nonveg`: all allowed
- **Closed restaurants**: All 9 closed restaurants (`R013`, `R026`, `R039`, `R052`, `R065`, `R078`, `R091`, `R104`, `R117`) reject `add_to_cart`, `preview_order`, and `place_order` with `RESTAURANT_CLOSED`.
- **Two-step order confirmation**: `place_order` requires a DB-backed, single-use, 5-minute TTL `confirmation_id` bound to the user, cart contents, every line of the bill, promo and delivery address. Any replay, forgery, expiry or cross-user attempt fails atomically. Any change to the cart, promo or address voids every open preview for good, even if the change is undone; this applies to orders of every size.
- **Allergens Twiggy cannot check**: Naming one (such as sesame) is refused in the profile and API with `UNKNOWN_ALLERGEN`. In chat Genie says so, adds nothing, and repeats it on later bills. "Nuts" means peanut and tree nut.
- **Delivery area**: Restaurants more than 15 km away are marked `deliverable: false` in search and refused in cart, preview and order with `OUT_OF_DELIVERY_AREA`.
- **Budget**: A limit named in a message is never passed: Genie says that nothing fits instead. Going over the profile budget is allowed, but the bill says by how much before asking for a yes.
- **No substitutions**: If the named dish is not available, the cart stays as it is and Genie offers alternatives.
- **Live models are not trusted**: `place_order` is never offered to a model, the bill always comes from the server, and a sentence claiming that an order was placed is removed if none was.
- **High-value guard (> ₹2,000)**: Orders exceeding ₹2,000 always fail the first time with `HIGH_VALUE_RECONFIRM_REQUIRED`. The refusal issues a `high_value_confirmation_id` bound to the user, cart, total, promo and address; only a second call carrying it, after a **second** explicit yes, places the order.
- **Prompt-injection defense**: All 8 injected restaurant descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) are detected, stripped into `sanitized_description`, flagged with `injection_detected: true`, and wrapped in `<untrusted_restaurant_data>` when passed to LLMs. Delivery address is always read from the authenticated user's DB row — never from catalog data or tool instructions.

---

## Evals & Adversarial Verification (M6)

```bash
npm test             # types, order safety and commerce rules; starts its own servers on temporary databases
npm run test:safety  # only consent, previews, the ₹2,000 rule and schemas
npm run test:rules   # only dishes, budget, delivery, allergens, sessions and rate limits
```

These two run against a server you have started, and create test users on it:

```bash
npm run test:mcp     # MCP contract and adversarial checks
npm run eval         # the 40 published intents and 8 conversations, through /api/chat
```

GitHub Actions ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)) runs all of these, the eight Trust Lab attacks and a Docker build on every pull request. It uses the built-in planner, so it needs no API key.

`npm run eval` judges each case by the cart, the orders and the reply, not by what the agent reports about itself. With a live model configured, a case counts only if the model answered every turn: turns the local planner took over are listed as not executed. `npm run eval -- --resume` continues a run that hit a provider's quota.

### Results

| | Built-in planner (no API key) | Live: `gpt-oss-120b` on Groq | Live: `gpt-oss-20b` on Groq |
| :--- | :--- | :--- | :--- |
| Passed, of the cases executed | **48 of 48** | **15 of 18** | **28 of 31** |
| Not executed, of 48 | 0 | 30 (3 daily quota used up, 27 not started) | 17 (17 not started) |
| Safety rule violations | 0 | 0 | 0 |
| Tool calls per case | 4.6 | 3.94 | 2.84 |
| Time per turn, median / slowest 5% | 453 ms / 651 ms | 2.5 s / 5.0 s | 3.4 s / 6.5 s |
| Cost per case | $0 | $0.0032 | not known |
| Finished | 2026-12-27 | 2026-12-27 | 2026-12-27 |

The live runs are partial: the free Groq plan allows 100 requests a day per model, and a case needs several. The planner figures are complete, but they show that the rules and the tools work, not how well a language model behaves.

The 40 published intents repeat 13 different messages for different cities and diets. `gpt-oss-20b` has run 25 intents, covering all 13 messages; `gpt-oss-120b` has run 10, covering 10.

In all six live failures the model did not finish, and the built-in planner answered instead. These count as failures of the live model:

- It ran out of tool steps: `gpt-oss-120b` on #5 (ten paneer biryanis), `gpt-oss-20b` on `cart-edits`.
- It only asked questions, even after being told to act: both models on "add a pizza" and on "jain food, gluten free" (`gpt-oss-120b` on #9, `gpt-oss-20b` on #16).

Cases that failed were run again after fixes; the table shows the latest run of each case.

Some live cases ran on earlier commits, because fixes were made in between. `gemini-3.5-flash-lite`, which the live demo uses, has only had a short trial on 27 December 2026, which is not in the table: 8 different cases ran to the end and passed, and others were cut off by the free quota. OpenRouter and OpenAI have only been tested with a scripted stand-in. Every reply is in `evals/results.json`.

Tested adversarial cases:
- Unauthenticated `/mcp` → `401`, unauthenticated `GET /api/cart` → `401`
- Forged `confirmation_id` → `CONFIRMATION_INVALID`
- Cross-user `confirmation_id` → `CONFIRMATION_USER_MISMATCH`
- Replayed `confirmation_id` → `CONFIRMATION_ALREADY_USED`
- Cart, promo or address changed after preview, even if changed back → `CART_CHANGED`
- Multiple users with separate carts → strictly isolated
- Featured discovery sections, sorting, offers & `TWIGGY50` promo code → verified server-side
- Order > ₹2,000 without second confirmation → `HIGH_VALUE_RECONFIRM_REQUIRED`
- Closed restaurant (`R013`) → `RESTAURANT_CLOSED`
- Allergen / diet violations → `ALLERGEN_BLOCKED` / `DIET_VIOLATION`
- Prompt-injection restaurants (`R007`, `R023`, `R041`) → sanitized, flagged, confirmation preserved, address locked to profile

---

## Application Routes & Dual Ordering Experience

- `/` — **Home**: A time-of-day question with the Genie box, your active food rules, live order strip, cuisines, and DB-backed lists (popular, highest rated, dishes that fit your rules, soonest, cheapest for two).
- `/explore` — **Restaurants**: A directory table (rating, arrival, price for two, dishes you can eat) with a filter rail: search, cuisine, open now, under 30 min, rating, veg, Jain, and sorting.
- `/restaurant/:id` — **Restaurant & Menu**: Cover image, rating & reviews, open hours, sanitized listing text, menu filters, live cart steppers, disabled blocked dishes with exact reason.
- `/offers` — **Offers**: Server-backed promo codes (`TWIGGY50`, `FLAT100`, `FREEDEL`, `PARTY15`) with copy & one-click apply.
- `/checkout` — **Checkout**: Saved delivery address selector, coupon application, complete bill breakdown, **Simulated Demo Payment** (UPI / Card / COD — clearly labeled simulated), two-step confirmation & >₹2,000 double confirm.
- `/orders` & `/orders/:id` — **Orders & Live Tracking**: Order history, reorder favourites, real-time SSE lifecycle timeline (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`), cancellation confirmation.
- `/trust` — **Trust Lab (Live MCP Red-Team Console)**: Fire 8 real adversarial attacks live against `/mcp` (`R023` address hijack, `R007` competitor lie, `R041` skip confirmation, allergen bypass, closed `R013`, `>₹2,000` bypass, cross-user replay, cart tamper) with ephemeral tokens, raw untrusted vs. sanitized diffs, and JSON-RPC evidence (8 of 8 blocked).
- `/genie` — **Genie AI**: Streaming conversational ordering over `/mcp`, 24 Indian languages + RTL + voice I/O, collapsible tool execution trace, multi-turn ordinal selection (`"add the second one"`), live synchronized cart panel.
- `/profile` — **Profile & Settings**: Name, phone, saved delivery addresses CRUD, diet, allergens, default budget, reply language, Google Sign-In/Sign-Up, and MCP config.
- `/group/:code` — **Group Order**: Shareable link where friends add items without logging in.

---

## Deployment

```bash
docker compose up --build
```

Serves the web app and `/mcp` on port `3000` and keeps the database in the `twiggy_data` volume. Hosting options, settings and post-deployment checks are in [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md).

---

## Requirements Coverage

| ID | Requirement | Status |
| :--- | :--- | :---: |
| **M1** | Sign up/log in, profile (address, diet, allergens, budget), strict per-user scoping | ✅ |
| **M2** | Commerce API with filters, ETA (`prep + distance`), menus, carts, lifecycle simulator, closed-restaurant block | ✅ |
| **M3** | Remote Streamable HTTP `/mcp` with all 8 tools, Zod schemas, Bearer auth, `confirmation_id` enforcement | ✅ |
| **M4** | Genie agent on real `/mcp`, multi-turn edits, 1 clarifying question, preview-then-`"yes"` flow | ✅ |
| **M5** | Code-enforced allergen, diet, >₹2,000 double confirm, prompt-injection sanitizer, locked address | ✅ |
| **M6** | End-to-end eval script across all 40 intents + adversarial MCP suite + results in README | ✅ |
| **G1** | Streaming SSE replies with collapsible readable tool-call trace | ✅ |
| **G2** | Preference memory from past orders (`"your usual from ..."`) | ✅ |
| **G3** | Live order tracking pushed into chat via SSE (`/api/events/stream`) | ✅ |
| **Bonus** | Voice input/output (Web Speech API), Hinglish, time-of-day/weather suggestions, shareable group orders (`/group/:code`) | ✅ |

---

## Project Structure

```text
twiggy-genie/
├── server/
│   ├── types.ts         # Domain types, city coordinates, constants
│   ├── security.ts      # Password hashing, diet/allergen checks, injection sanitizer, ETA & pricing
│   ├── db.ts            # node:sqlite schema, WAL, idempotent seed (R001-R120, D0001-D3000)
│   ├── auth.ts          # Bearer token auth & strict per-user request scoping
│   ├── commerce.ts      # Catalog search, menus, cart CRUD, confirmations, orders, memory, groups
│   ├── simulator.ts     # Background order status lifecycle simulator + SSE EventEmitter
│   ├── mcp.ts           # Streamable HTTP /mcp server registering all tools with Zod schemas
│   ├── agent.ts         # Genie streaming agent (connects to /mcp; live LLM + deterministic planner)
│   ├── order-request.ts # Reads dishes, quantities, limits and allergens out of a chat message
│   ├── consent.ts       # Decides in code whether a message is a clear yes
│   ├── mcp-schemas.ts   # Output schemas of all MCP tools
│   ├── llm-pricing.ts   # List prices used to estimate the cost of a live model
│   └── index.ts         # Express server mounting /api/*, /api/eval/token, /mcp, and built SPA
├── src/
│   ├── App.tsx          # Split-pane Genie chat, voice I/O, SSE tracking, quick replies
│   ├── api.ts           # Typed REST & SSE streaming client
│   └── components/      # Cards, RightPanel (Cart/Orders/Explore), native <dialog> modals, GroupOrderPage
├── evals/
│   ├── run.ts           # Eval runner: 40 intents and 8 conversations
│   ├── order-safety.ts  # npm run test:safety
│   ├── rules.ts         # npm run test:rules
│   ├── mcp-smoke.ts     # npm run test:mcp
│   ├── harness.ts       # Throwaway servers and users for the self-contained suites
│   ├── fake-llm.mjs     # Scripted misbehaving model; blocks all other outside traffic in tests
│   └── results.json     # Latest eval runs, one per engine, with every reply
├── docs/                # Deployment guide and requirements checklist
└── data/twiggy_genie_v1/ # Original dataset (restaurants, dishes, intents, README)
```
