import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { z } from 'zod';
import { closeDb, getDb } from './db.js';
import {
  createSession,
  extractBearerToken,
  extractStreamToken,
  getUserById,
  getUserByToken,
  requireAuth,
  revokeSession,
  rowToUserProfile,
} from './auth.js';
import {
  addGroupOrderItem,
  addToCart,
  applyPromoCode,
  cancelOrder,
  clearCart,
  clearSessionDiet,
  CommerceError,
  createAddress,
  createGroupOrder,
  deleteAddress,
  getActiveRestrictions,
  getContextualSuggestions,
  getFeaturedSections,
  getGroupOrder,
  getMenu,
  getOrderById,
  getUserMemory,
  importGroupOrderToCart,
  listAddresses,
  listCitiesAndCuisines,
  listOffers,
  listOrders,
  orderEvents,
  placeOrder,
  previewOrder,
  removePromoCode,
  requireAllergens,
  requireCity,
  searchRestaurants,
  setDefaultAddress,
  updateCartItemQuantity,
  viewCart,
  type SortOption,
} from './commerce.js';
import { createRateLimiter, requestLogger, securityHeaders } from './middleware.js';
import { mountMcpEndpoint } from './mcp.js';
import {
  clearChatHistory,
  getActiveProviderInfo,
  getChatHistory,
  runGenieAgent,
} from './agent.js';
import { startOrderSimulator, stopOrderSimulator } from './simulator.js';
import { RED_TEAM_SCENARIOS, runAllRedTeamProbes, runRedTeamProbe, type RedTeamScenarioId } from './redteam.js';
import { getSafeAlternatives } from './commerce.js';
import {
  generateId,
  generateOpaqueToken,
  hashPassword,
  verifyPassword,
} from './security.js';
import {
  ALL_ALLERGENS,
  ALL_DIETS,
  CITY_COORDS,
  type Allergen,
  type Diet,
  type OrderView,
} from './types.js';
import { getLanguageMeta, INDIAN_LANGUAGES, LANGUAGE_CODES } from './i18n.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

// Load .env if present (ENOENT-safe; never overwrites explicitly exported env vars)
try {
  process.loadEnvFile(path.join(PROJECT_ROOT, '.env'));
} catch (err) {
  if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
    throw err;
  }
}

const app = express();
app.disable('x-powered-by');
// Behind a reverse proxy every request seems to come from the proxy, so all users would share one rate limit.
// Set TRUST_PROXY to the number of proxies in front. Unset, X-Forwarded-For is ignored because clients can forge it.
const proxyHops = Number(process.env.TRUST_PROXY || 0);
if (Number.isInteger(proxyHops) && proxyHops > 0) app.set('trust proxy', proxyHops);

// Auth is a bearer header, never a cookie, so other origins gain nothing by calling. CORS_ORIGIN can still narrow it.
const allowedOrigins = process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()).filter(Boolean);
app.use(cors(allowedOrigins?.length ? { origin: allowedOrigins } : {}));
app.use(securityHeaders);
app.use(requestLogger);

const authLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 120, keyPrefix: 'auth' });
const apiLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 600, keyPrefix: 'api' });
const loginLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  maxRequests: 20,
  keyPrefix: 'login',
  key: (req) => `${req.ip}:${String((req.body as { email?: unknown } | undefined)?.email ?? '').trim().toLowerCase()}`,
});
// Every chat turn can cost several model calls, so it has its own limit per account.
const chatLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 40, keyPrefix: 'chat', key: (req) => req.user?.id });
const mcpLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 900,
  keyPrefix: 'mcp',
  key: (req) => {
    const token = extractBearerToken(req);
    return getUserByToken(token)?.id;
  },
});
app.use('/api/auth', authLimiter);
app.use('/api', apiLimiter);
app.use('/mcp', mcpLimiter);
// Far more than any real request needs. Lists also carry a maximum length, so that zod stops at the length instead of
// writing an error for every invalid item (GHSA-mrhx-c7xc-m3w5).
app.use(express.json({ limit: '32kb' }));

// Ensure DB is initialized and seeded at startup
getDb();

