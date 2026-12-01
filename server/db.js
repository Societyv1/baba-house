import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, '..', 'baba_house.db');

const isPostgres = Boolean(process.env.DATABASE_URL);
let pgPool = null;
let sqliteDb = null;

function toPgSql(sql) {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

async function getClient() {
  if (isPostgres) {
    if (!pgPool) {
      const { Pool } = await import('pg');
      const useSsl =
        process.env.NODE_ENV === 'production' ||
        (process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost') && !process.env.DATABASE_URL.includes('127.0.0.1'));
      pgPool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      });
    }
    return { type: 'pg', client: pgPool };
  }

  if (!sqliteDb) {
    const { DatabaseSync } = await import('node:sqlite');
    sqliteDb = new DatabaseSync(DB_PATH);
    sqliteDb.exec('PRAGMA journal_mode = WAL;');
    sqliteDb.exec('PRAGMA foreign_keys = ON;');
  }
  return { type: 'sqlite', client: sqliteDb };
}

export const db = {
  isPostgres,
  async query(sql, params = []) {
    const { type, client } = await getClient();
    if (type === 'pg') {
      const res = await client.query(toPgSql(sql), params);
      return res.rows;
    }
    return client.prepare(sql).all(...params);
  },
  async queryOne(sql, params = []) {
    const { type, client } = await getClient();
    if (type === 'pg') {
      const res = await client.query(toPgSql(sql), params);
      return res.rows[0] || undefined;
    }
    return client.prepare(sql).get(...params);
  },
  async execute(sql, params = []) {
    const { type, client } = await getClient();
    if (type === 'pg') {
      return client.query(toPgSql(sql), params);
    }
    return client.prepare(sql).run(...params);
  },
  async execDDL(sql) {
    const { type, client } = await getClient();
    if (type === 'pg') {
      return client.query(sql);
    }
    return client.exec(sql);
  },
};

