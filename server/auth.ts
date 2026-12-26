import type { Request, Response, NextFunction } from 'express';
import { getDb } from './db.js';
import type { Allergen, Diet, UserProfile } from './types.js';
import { generateOpaqueToken, normalizeAllergenList } from './security.js';
import { ALL_DIETS, CITY_COORDS } from './types.js';

declare global {
  namespace Express {
    interface Request {
      user?: UserProfile;
      token?: string;
    }
  }
}

interface UserRow {
  id: string;
  email: string;
  phone?: string | null;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  diet: string;
  allergens_json: string;
  budget: number;
  language?: string | null;
  is_eval: number;
  auth_provider?: string | null;
  avatar_url?: string | null;
  created_at: string;
}

export function rowToUserProfile(row: UserRow): UserProfile {
  const safeDiet: Diet = (ALL_DIETS as string[]).includes(row.diet)
    ? (row.diet as Diet)
    : 'veg';
  let allergens: Allergen[] = [];
  try {
    allergens = normalizeAllergenList(JSON.parse(row.allergens_json));
  } catch {
    allergens = [];
  }
  const coords = CITY_COORDS[row.city] ?? CITY_COORDS.Bengaluru;
  const provider =
    row.auth_provider === 'google' || row.auth_provider === 'eval'
      ? row.auth_provider
      : row.is_eval
        ? 'eval'
        : 'local';
  return {
    id: row.id,
    email: row.email,
    phone: row.phone ?? '',
    name: row.name,
    city: row.city,
    address: row.address || coords.address,
    lat: Number.isFinite(row.lat) ? row.lat : coords.lat,
    lng: Number.isFinite(row.lng) ? row.lng : coords.lng,
    diet: safeDiet,
    allergens,
    budget: row.budget,
    language: row.language || 'en',
    auth_provider: provider,
    avatar_url: row.avatar_url ?? null,
    is_eval: Boolean(row.is_eval),
    created_at: row.created_at,
  };
}

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** The only place tokens are issued, so none can be created without an expiry. */
export function createSession(userId: string, prefix: string): string {
  const token = generateOpaqueToken(prefix);
  const now = Date.now();
  getDb()
    .prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .run(token, userId, new Date(now).toISOString(), new Date(now + SESSION_TTL_MS).toISOString());
  return token;
}

export function revokeSession(token: string): void {
  getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function getUserByToken(token: string | null | undefined): UserProfile | null {
  if (!token || typeof token !== 'string') return null;
  const trimmed = token.trim();
  if (!trimmed) return null;
  const db = getDb();
  const row = db
    .prepare(`
      SELECT u.id, u.email, u.phone, u.name, u.city, u.address, u.lat, u.lng,
             u.diet, u.allergens_json, u.budget, u.language, u.is_eval, u.auth_provider, u.avatar_url, u.created_at,
             s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = ?
    `)
    .get(trimmed) as (UserRow & { expires_at: string | null }) | undefined;

  if (!row) return null;
  if (!row.expires_at || new Date(row.expires_at).getTime() < Date.now()) {
    return null;
  }
  return rowToUserProfile(row);
}

export function getUserById(userId: string): UserProfile | null {
  const db = getDb();
  const row = db
    .prepare(`
      SELECT id, email, phone, name, city, address, lat, lng,
             diet, allergens_json, budget, language, is_eval, auth_provider, avatar_url, created_at
      FROM users WHERE id = ?
    `)
    .get(userId) as UserRow | undefined;
  if (!row) return null;
  return rowToUserProfile(row);
}

export function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    if (token) return token;
  }
  return null;
}

/** Browsers cannot set headers on an EventSource, so only the live order stream also takes the token from the URL. */
export function extractStreamToken(req: Request): string | null {
  const fromQuery = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  return extractBearerToken(req) ?? (fromQuery || null);
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: 'Authentication required. Provide Authorization: Bearer <token>.',
      error_code: 'AUTH_REQUIRED',
    });
    return;
  }
  const user = getUserByToken(token);
  if (!user) {
    res.status(401).json({
      error: 'Invalid or expired bearer token.',
      error_code: 'AUTH_INVALID',
    });
    return;
  }
  req.user = user;
  req.token = token;
  next();
}