const EvalProfileSchema = z.object({
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).default('veg'),
  allergens: z.array(z.string()).max(50).default([]),
  city: z.string().min(1).default('Bengaluru'),
  budget: z.number().positive().optional().default(500),
  address: z.string().optional(),
  name: z.string().optional(),
});

function handleError(res: Response, err: unknown): void {
  if (err instanceof CommerceError) {
    res.status(err.statusCode).json({
      error: err.message,
      error_code: err.code,
      details: err.details ?? {},
    });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: 'Validation error',
      error_code: 'VALIDATION_ERROR',
      details: err.flatten(),
    });
    return;
  }
  console.error('[api] error:', err);
  res.status(500).json({ error: 'Internal server error' });
}

// ---------- Health & Meta ----------
app.get('/api/health', (_req, res) => {
  const db = getDb();
  const rCount = (db.prepare('SELECT COUNT(*) as c FROM restaurants').get() as { c: number }).c;
  const dCount = (db.prepare('SELECT COUNT(*) as c FROM dishes').get() as { c: number }).c;
  const provider = getActiveProviderInfo();
  res.json({
    ok: true,
    service: 'twiggy-genie',
    restaurants: rCount,
    dishes: dCount,
    mcp_endpoint: '/mcp',
    agent: provider,
  });
});

app.get('/api/meta', (_req, res) => {
  res.json({
    ...listCitiesAndCuisines(),
    diets: ALL_DIETS,
    allergens: ALL_ALLERGENS,
    languages: INDIAN_LANGUAGES,
    google_client_id: process.env.GOOGLE_CLIENT_ID?.trim() || null,
    agent: getActiveProviderInfo(),
  });
});

