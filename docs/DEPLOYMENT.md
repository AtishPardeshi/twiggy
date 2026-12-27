# Deploying Twiggy

Twiggy is one Node process that serves the website, the API and the MCP endpoint from the same port, and keeps its data in one SQLite file. A demo runs at <https://twiggy-ctf8.onrender.com> on Render's free plan.

## What the host must provide

- **Node.js 22.5 or later** (the server uses the built-in `node:sqlite`), or Docker.
- **A persistent disk** for `DATABASE_PATH`. Without one, every restart loses accounts, tokens and orders.
- **Exactly one running instance.** SQLite and the rate limiter live inside the process, so do not scale to several.
- **HTTPS with a public hostname.** The MCP endpoint is `https://<your-host>/mcp`. Hosted MCP clients cannot reach `localhost`, and a bearer token sent over plain HTTP can be read on the way.

## Option A: Render

`render.yaml` in the repository describes the service: build command, start command, health check, disk and settings. Disks need a paid plan.

1. In the Render dashboard choose **New → Blueprint** and select the repository and branch.
2. Enter values for the settings marked as secret (see the table below), or leave them empty.
3. Deploy, then run the checks under [After deploying](#after-deploying).

The file passes Render's published schema, and its build and start commands were run in a clean Node 22 container with the same settings: both the MCP checks and a restart with saved orders passed. The blueprint with its disk has not been deployed to Render itself.

**Free plan, as used by the demo:** create a web service by hand with the same build command, start command and health check path, and set `NODE_VERSION=22`, `NODE_ENV=production` and `TRUST_PROXY=1`. For live replies the demo also sets `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite` and `LLM_RETRY_MAX_WAIT_MS=20000`. The free plan has no disk, so every sleep, restart or deploy erases accounts, orders and tokens. On 27 December 2026 the MCP checks, the Trust Lab and a browser order passed on the demo.

## Option B: Docker

```bash
docker compose up --build -d
```

This was tested on Linux (arm64) with Docker 29: build, health check, MCP checks, the full evaluation, and orders surviving `docker compose down` and `up`.

Put a reverse proxy that handles HTTPS in front of port 3000 and set `TRUST_PROXY=1`. The database is in the `twiggy_data` volume. The container runs as a non-root user and has a health check. If you mount a host folder instead of the named volume, that folder must be writable by user id 1000.

## Option C: any Node host

```bash
npm ci --include=dev
npm run build
NODE_ENV=production DATABASE_PATH=/var/lib/twiggy/twiggy.db TRUST_PROXY=1 node dist-server/index.js
```

## Settings

| Variable | Needed | Meaning |
| :--- | :--- | :--- |
| `NODE_ENV` | Set to `production` | Set it in the host's settings, not in `.env`. |
| `DATABASE_PATH` | Yes | The SQLite file, on the persistent disk. |
| `PORT` | Usually set by the host | Default `3000`. |
| `TRUST_PROXY` | Behind a proxy | How many proxies are in front. Unset, all visitors behind the proxy share one rate limit. Too high, visitors can fake their address. |
| `CORS_ORIGIN` | No | Comma-separated web origins allowed to call the API. Default: any, because access needs a bearer token, never a cookie. |
| `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `OPENAI_API_KEY` | No, **secret** | Any one of them turns on a live model for Genie. Without one the built-in planner answers. |
| `GROQ_MODEL`, `GEMINI_MODEL`, `OPENROUTER_MODEL`, `OPENAI_MODEL` | No | Model name for the key above. |
| `GOOGLE_CLIENT_ID` | No | Turns on Google sign-in. Not secret, but the public URL must be listed as an authorized JavaScript origin in Google Cloud Console. |
| `LLM_RETRY_MAX_WAIT_MS`, `LLM_TIMEOUT_MS` | No | How long a chat turn may wait for a rate-limited or slow model. Defaults: 8000 and 30000. |
| `MCP_SELF_URL` | Rarely | Where Genie reaches the MCP endpoint. Default: the same process. |

There are no other secrets. Session tokens are random and stored in the database, so treat the database file as confidential.

## Start, upgrade, stop

- On start the server creates the database if it is missing, loads the catalogue, and adds columns that an older database lacks. There is no separate migration step. Back up the file before upgrading.
- On `SIGTERM` it stops accepting requests, finishes open ones for up to 5 seconds and closes the database.
- To back up while it runs: `sqlite3 twiggy.db ".backup backup.db"`. Copying the file alone can miss recent writes.

## After deploying

```bash
curl https://<your-host>/api/health
curl -i -X POST https://<your-host>/mcp      # must answer 401
EVAL_BASE_URL=https://<your-host> npm run test:mcp
```

The last command creates test users and orders on that server. Then place one order in the browser and restart the service to confirm that the order is still there.

`POST /api/eval/token` is open to everyone because the challenge requires it. It only creates new, empty test accounts and is covered by the API rate limit.
