/** Shared by the self-contained suites: throwaway servers on temporary databases, with no outside network. */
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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'twiggy-test-'));

export type Json = Record<string, any>;
export interface Server { name: string; base: string; db: DatabaseSync; proc: ChildProcess; log: () => string }

async function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address() as net.AddressInfo;
      s.close(() => resolve(port));
    });
  });
}

export async function startServer(name: string, env: Record<string, string>): Promise<Server> {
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
      const server = { name, base, db, proc, log: () => fs.readFileSync(path.join(TMP, `${name}.log`), 'utf8') };
      running.push(server);
      return server;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  proc.kill();
  throw new Error(`${name} did not start:\n${fs.readFileSync(path.join(TMP, `${name}.log`), 'utf8')}`);
}

export class User {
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

const running: Server[] = [];
let passed = 0;
const failures: string[] = [];
export async function check(name: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failures.push(name);
    console.log(`  [FAIL] ${name}\n         ${err instanceof Error ? err.message.split('\n').slice(0, 6).join('\n         ') : err}`);
  }
}

/** Stops the servers, removes their databases, prints the tally and exits. */
export function finish(suite: string): never {
  for (const s of running) {
    s.db.close();
    s.proc.kill();
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(failures.length ? `\n${failures.length} FAILED, ${passed} passed\n` : `\nAll ${passed} ${suite} checks PASSED.\n`);
  process.exit(failures.length ? 1 : 0);
}