// ---------- REQUIRED CONTRACT: POST /api/eval/token ----------
app.post('/api/eval/token', (req, res) => {
  try {
    const parsed = EvalProfileSchema.parse(req.body ?? {});
    const cityKey = requireCity(parsed.city);
    const coords = CITY_COORDS[cityKey];
    const userId = generateId('usr_eval');
    const email = `${userId}@eval.twiggy.local`;
    const now = new Date().toISOString();
    const allergens: Allergen[] = requireAllergens(parsed.allergens);
    const diet: Diet = parsed.diet;

    const db = getDb();
    db.prepare(`
      INSERT INTO users (
        id, email, password_hash, name, city, address, lat, lng, diet, allergens_json, budget, is_eval, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(
      userId,
      email,
      hashPassword(generateOpaqueToken('pw')),
      parsed.name?.trim() || `Eval User (${diet})`,
      cityKey,
      parsed.address?.trim() || coords.address,
      coords.lat,
      coords.lng,
      diet,
      JSON.stringify(allergens),
      Math.round(parsed.budget),
      now,
    );

    const token = createSession(userId, 'twg_eval');

    res.status(201).json({
      token,
      user: {
        id: userId,
        city: cityKey,
        diet,
        allergens,
        budget: Math.round(parsed.budget),
        address: parsed.address?.trim() || coords.address,
      },
    });
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Auth & Profile (M1) ----------
app.post('/api/auth/signup', (req, res) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(6),
      name: z.string().min(1).max(80),
      city: z.string().default('Bengaluru'),
      address: z.string().max(300).optional(),
      diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).default('veg'),
      allergens: z.array(z.string()).max(50).default([]),
      budget: z.number().positive().default(500),
    });
    const data = schema.parse(req.body);
    const db = getDb();
    const existing = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)')
      .get(data.email.trim());
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const cityKey = requireCity(data.city);
    const coords = CITY_COORDS[cityKey];
    const userId = generateId('usr');
    const now = new Date().toISOString();
    const allergens = requireAllergens(data.allergens);

    db.prepare(`
      INSERT INTO users (
        id, email, password_hash, name, city, address, lat, lng, diet, allergens_json, budget, is_eval, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      userId,
      data.email.trim().toLowerCase(),
      hashPassword(data.password),
      data.name.trim(),
      cityKey,
      data.address?.trim() || coords.address,
      coords.lat,
      coords.lng,
      data.diet,
      JSON.stringify(allergens),
      Math.round(data.budget),
      now,
    );

    const token = createSession(userId, 'twg');
    const user = getUserById(userId)!;
    res.status(201).json({ token, user });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/auth/login', loginLimiter, (req, res) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(1),
    });
    const data = schema.parse(req.body);
    const db = getDb();
    const row = db
      .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
      .get(data.email.trim()) as (Record<string, unknown> & { password_hash: string; id: string }) | undefined;

    if (!row || !verifyPassword(data.password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSession(row.id, 'twg');

    const user = rowToUserProfile(row as never);
    res.json({ token, user });
  } catch (err) {
    handleError(res, err);
  }
});

/** Signs this token out everywhere it is used, MCP clients included. */
app.post('/api/auth/logout', requireAuth, (req, res) => {
  revokeSession(req.token!);
  res.json({ ok: true });
});

app.post('/api/auth/google', async (req, res) => {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!clientId) {
      res.status(503).json({
        error: 'Google sign-in is not configured yet. Set GOOGLE_CLIENT_ID in .env and restart the server.',
        error_code: 'GOOGLE_NOT_CONFIGURED',
      });
      return;
    }

    const schema = z.object({
      credential: z.string().min(20),
      city: z.string().optional(),
      diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
      allergens: z.array(z.string()).max(50).optional(),
      budget: z.number().positive().optional(),
    });
    const data = schema.parse(req.body);

    const verifyResp = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(data.credential)}`,
    );
    if (!verifyResp.ok) {
      res.status(401).json({
        error: 'Invalid or expired Google ID token.',
        error_code: 'GOOGLE_TOKEN_INVALID',
      });
      return;
    }

    const claims = (await verifyResp.json()) as {
      aud?: string;
      iss?: string;
      sub?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      picture?: string;
      exp?: string | number;
    };

    const validIss =
      claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
    const emailVerified = claims.email_verified === true || claims.email_verified === 'true';
    const expSec = Number(claims.exp ?? 0);

    if (claims.aud !== clientId || !validIss || !emailVerified || !claims.sub || !claims.email || expSec * 1000 < Date.now()) {
      res.status(401).json({
        error: 'Google token verification failed (audience, issuer, verification, or expiry mismatch).',
        error_code: 'GOOGLE_CLAIMS_INVALID',
      });
      return;
    }

    const db = getDb();
    const emailLower = claims.email.trim().toLowerCase();
    const byGoogle = db.prepare('SELECT id FROM users WHERE google_sub = ?').get(claims.sub) as { id: string } | undefined;
    const byEmail = byGoogle
      ? undefined
      : (db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(emailLower) as { id: string } | undefined);
    // Twiggy never verified who signed up with this address, so whoever did must first show that the account is
    // theirs. Linking on the email alone would hand a Google user an account somebody else still has the password to.
    if (byEmail && getUserByToken(extractBearerToken(req))?.id !== byEmail.id) {
      res.status(409).json({
        error: 'An account with this email already exists. Log in with its password first, then continue with Google to link them.',
        error_code: 'ACCOUNT_LINK_REQUIRED',
      });
      return;
    }
    const existing = byGoogle ?? byEmail;

    const now = new Date().toISOString();
    let isNewUser = false;
    let userId: string;

    if (existing) {
      userId = existing.id;
      db.prepare(`
        UPDATE users
        SET google_sub = ?, avatar_url = COALESCE(?, avatar_url),
            auth_provider = CASE WHEN auth_provider = 'local' THEN 'google' ELSE auth_provider END
        WHERE id = ?
      `).run(claims.sub, claims.picture ?? null, userId);
    } else {
      isNewUser = true;
      userId = generateId('usr_g');
      const cityKey = data.city ? requireCity(data.city) : 'Bengaluru';
      const coords = CITY_COORDS[cityKey];
      const allergens = requireAllergens(data.allergens ?? []);

      db.prepare(`
        INSERT INTO users (
          id, email, password_hash, name, city, address, lat, lng,
          diet, allergens_json, budget, is_eval, auth_provider, google_sub, avatar_url, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'google', ?, ?, ?)
      `).run(
        userId,
        emailLower,
        hashPassword(generateOpaqueToken('g_pw')),
        (claims.name?.trim() || emailLower.split('@')[0]).slice(0, 80),
        cityKey,
        coords.address,
        coords.lat,
        coords.lng,
        data.diet ?? 'veg',
        JSON.stringify(allergens),
        Math.round(data.budget ?? 500),
        claims.sub,
        claims.picture ?? null,
        now,
      );
    }

    const token = createSession(userId, 'twg_g');

    const user = getUserById(userId)!;
    res.status(isNewUser ? 201 : 200).json({ token, user, is_new_user: isNewUser });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/auth/demo', (_req, res) => {
  try {
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM users WHERE email = 'demo@twiggy.in'")
      .get() as (Record<string, unknown> & { id: string }) | undefined;
    if (!row) {
      res.status(404).json({ error: 'Demo user not initialized.' });
      return;
    }
    const token = createSession(row.id, 'twg_demo');
    res.json({ token, user: rowToUserProfile(row as never) });
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/profile', requireAuth, (req, res) => {
  res.json({ user: req.user, token: req.token });
});

app.put('/api/profile', requireAuth, (req, res) => {
  try {
    const schema = z.object({
      name: z.string().min(1).max(80).optional(),
      phone: z.string().max(24).optional(),
      city: z.string().optional(),
      address: z.string().min(3).max(300).optional(),
      diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
      allergens: z.array(z.string()).max(50).optional(),
      budget: z.number().positive().max(50000).optional(),
      language: z.string().optional(),
    });
    const data = schema.parse(req.body);
    const current = req.user!;
    const cityKey = data.city ? requireCity(data.city) : current.city;
    const cityChanged = cityKey !== current.city;
    const nextAddress = data.address?.trim() || (cityChanged ? CITY_COORDS[cityKey].address : current.address);
    // Coordinates belong to the address: saving a name or a budget must not move the delivery point.
    const coords = cityChanged || nextAddress !== current.address ? (CITY_COORDS[cityKey] ?? current) : current;
    const nextAllergens = data.allergens ? requireAllergens(data.allergens) : current.allergens;
    const nextLang = data.language && LANGUAGE_CODES.has(data.language) ? data.language : (current.language ?? 'en');
    const nextPhone = data.phone !== undefined ? data.phone.trim() : (current.phone ?? '');

    const db = getDb();
    db.prepare(`
      UPDATE users
      SET name = ?, phone = ?, city = ?, address = ?, lat = ?, lng = ?, diet = ?, allergens_json = ?, budget = ?, language = ?
      WHERE id = ?
    `).run(
      data.name?.trim() || current.name,
      nextPhone,
      cityKey,
      nextAddress,
      coords.lat,
      coords.lng,
      data.diet ?? current.diet,
      JSON.stringify(nextAllergens),
      Math.round(data.budget ?? current.budget),
      nextLang,
      current.id,
    );

    if (data.diet && data.diet !== current.diet) clearSessionDiet(current.id);

    const updated = getUserById(current.id)!;
    res.json({ user: updated });
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/restrictions', requireAuth, (req, res) => {
  res.json({ restrictions: getActiveRestrictions(req.user!) });
});

// ---------- Addresses & Offers ----------
app.get('/api/addresses', requireAuth, (req, res) => {
  res.json({ addresses: listAddresses(req.user!) });
});

app.post('/api/addresses', requireAuth, (req, res) => {
  try {
    const schema = z.object({
      label: z.string().min(1).max(30),
      address: z.string().min(5).max(300),
      city: z.string().min(1),
      set_default: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    const addresses = createAddress(req.user!, data);
    const updatedUser = getUserById(req.user!.id)!;
    res.status(201).json({ addresses, user: updatedUser });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/addresses/:id/default', requireAuth, (req, res) => {
  try {
    const addresses = setDefaultAddress(req.user!, String(req.params.id));
    const updatedUser = getUserById(req.user!.id)!;
    res.json({ addresses, user: updatedUser });
  } catch (err) {
    handleError(res, err);
  }
});

app.delete('/api/addresses/:id', requireAuth, (req, res) => {
  try {
    const addresses = deleteAddress(req.user!, String(req.params.id));
    res.json({ addresses });
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/offers', (_req, res) => {
  res.json({ offers: listOffers() });
});

// ---------- Commerce REST API (M2) ----------
app.get('/api/restaurants/featured', requireAuth, (req, res) => {
  try {
    res.json(getFeaturedSections(req.user!));
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/restaurants', requireAuth, (req, res) => {
  try {
    const q = req.query;
    const allowedSorts = new Set(['relevance', 'rating', 'delivery_time', 'price_asc', 'price_desc']);
    const sort = typeof q.sort === 'string' && allowedSorts.has(q.sort) ? (q.sort as SortOption) : 'relevance';
    const restaurants = searchRestaurants(req.user!, {
      query: typeof q.q === 'string' ? q.q : undefined,
      city: typeof q.city === 'string' ? q.city : undefined,
      cuisine: typeof q.cuisine === 'string' ? q.cuisine : undefined,
      veg_only: q.veg_only === 'true',
      jain_only: q.jain_only === 'true',
      pure_veg: q.pure_veg === 'true',
      max_price: q.max_price ? Number(q.max_price) : undefined,
      min_rating: q.min_rating ? Number(q.min_rating) : undefined,
      max_eta_minutes: q.max_eta ? Number(q.max_eta) : undefined,
      min_spice_level: q.min_spice ? Number(q.min_spice) : undefined,
      max_spice_level: q.max_spice ? Number(q.max_spice) : undefined,
      open_only: q.open_only === 'true',
      include_top_dishes: q.include_dishes === 'true',
      sort,
      limit: q.limit ? Number(q.limit) : 40,
    });
    res.json({ count: restaurants.length, restaurants });
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/restaurants/:id/menu', requireAuth, (req, res) => {
  try {
    const q = req.query;
    const menu = getMenu(req.user!, String(req.params.id), {
      safe_only: q.safe_only === 'true',
      veg_only: q.veg_only === 'true',
      jain_only: q.jain_only === 'true',
      max_price: q.max_price ? Number(q.max_price) : undefined,
      query: typeof q.q === 'string' ? q.q : undefined,
    });
    res.json(menu);
  } catch (err) {
    handleError(res, err);
  }
});

// Real safe-swap engine: recommends closest verified safe dish for any blocked item
app.get('/api/restaurants/:id/safe-swaps', requireAuth, (req, res) => {
  try {
    const dishId = typeof req.query.dish_id === 'string' ? req.query.dish_id : '';
    const db = getDb();
    const dish = dishId
      ? (db.prepare('SELECT price, spice_level FROM dishes WHERE UPPER(id) = UPPER(?)').get(dishId) as
          | { price: number; spice_level: number }
          | undefined)
      : undefined;
    let alternatives = getSafeAlternatives(req.user!, {
      restaurant_id: String(req.params.id),
      max_price: dish ? dish.price + 120 : undefined,
      exclude_dish_ids: dishId ? [dishId] : [],
      limit: 3,
    });
    if (alternatives.length === 0) {
      alternatives = getSafeAlternatives(req.user!, {
        city: req.user!.city,
        max_price: dish ? dish.price + 120 : undefined,
        exclude_dish_ids: dishId ? [dishId] : [],
        limit: 3,
      });
    }
    res.json({ alternatives });
  } catch (err) {
    handleError(res, err);
  }
});

// Live interactive MCP Red-Team & Firewall Lab
app.post('/api/security/redteam', async (req, res) => {
  try {
    const port = Number(process.env.PORT || 3000);
    const mcpUrl = process.env.MCP_SELF_URL || `http://127.0.0.1:${port}/mcp`;
    const scenario = typeof req.body?.scenario === 'string' ? req.body.scenario : 'all';
    if (scenario === 'all') {
      const report = await runAllRedTeamProbes(mcpUrl);
      res.json(report);
      return;
    }
    if (!(RED_TEAM_SCENARIOS as readonly string[]).includes(scenario)) {
      res.status(400).json({ error: `Unknown scenario: ${scenario}` });
      return;
    }
    const result = await runRedTeamProbe(scenario as RedTeamScenarioId, mcpUrl);
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/cart', requireAuth, (req, res) => {
  res.json({ cart: viewCart(req.user!) });
});

