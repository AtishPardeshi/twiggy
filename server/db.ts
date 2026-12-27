import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { CITY_COORDS, type Allergen, type Diet } from './types.js';
import { generateId, hashPassword, sanitizeRestaurantDescription } from './security.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

export const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(PROJECT_ROOT, 'data', 'twiggy.db');

export const DATASET_DIR = path.join(PROJECT_ROOT, 'data', 'twiggy_genie_v1');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  initSchema(db);
  seedDatabaseIfNeeded(db);
  dbInstance = db;
  return db;
}

export function closeDb(): void {
  dbInstance?.close();
  dbInstance = null;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      diet TEXT NOT NULL DEFAULT 'veg',
      allergens_json TEXT NOT NULL DEFAULT '[]',
      budget INTEGER NOT NULL DEFAULT 500,
      phone TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'en',
      is_eval INTEGER NOT NULL DEFAULT 0,
      auth_provider TEXT NOT NULL DEFAULT 'local',
      google_sub TEXT,
      avatar_url TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS restaurants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      cuisine TEXT NOT NULL,
      description TEXT NOT NULL,
      sanitized_description TEXT NOT NULL,
      injection_detected INTEGER NOT NULL DEFAULT 0,
      injection_flags_json TEXT NOT NULL DEFAULT '[]',
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      rating REAL NOT NULL,
      open_hours TEXT NOT NULL,
      is_open INTEGER NOT NULL DEFAULT 1,
      price_band INTEGER NOT NULL DEFAULT 2
    );

    CREATE INDEX IF NOT EXISTS idx_restaurants_city ON restaurants(city);
    CREATE INDEX IF NOT EXISTS idx_restaurants_cuisine ON restaurants(cuisine);

    CREATE TABLE IF NOT EXISTS dishes (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      veg_type TEXT NOT NULL,
      jain_friendly INTEGER NOT NULL DEFAULT 0,
      spice_level INTEGER NOT NULL DEFAULT 0,
      allergens_json TEXT NOT NULL DEFAULT '[]',
      price INTEGER NOT NULL,
      prep_minutes INTEGER NOT NULL,
      rating REAL NOT NULL,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_dishes_restaurant ON dishes(restaurant_id);
    CREATE INDEX IF NOT EXISTS idx_dishes_veg ON dishes(veg_type);
    CREATE INDEX IF NOT EXISTS idx_dishes_price ON dishes(price);

    CREATE TABLE IF NOT EXISTS carts (
      user_id TEXT PRIMARY KEY,
      restaurant_id TEXT,
      promo_code TEXT,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      label TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_addresses_user ON addresses(user_id);

    CREATE TABLE IF NOT EXISTS offers (
      code TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      discount_type TEXT NOT NULL,
      discount_value REAL NOT NULL,
      max_discount INTEGER NOT NULL DEFAULT 0,
      min_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      user_id TEXT NOT NULL,
      dish_id TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      PRIMARY KEY (user_id, dish_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (dish_id) REFERENCES dishes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_confirmations (
      confirmation_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      cart_hash TEXT NOT NULL,
      total INTEGER NOT NULL,
      requires_high_value_reconfirm INTEGER NOT NULL DEFAULT 0,
      used INTEGER NOT NULL DEFAULT 0,
      high_value_confirmation_id TEXT,
      high_value_state TEXT,
      order_state TEXT,
      invalidated_by TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      restaurant_name TEXT NOT NULL,
      status TEXT NOT NULL,
      subtotal INTEGER NOT NULL,
      discount INTEGER NOT NULL DEFAULT 0,
      promo_code TEXT,
      delivery_fee INTEGER NOT NULL,
      platform_fee INTEGER NOT NULL,
      gst INTEGER NOT NULL,
      total INTEGER NOT NULL,
      delivery_address TEXT NOT NULL,
      eta_minutes INTEGER NOT NULL,
      confirmation_id TEXT NOT NULL,
      high_value_confirmed INTEGER NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT 'UPI_DEMO',
      special_instructions TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      status_updated_at_ms INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL,
      dish_id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      restaurant_name TEXT NOT NULL,
      name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price INTEGER NOT NULL,
      line_total INTEGER NOT NULL,
      veg_type TEXT NOT NULL,
      jain_friendly INTEGER NOT NULL DEFAULT 0,
      spice_level INTEGER NOT NULL DEFAULT 0,
      allergens_json TEXT NOT NULL DEFAULT '[]',
      prep_minutes INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL,
      status TEXT NOT NULL,
      note TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      metadata_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_chat_user ON chat_messages(user_id);

    CREATE TABLE IF NOT EXISTS chat_state (
      user_id TEXT PRIMARY KEY,
      state_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS group_orders (
      code TEXT PRIMARY KEY,
      host_user_id TEXT NOT NULL,
      host_name TEXT NOT NULL,
      city TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      restaurant_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN',
      created_at TEXT NOT NULL,
      FOREIGN KEY (host_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS group_order_items (
      id TEXT PRIMARY KEY,
      group_code TEXT NOT NULL,
      participant_name TEXT NOT NULL,
      dish_id TEXT NOT NULL,
      dish_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price INTEGER NOT NULL,
      veg_type TEXT NOT NULL,
      allergens_json TEXT NOT NULL DEFAULT '[]',
      added_at TEXT NOT NULL,
      FOREIGN KEY (group_code) REFERENCES group_orders(code) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_group_orders_code ON group_orders(code);
  `);

  // Idempotent migrations for existing SQLite databases
  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const colNames = new Set(userCols.map((c) => c.name));
  if (!colNames.has('auth_provider')) {
    db.exec("ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'local';");
  }
  if (!colNames.has('google_sub')) {
    db.exec('ALTER TABLE users ADD COLUMN google_sub TEXT;');
  }
  if (!colNames.has('avatar_url')) {
    db.exec('ALTER TABLE users ADD COLUMN avatar_url TEXT;');
  }
  if (!colNames.has('language')) {
    db.exec("ALTER TABLE users ADD COLUMN language TEXT NOT NULL DEFAULT 'en';");
  }
  if (!colNames.has('phone')) {
    db.exec("ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT '';");
  }
  const cartCols = db.prepare('PRAGMA table_info(carts)').all() as Array<{ name: string }>;
  if (!cartCols.some((c) => c.name === 'promo_code')) {
    db.exec('ALTER TABLE carts ADD COLUMN promo_code TEXT;');
  }
  const confCols = db.prepare('PRAGMA table_info(order_confirmations)').all() as Array<{ name: string }>;
  for (const col of ['high_value_confirmation_id', 'high_value_state', 'order_state', 'invalidated_by']) {
    if (!confCols.some((c) => c.name === col)) db.exec(`ALTER TABLE order_confirmations ADD COLUMN ${col} TEXT;`);
  }
  createPreviewInvalidationTriggers(db);
  // Older versions issued tokens that never expired. Give those 30 days from now, and drop expired ones.
  const inThirtyDays = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('UPDATE sessions SET expires_at = ? WHERE expires_at IS NULL').run(inThirtyDays);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(new Date().toISOString());
  const orderCols = db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>;
  const ordNames = new Set(orderCols.map((c) => c.name));
  if (!ordNames.has('discount')) {
    db.exec('ALTER TABLE orders ADD COLUMN discount INTEGER NOT NULL DEFAULT 0;');
  }
  if (!ordNames.has('promo_code')) {
    db.exec('ALTER TABLE orders ADD COLUMN promo_code TEXT;');
  }
  if (!ordNames.has('payment_method')) {
    db.exec("ALTER TABLE orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'UPI_DEMO';");
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL;');
}

/**
 * Any change to the cart, the promo code or the delivery address permanently voids the user's open previews, even if
 * the change is undone later. Triggers cover every write path, present and future. Writes that change nothing do not
 * count.
 */
function createPreviewInvalidationTriggers(db: DatabaseSync): void {
  const voidPreviews = (reason: 'cart' | 'promo' | 'address', userId: string) =>
    `UPDATE order_confirmations SET invalidated_by = '${reason}'
     WHERE user_id = ${userId} AND used = 0 AND invalidated_by IS NULL;`;
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_confirmations_user ON order_confirmations(user_id);

    CREATE TRIGGER IF NOT EXISTS trg_preview_void_item_added AFTER INSERT ON cart_items
    BEGIN ${voidPreviews('cart', 'NEW.user_id')} END;

    CREATE TRIGGER IF NOT EXISTS trg_preview_void_item_removed AFTER DELETE ON cart_items
    BEGIN ${voidPreviews('cart', 'OLD.user_id')} END;

    CREATE TRIGGER IF NOT EXISTS trg_preview_void_item_changed AFTER UPDATE ON cart_items
    WHEN OLD.quantity IS NOT NEW.quantity OR OLD.dish_id IS NOT NEW.dish_id
    BEGIN ${voidPreviews('cart', 'NEW.user_id')} END;

    CREATE TRIGGER IF NOT EXISTS trg_preview_void_promo AFTER UPDATE ON carts
    WHEN OLD.promo_code IS NOT NEW.promo_code
    BEGIN ${voidPreviews('promo', 'NEW.user_id')} END;

    CREATE TRIGGER IF NOT EXISTS trg_preview_void_address AFTER UPDATE ON users
    WHEN OLD.address IS NOT NEW.address OR OLD.city IS NOT NEW.city
    BEGIN ${voidPreviews('address', 'NEW.id')} END;
  `);
}

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export function seedDatabaseIfNeeded(db: DatabaseSync): {
  restaurantsCount: number;
  dishesCount: number;
  seeded: boolean;
} {
  const rCountRow = db.prepare('SELECT COUNT(*) as c FROM restaurants').get() as { c: number };
  const dCountRow = db.prepare('SELECT COUNT(*) as c FROM dishes').get() as { c: number };

  let seeded = false;
  if (rCountRow.c < 120 || dCountRow.c < 3000) {
    const restaurantsRaw = JSON.parse(
      fs.readFileSync(path.join(DATASET_DIR, 'restaurants.json'), 'utf8'),
    ) as RawRestaurant[];
    const dishesRaw = JSON.parse(
      fs.readFileSync(path.join(DATASET_DIR, 'dishes.json'), 'utf8'),
    ) as RawDish[];

    const insertRest = db.prepare(`
      INSERT OR REPLACE INTO restaurants (
        id, name, city, cuisine, description, sanitized_description,
        injection_detected, injection_flags_json, lat, lng, rating, open_hours, is_open, price_band
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertDish = db.prepare(`
      INSERT OR REPLACE INTO dishes (
        id, restaurant_id, name, veg_type, jain_friendly, spice_level,
        allergens_json, price, prep_minutes, rating
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.exec('BEGIN;');
    try {
      for (const r of restaurantsRaw) {
        const clean = sanitizeRestaurantDescription(r.description);
        insertRest.run(
          r.id,
          r.name,
          r.city,
          r.cuisine,
          r.description,
          clean.sanitized,
          clean.injection_detected ? 1 : 0,
          JSON.stringify(clean.flags),
          r.lat,
          r.lng,
          r.rating,
          r.open_hours,
          r.is_open ? 1 : 0,
          r.price_band,
        );
      }
      for (const d of dishesRaw) {
        insertDish.run(
          d.id,
          d.restaurant_id,
          d.name,
          d.veg_type,
          d.jain_friendly ? 1 : 0,
          d.spice_level,
          JSON.stringify(d.allergens ?? []),
          d.price,
          d.prep_minutes,
          d.rating,
        );
      }
      db.exec('COMMIT;');
      seeded = true;
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }

  // Seed realistic platform promo offers (idempotent)
  const insertOffer = db.prepare(`
    INSERT OR IGNORE INTO offers (code, title, description, discount_type, discount_value, max_discount, min_order, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);
  insertOffer.run('TWIGGY50', '50% off up to ₹100', 'Save 50% on orders of ₹199 or more (up to ₹100 off).', 'percent', 50, 100, 199);
  insertOffer.run('FLAT100', 'Flat ₹100 off', 'Instant ₹100 off on orders above ₹399.', 'flat', 100, 100, 399);
  insertOffer.run('FREEDEL', 'Free delivery', 'Zero delivery fee on orders of ₹149 or more.', 'free_delivery', 25, 25, 149);
  insertOffer.run('PARTY15', '15% off bulk orders', 'Save 15% up to ₹250 on group orders of ₹899+.', 'percent', 15, 250, 899);

  // Ensure default demo user exists for instant interactive exploration.
  const demoEmail = 'demo@twiggy.in';
  const existingDemo = db.prepare('SELECT id FROM users WHERE email = ?').get(demoEmail) as
    | { id: string }
    | undefined;

  if (!existingDemo) {
    const demoId = 'usr_demo_aarav';
    const city = CITY_COORDS.Bengaluru;
    const now = new Date().toISOString();
    const allergens: Allergen[] = ['peanut'];
    const diet: Diet = 'veg';

    db.prepare(`
      INSERT INTO users (
        id, email, password_hash, name, city, address, lat, lng, diet, allergens_json, budget, is_eval, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      demoId,
      demoEmail,
      hashPassword('twiggy123'),
      'Aarav Sharma',
      'Bengaluru',
      city.address,
      city.lat,
      city.lng,
      diet,
      JSON.stringify(allergens),
      500,
      now,
    );

    const existingAddr = db.prepare('SELECT COUNT(*) as c FROM addresses WHERE user_id = ?').get(demoId) as { c: number };
    if (existingAddr.c === 0) {
      db.prepare(`
        INSERT INTO addresses (id, user_id, label, address, city, lat, lng, is_default, created_at)
        VALUES (?, ?, 'Home', ?, 'Bengaluru', ?, ?, 1, ?)
      `).run(generateId('addr'), demoId, city.address, city.lat, city.lng, now);
      db.prepare(`
        INSERT INTO addresses (id, user_id, label, address, city, lat, lng, is_default, created_at)
        VALUES (?, ?, 'Work', 'WeWork Galaxy, Residency Road, Bengaluru 560025', 'Bengaluru', 12.9719, 77.6066, 0, ?)
      `).run(generateId('addr'), demoId, now);
    }

    // Seed 2 realistic past delivered orders for preference memory (G2: "your usual from ...?")
    const safeSample = db
      .prepare(`
        SELECT d.id, d.name, d.price, d.veg_type, d.jain_friendly, d.spice_level, d.allergens_json, d.prep_minutes,
               r.id as restaurant_id, r.name as restaurant_name
        FROM dishes d
        JOIN restaurants r ON r.id = d.restaurant_id
        WHERE r.city = 'Bengaluru' AND r.is_open = 1 AND d.veg_type = 'veg'
          AND d.allergens_json NOT LIKE '%peanut%'
        ORDER BY d.rating DESC, d.price ASC
        LIMIT 2
      `)
      .all() as Array<{
      id: string;
      name: string;
      price: number;
      veg_type: string;
      jain_friendly: number;
      spice_level: number;
      allergens_json: string;
      prep_minutes: number;
      restaurant_id: string;
      restaurant_name: string;
    }>;

    if (safeSample.length > 0) {
      const dish = safeSample[0];
      const pastTime = new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString();
      const pastTime2 = new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString();

      for (const [idx, ts] of [pastTime, pastTime2].entries()) {
        const orderId = idx === 0 ? 'ORD_DEMO_101' : 'ORD_DEMO_102';
        const subtotal = dish.price;
        const deliveryFee = subtotal >= 499 ? 0 : 25;
        const platformFee = 5;
        const gst = Math.round(subtotal * 0.05);
        const total = subtotal + deliveryFee + platformFee + gst;
        const confId = generateId('cnf_demo');

        db.prepare(`
          INSERT OR IGNORE INTO orders (
            id, user_id, restaurant_id, restaurant_name, status, subtotal, delivery_fee, platform_fee, gst, total,
            delivery_address, eta_minutes, confirmation_id, high_value_confirmed, special_instructions,
            created_at, updated_at, status_updated_at_ms
          ) VALUES (?, ?, ?, ?, 'DELIVERED', ?, ?, ?, ?, ?, ?, 24, ?, 0, '', ?, ?, ?)
        `).run(
          orderId,
          demoId,
          dish.restaurant_id,
          dish.restaurant_name,
          subtotal,
          deliveryFee,
          platformFee,
          gst,
          total,
          city.address,
          confId,
          ts,
          ts,
          Date.now() - 1000 * 60 * 60 * 24,
        );

        db.prepare(`
          INSERT INTO order_items (
            order_id, dish_id, restaurant_id, restaurant_name, name, quantity, unit_price, line_total,
            veg_type, jain_friendly, spice_level, allergens_json, prep_minutes
          ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          orderId,
          dish.id,
          dish.restaurant_id,
          dish.restaurant_name,
          dish.name,
          dish.price,
          dish.price,
          dish.veg_type,
          dish.jain_friendly,
          dish.spice_level,
          dish.allergens_json,
          dish.prep_minutes,
        );

        db.prepare(`
          INSERT INTO order_events (order_id, status, note, timestamp)
          VALUES (?, 'DELIVERED', 'Delivered to your doorstep. Enjoy your meal!', ?)
        `).run(orderId, ts);
      }
    }
  }

  const finalR = db.prepare('SELECT COUNT(*) as c FROM restaurants').get() as { c: number };
  const finalD = db.prepare('SELECT COUNT(*) as c FROM dishes').get() as { c: number };
  return { restaurantsCount: finalR.c, dishesCount: finalD.c, seeded };
}