export async function initDatabase() {
  await db.execDDL(`
    CREATE TABLE IF NOT EXISTS properties (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      tagline TEXT,
      location TEXT NOT NULL,
      address TEXT,
      lat REAL DEFAULT 13.7563,
      lng REAL DEFAULT 100.5018,
      property_type TEXT NOT NULL DEFAULT 'condo',
      promptpay_id TEXT NOT NULL,
      water_rate REAL NOT NULL DEFAULT 18,
      electric_rate REAL NOT NULL DEFAULT 7,
      common_fee_default REAL NOT NULL DEFAULT 500,
      pinned_announcement TEXT DEFAULT '',
      custom_domain TEXT DEFAULT '',
      subscription_status TEXT NOT NULL DEFAULT 'active',
      suspended_reason TEXT DEFAULT '',
      theme_config TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('guest', 'resident', 'technician', 'admin')),
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      password_hash TEXT DEFAULT '',
      avatar_url TEXT,
      otp_verified INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      line_user_id TEXT,
      push_enabled INTEGER NOT NULL DEFAULT 1,
      email_enabled INTEGER NOT NULL DEFAULT 1,
      line_enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS listings (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL,
      title TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('condo', 'dorm')),
      deal_type TEXT NOT NULL CHECK(deal_type IN ('rent', 'sale')),
      price REAL NOT NULL,
      deposit_months INTEGER NOT NULL DEFAULT 2,
      size_sqm REAL NOT NULL,
      bedrooms INTEGER NOT NULL DEFAULT 1,
      bathrooms INTEGER NOT NULL DEFAULT 1,
      floor INTEGER NOT NULL DEFAULT 1,
      location TEXT NOT NULL,
      address TEXT,
      lat REAL DEFAULT 13.7563,
      lng REAL DEFAULT 100.5018,
      promo_badge TEXT DEFAULT '',
      description TEXT,
      amenities TEXT NOT NULL DEFAULT '[]',
      images TEXT NOT NULL DEFAULT '[]',
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL,
      room_number TEXT NOT NULL,
      building TEXT NOT NULL DEFAULT 'A',
      floor INTEGER NOT NULL DEFAULT 1,
      resident_id TEXT,
      tenant_name TEXT DEFAULT '',
      tenant_phone TEXT DEFAULT '',
      tenant_email TEXT DEFAULT '',
      whitelist_status TEXT NOT NULL DEFAULT 'vacant' CHECK(whitelist_status IN ('vacant', 'pending', 'approved', 'revoked')),
      monthly_rent REAL NOT NULL DEFAULT 0,
      common_fee REAL NOT NULL DEFAULT 0,
      contract_start TEXT DEFAULT '',
      updated_at TEXT NOT NULL,
      FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS repairs (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      resident_id TEXT NOT NULL,
      technician_id TEXT,
      category TEXT NOT NULL CHECK(category IN ('aircon', 'plumbing', 'electrical', 'furniture', 'other')),
      title TEXT NOT NULL,
      description TEXT,
      preferred_time TEXT,
      before_media TEXT NOT NULL DEFAULT '[]',
      after_image TEXT DEFAULT '',
      technician_note TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'in_progress', 'completed')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS technician_shifts (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL,
      technician_id TEXT UNIQUE NOT NULL,
      specialty TEXT DEFAULT 'งานช่างทั่วไป',
      is_on_duty INTEGER NOT NULL DEFAULT 0,
      availability TEXT NOT NULL DEFAULT 'off_duty' CHECK(availability IN ('available', 'busy', 'off_duty')),
      current_repair_id TEXT DEFAULT '',
      updated_at TEXT NOT NULL,
      FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE,
      FOREIGN KEY (technician_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS parcels (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      carrier TEXT NOT NULL,
      tracking_no TEXT NOT NULL,
      recipient_name TEXT DEFAULT '',
      photo_url TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'waiting' CHECK(status IN ('waiting', 'picked_up')),
      arrived_at TEXT NOT NULL,
      picked_up_at TEXT DEFAULT '',
      FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS bills (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      billing_month TEXT NOT NULL,
      rent_amount REAL NOT NULL DEFAULT 0,
      common_fee REAL NOT NULL DEFAULT 0,
      water_prev REAL NOT NULL DEFAULT 0,
      water_curr REAL NOT NULL DEFAULT 0,
      water_amount REAL NOT NULL DEFAULT 0,
      electric_prev REAL NOT NULL DEFAULT 0,
      electric_curr REAL NOT NULL DEFAULT 0,
      electric_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'unpaid' CHECK(status IN ('unpaid', 'pending_review', 'paid', 'rejected')),
      slip_url TEXT DEFAULT '',
      reject_reason TEXT DEFAULT '',
      due_date TEXT NOT NULL,
      paid_at TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE,
      FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL,
      listing_id TEXT NOT NULL,
      guest_name TEXT NOT NULL,
      guest_phone TEXT NOT NULL,
      guest_email TEXT DEFAULT '',
      visit_date TEXT DEFAULT '',
      visit_time TEXT DEFAULT '',
      type TEXT NOT NULL DEFAULT 'viewing' CHECK(type IN ('viewing', 'chat')),
      message TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new', 'confirmed', 'replied')),
      admin_reply TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS common_bookings (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      resident_id TEXT NOT NULL,
      facility_name TEXT NOT NULL,
      booking_date TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      created_at TEXT NOT NULL,
      FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      channel TEXT NOT NULL CHECK(channel IN ('web_push', 'email', 'line')),
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      delivery_status TEXT NOT NULL DEFAULT 'sent',
      created_at TEXT NOT NULL,
      FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
    );
  `);

  // Safe migrations for existing SQLite & PostgreSQL databases
  const migrations = [
    "ALTER TABLE properties ADD COLUMN subscription_status TEXT NOT NULL DEFAULT 'active'",
    "ALTER TABLE properties ADD COLUMN suspended_reason TEXT DEFAULT ''",
  ];
  for (const sql of migrations) {
    try {
      await db.execute(sql);
    } catch {
      // Column already exists
    }
  }
}