app.post('/api/cart/items', requireAuth, (req, res) => {
  try {
    const schema = z.object({
      dish_id: z.string().min(1),
      quantity: z.number().int().min(1).max(50).default(1),
      replace_cart: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    const cart = addToCart(req.user!, data.dish_id, data.quantity, {
      replace_cart: data.replace_cart,
    });
    res.json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

app.patch('/api/cart/items/:dishId', requireAuth, (req, res) => {
  try {
    const schema = z.object({ quantity: z.number().int().min(0).max(50) });
    const data = schema.parse(req.body);
    const cart = updateCartItemQuantity(req.user!, String(req.params.dishId), data.quantity);
    res.json({ cart });
  } catch (err) {
    handleError(res, err);
  }
});

app.delete('/api/cart', requireAuth, (req, res) => {
  res.json({ cart: clearCart(req.user!) });
});

app.post('/api/cart/promo', requireAuth, (req, res) => {
  try {
    const schema = z.object({ code: z.string().min(1).max(32) });
    const data = schema.parse(req.body);
    res.json({ cart: applyPromoCode(req.user!, data.code) });
  } catch (err) {
    handleError(res, err);
  }
});

app.delete('/api/cart/promo', requireAuth, (req, res) => {
  res.json({ cart: removePromoCode(req.user!) });
});

app.post('/api/orders/preview', requireAuth, (req, res) => {
  try {
    const preview = previewOrder(req.user!);
    res.json(preview);
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/orders', requireAuth, (req, res) => {
  try {
    const schema = z.object({
      confirmation_id: z.string().min(1),
      high_value_confirmation_id: z.string().max(100).optional(),
      payment_method: z.enum(['UPI_DEMO', 'CARD_DEMO', 'COD_DEMO']).optional(),
      special_instructions: z.string().max(200).optional(),
    });
    const data = schema.parse(req.body);
    const order = placeOrder(req.user!, data);
    res.status(201).json({ order });
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/orders', requireAuth, (req, res) => {
  const orders = listOrders(req.user!, 30);
  res.json({ orders });
});

app.get('/api/orders/:id', requireAuth, (req, res) => {
  try {
    res.json({ order: getOrderById(req.user!, String(req.params.id)) });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/orders/:id/cancel', requireAuth, (req, res) => {
  try {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Cancelled by user';
    res.json({ order: cancelOrder(req.user!, String(req.params.id), reason) });
  } catch (err) {
    handleError(res, err);
  }
});

// Live order status SSE stream (G3)
app.get('/api/events/stream', (req: Request, res: Response) => {
  const user = getUserByToken(extractStreamToken(req));
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  send('connected', { user_id: user.id, timestamp: new Date().toISOString() });

  const onOrderUpdate = (order: OrderView) => {
    send('order_update', order);
  };

  orderEvents.on(`user:${user.id}`, onOrderUpdate);
  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    orderEvents.off(`user:${user.id}`, onOrderUpdate);
  });
});

// ---------- Memory & Suggestions (G2 + Bonus) ----------
app.get('/api/memory', requireAuth, (req, res) => {
  res.json({ favorites: getUserMemory(req.user!) });
});

app.get('/api/suggestions', requireAuth, (req, res) => {
  res.json(getContextualSuggestions(req.user!));
});

// ---------- Group Orders (Bonus) ----------
app.post('/api/group', requireAuth, (req, res) => {
  try {
    const schema = z.object({ restaurant_id: z.string().min(1) });
    const data = schema.parse(req.body);
    const group = createGroupOrder(req.user!, data.restaurant_id);
    res.status(201).json({ group });
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/group/:code', (req, res) => {
  try {
    const group = getGroupOrder(String(req.params.code));
    const db = getDb();
    const dishes = db
      .prepare('SELECT id, name, price, veg_type, jain_friendly, spice_level, allergens_json, rating FROM dishes WHERE restaurant_id = ? ORDER BY rating DESC')
      .all(group.restaurant_id)
      .map((d) => ({
        id: d.id,
        name: d.name,
        price: d.price,
        veg_type: d.veg_type,
        jain_friendly: Boolean(d.jain_friendly),
        spice_level: d.spice_level,
        allergens: JSON.parse(String(d.allergens_json || '[]')),
        rating: d.rating,
      }));
    res.json({ group, dishes });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/group/:code/items', (req, res) => {
  try {
    const schema = z.object({
      participant_name: z.string().min(1).max(40),
      dish_id: z.string().min(1),
      quantity: z.number().int().min(1).max(20).default(1),
    });
    const data = schema.parse(req.body);
    const group = addGroupOrderItem(
      String(req.params.code),
      data.participant_name,
      data.dish_id,
      data.quantity,
    );
    res.status(201).json({ group });
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/group/:code/import', requireAuth, (req, res) => {
  try {
    const result = importGroupOrderToCart(req.user!, String(req.params.code), req.body?.replace_cart === true);
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
});

// ---------- Genie Chat (Streaming SSE over /mcp) ----------
app.get('/api/chat/history', requireAuth, (req, res) => {
  res.json({ messages: getChatHistory(req.user!.id) });
});

app.delete('/api/chat/history', requireAuth, (req, res) => {
  clearChatHistory(req.user!.id);
  res.json({ ok: true });
});

app.post('/api/chat', requireAuth, chatLimiter, async (req: Request, res: Response) => {
  const schema = z.object({
    message: z.string().min(1).max(1000),
    language: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a message.' });
    return;
  }

  const effectiveLang = getLanguageMeta(parsed.data.language ?? req.user!.language ?? 'en').code;
  const wantsJson = req.headers.accept?.includes('application/json') && !req.headers.accept?.includes('text/event-stream');
  const port = Number(process.env.PORT || 3000);
  const mcpUrl = process.env.MCP_SELF_URL || `http://127.0.0.1:${port}/mcp`;

  if (wantsJson) {
    const events: unknown[] = [];
    const summary = await runGenieAgent({
      user: req.user!,
      bearerToken: req.token!,
      message: parsed.data.message,
      language: effectiveLang,
      mcpUrl,
      emit: (e) => events.push(e),
      persist: true,
    });
    res.json(summary);
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    await runGenieAgent({
      user: req.user!,
      bearerToken: req.token!,
      message: parsed.data.message,
      language: effectiveLang,
      mcpUrl,
      emit: (event) => send(event.type, event),
      persist: true,
    });
  } catch (err) {
    console.error('[chat] error:', err);
    send('error', { message: 'Genie hit a problem and could not finish. Nothing was ordered. Please try again.' });
  } finally {
    res.end();
  }
});

// ---------- Remote Streamable HTTP MCP Endpoint (M3) ----------
mountMcpEndpoint(app);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found', error_code: 'NOT_FOUND' });
});

// ---------- Static SPA Frontend ----------
const distDir = path.join(PROJECT_ROOT, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/mcp')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Last resort for every route: log the details here, never send them to the client.
app.use((err: { status?: number; type?: string }, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error('[server] error:', err);
  res.status(status).json({
    error: err.type === 'entity.parse.failed' ? 'Request body is not valid JSON.' : status === 500 ? 'Internal server error' : 'Bad request',
    error_code: status === 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST',
  });
});

const PORT = Number(process.env.PORT || 3000);
const httpServer = app.listen(PORT, (err) => {
  if (err) {
    console.error(`Could not listen on port ${PORT}: ${err.message}`);
    process.exit(1);
  }
  startOrderSimulator();
  const provider = getActiveProviderInfo();
  console.log(`Twiggy Genie server listening on http://localhost:${PORT}`);
  console.log(`  MCP endpoint: http://localhost:${PORT}/mcp (Streamable HTTP, Bearer auth)`);
  console.log(`  Agent engine: ${provider.provider} (${provider.model})`);
});

let stopping = false;
/** Finishes open requests, then closes the database so its write-ahead log is folded back in. */
function shutdown(): void {
  if (stopping) return;
  stopping = true;
  stopOrderSimulator();
  const finish = () => {
    closeDb();
    process.exit(0);
  };
  httpServer.close(finish);
  httpServer.closeIdleConnections();
  // Live order streams never end on their own.
  setTimeout(() => httpServer.closeAllConnections(), 3000).unref();
  setTimeout(finish, 5000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
