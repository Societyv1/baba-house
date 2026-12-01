import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import nodemailer from 'nodemailer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db, initDatabase } from './db.js';
import { seedDatabase } from './seed.js';
import { generatePromptPayQrDataUrl } from './promptpay.js';
import { hashPassword, verifyPassword, signAuthToken, verifyAuthToken } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.join(__dirname, '..');
const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const IS_PROD = process.env.NODE_ENV === 'production';

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()) : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));
app.use('/images', express.static(path.join(ROOT_DIR, 'public', 'images')));

// Rate limiting for auth & OTP endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'มีการส่งคำขอมากเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง' },
});
app.use('/api/auth', authLimiter);

// Multer config for images & video uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
    const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
    cb(null, safeName);
  },
});
const upload = multer({ storage, limits: { fileSize: 25 * 1024 * 1024 } });

// Real-time SSE Clients
const sseClients = new Set();

function broadcastEvent(propertyId, eventType, payload) {
  const data = JSON.stringify({ property_id: propertyId, type: eventType, payload, timestamp: new Date().toISOString() });
  for (const client of sseClients) {
    if (!client.propertyId || client.propertyId === propertyId || client.propertyId === 'all') {
      client.res.write(`event: ${eventType}\n`);
      client.res.write(`data: ${data}\n\n`);
    }
  }
}

const otpStore = new Map();

function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function parseJson(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function safeUser(u) {
  if (!u) return null;
  const { password_hash: _ph, ...rest } = u;
  return rest;
}

function requireAuth(allowedRoles, getPropertyId) {
  return async (req, res, next) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const decoded = verifyAuthToken(token);
    if (!decoded) {
      return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน (Session หมดอายุหรือไม่ถูกต้อง)' });
    }
    if (!allowedRoles.includes(decoded.role)) {
      return res.status(403).json({ error: `ไม่มีสิทธิ์เข้าถึงส่วนนี้ (ต้องใช้สิทธิ์ ${allowedRoles.join(' / ')})` });
    }
    const targetPropertyId = getPropertyId
      ? getPropertyId(req)
      : req.body?.property_id || req.query?.property_id || req.params?.propertyId;
    if (targetPropertyId && targetPropertyId !== decoded.propertyId) {
      return res.status(403).json({ error: 'ไม่อนุญาตให้เข้าถึงข้อมูลข้ามโครงการ (Property Isolation Violation)' });
    }
    if (decoded.propertyId) {
      const propStatus = await db.queryOne('SELECT subscription_status, suspended_reason FROM properties WHERE id = ?', [
        decoded.propertyId,
      ]);
      if (propStatus?.subscription_status === 'suspended') {
        return res.status(403).json({
          suspended: true,
          error: 'โครงการนี้ถูกระงับบริการชั่วคราว (ค้างชำระค่าบริการแพลตฟอร์ม)',
          reason: propStatus.suspended_reason || '',
        });
      }
    }
    req.auth = decoded;
    next();
  };
}

function requirePlatformAdmin(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const decoded = verifyAuthToken(token);
  if (!decoded || decoded.role !== 'platform_admin') {
    return res.status(401).json({ error: 'ต้องเข้าสู่ระบบ Super Admin ของแพลตฟอร์ม (/ADMINBABA)' });
  }
  req.platformAuth = decoded;
  next();
}

async function dispatchNotifications(propertyId, userId, title, body) {
  const user = await db.queryOne('SELECT * FROM users WHERE id = ? AND property_id = ?', [userId, propertyId]);
  if (!user) return [];
  const channels = [];
  if (user.push_enabled) channels.push('web_push');
  if (user.email_enabled) channels.push('email');
  if (user.line_enabled) channels.push('line');
  if (channels.length === 0) channels.push('web_push');

  const now = new Date().toISOString();
  const created = [];
  for (const channel of channels) {
    const id = uid('ntf');
    await db.execute(
      `INSERT INTO notifications (id, property_id, user_id, channel, title, body, is_read, delivery_status, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, 'sent', ?)`,
      [id, propertyId, userId, channel, title, body, now]
    );
    created.push({ id, property_id: propertyId, user_id: userId, channel, title, body, is_read: 0, delivery_status: 'sent', created_at: now });
  }
  broadcastEvent(propertyId, 'notification_created', { user_id: userId, notifications: created });
  return created;
}

// ---------- Healthcheck ----------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, db: db.isPostgres ? 'postgresql' : 'sqlite', env: process.env.NODE_ENV || 'development' });
});

// ---------- SSE Endpoint ----------
app.get('/api/events', (req, res) => {
  const propertyId = req.query.property_id || 'all';
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const client = { res, propertyId };
  sseClients.add(client);
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, propertyId })}\n\n`);

  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(client);
  });
});

// ---------- File Upload ----------
app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'กรุณาเลือกไฟล์ที่ต้องการอัปโหลด' });
  }
  res.json({
    url: `/uploads/${req.file.filename}`,
    mimetype: req.file.mimetype,
    originalname: req.file.originalname,
  });
});

// ---------- Properties (Multi-Tenant) ----------
app.get('/api/properties', async (_req, res) => {
  const rows = await db.query("SELECT * FROM properties WHERE subscription_status = 'active' ORDER BY created_at ASC");
  res.json(rows.map((p) => ({ ...p, theme_config: parseJson(p.theme_config, {}) })));
});

app.get('/api/properties/:id', async (req, res) => {
  const row = await db.queryOne('SELECT * FROM properties WHERE id = ?', [req.params.id]);
  if (!row) return res.status(404).json({ error: 'ไม่พบโครงการ' });
  if (row.subscription_status === 'suspended') {
    return res.status(403).json({
      suspended: true,
      name: row.name,
      reason: row.suspended_reason || 'ค้างชำระค่าบริการรายเดือน',
      error: 'เว็บไซต์โครงการนี้ถูกระงับการใช้งานชั่วคราว กรุณาติดต่อผู้ดูแลระบบ BABA HOUSE',
    });
  }
  res.json({ ...row, theme_config: parseJson(row.theme_config, {}) });
});

app.get('/api/properties/slug/:slug', async (req, res) => {
  const row = await db.queryOne('SELECT * FROM properties WHERE slug = ?', [req.params.slug]);
  if (!row) return res.status(404).json({ error: 'ไม่พบโครงการนี้ในระบบ' });
  if (row.subscription_status === 'suspended') {
    return res.status(403).json({
      suspended: true,
      name: row.name,
      reason: row.suspended_reason || 'ค้างชำระค่าบริการรายเดือน',
      error: 'เว็บไซต์โครงการนี้ถูกระงับการใช้งานชั่วคราว กรุณาติดต่อผู้ดูแลระบบ BABA HOUSE',
    });
  }
  res.json({ ...row, theme_config: parseJson(row.theme_config, {}) });
});

// ---------- Platform Super-Admin (/ADMINBABA) ----------
app.post('/api/platform-admin/login', authLimiter, (req, res) => {
  const expectedPassword = process.env.PLATFORM_ADMIN_PASSWORD || 'BABA-OWNER-2026';
  const { password } = req.body;
  if (!password || String(password) !== expectedPassword) {
    return res.status(401).json({ error: 'รหัสผ่าน Super Admin ไม่ถูกต้อง' });
  }
  const token = signAuthToken({ userId: 'platform_owner', role: 'platform_admin' });
  res.json({ ok: true, token });
});

app.get('/api/platform-admin/properties', requirePlatformAdmin, async (_req, res) => {
  const props = await db.query('SELECT * FROM properties ORDER BY created_at DESC');
  const enriched = [];
  for (const p of props) {
    const admin = await db.queryOne("SELECT name, email, phone FROM users WHERE property_id = ? AND role = 'admin' LIMIT 1", [p.id]);
    const roomCountRow = await db.queryOne('SELECT COUNT(*) as count FROM rooms WHERE property_id = ?', [p.id]);
    const listingCountRow = await db.queryOne('SELECT COUNT(*) as count FROM listings WHERE property_id = ?', [p.id]);
    enriched.push({
      ...p,
      theme_config: parseJson(p.theme_config, {}),
      admin_name: admin?.name || '-',
      admin_email: admin?.email || '-',
      admin_phone: admin?.phone || '-',
      room_count: Number(roomCountRow?.count || 0),
      listing_count: Number(listingCountRow?.count || 0),
    });
  }
  res.json(enriched);
});

app.patch('/api/platform-admin/properties/:id/status', requirePlatformAdmin, async (req, res) => {
  const { subscription_status, suspended_reason = '' } = req.body;
  if (!['active', 'suspended'].includes(subscription_status)) {
    return res.status(400).json({ error: 'สถานะต้องเป็น active หรือ suspended เท่านั้น' });
  }
  const prop = await db.queryOne('SELECT * FROM properties WHERE id = ?', [req.params.id]);
  if (!prop) return res.status(404).json({ error: 'ไม่พบโครงการ' });

  await db.execute('UPDATE properties SET subscription_status = ?, suspended_reason = ? WHERE id = ?', [
    subscription_status,
    subscription_status === 'suspended' ? suspended_reason || 'ค้างชำระค่าบริการแพลตฟอร์ม' : '',
    req.params.id,
  ]);

  const updated = await db.queryOne('SELECT * FROM properties WHERE id = ?', [req.params.id]);
  broadcastEvent(req.params.id, 'property_status_updated', { subscription_status, suspended_reason });
  res.json({ ...updated, theme_config: parseJson(updated.theme_config, {}) });
});

// B2B Onboarding
app.post('/api/properties/register', async (req, res) => {
  const {
    name,
    slug,
    tagline = '',
    location,
    address = '',
    property_type = 'dorm',
    promptpay_id = '0812345678',
    water_rate = 18,
    electric_rate = 7,
    common_fee_default = 500,
    custom_domain = '',
    logoUrl = '/images/logo-sukhumvit.svg',
    primaryColor = '#0F766E',
    secondaryColor = '#D97706',
    mode = 'light',
    admin_name,
    admin_email,
    admin_phone = '',
    admin_password,
  } = req.body;

  const cleanSlug = String(slug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const cleanEmail = String(admin_email || '').trim().toLowerCase();

  if (!name || !cleanSlug || !location || !admin_name || !cleanEmail || !admin_password) {
    return res.status(400).json({ error: 'กรุณากรอกข้อมูลโครงการ, slug, ชื่อแอดมิน, อีเมล และรหัสผ่านให้ครบถ้วน' });
  }

  const existingSlug = await db.queryOne('SELECT id FROM properties WHERE slug = ?', [cleanSlug]);
  if (existingSlug) {
    return res.status(409).json({ error: `URL slug "${cleanSlug}" ถูกใช้งานแล้ว กรุณาใช้ชื่ออื่น` });
  }

  const propId = uid('prop');
  const adminId = uid('usr_adm');
  const now = new Date().toISOString();
  const themeConfig = {
    logoUrl,
    primaryColor,
    secondaryColor,
    mode,
    enabledFeatures: { repairs: true, parcels: true, bills: true, commonBooking: true, announcements: true },
    menuOrder: ['repairs', 'parcels', 'bills', 'commonBooking'],
  };

  await db.execute(
    `INSERT INTO properties (id, slug, name, tagline, location, address, lat, lng, property_type, promptpay_id, water_rate, electric_rate, common_fee_default, pinned_announcement, custom_domain, theme_config, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 13.7563, 100.5018, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      propId,
      cleanSlug,
      name.trim(),
      tagline.trim() || `ยินดีต้อนรับสู่ ${name.trim()}`,
      location.trim(),
      address.trim() || location.trim(),
      property_type,
      promptpay_id,
      Number(water_rate),
      Number(electric_rate),
      Number(common_fee_default),
      `🎉 ยินดีต้อนรับสู่ ${name.trim()} — ระบบจัดการลูกบ้านออนไลน์พร้อมใช้งานแล้ว`,
      custom_domain.trim(),
      JSON.stringify(themeConfig),
      now,
    ]
  );

  await db.execute(
    `INSERT INTO users (id, property_id, role, name, phone, email, password_hash, avatar_url, otp_verified, status, line_user_id, push_enabled, email_enabled, line_enabled, created_at)
     VALUES (?, ?, 'admin', ?, ?, ?, ?, '', 1, 'active', '', 1, 1, 1, ?)`,
    [adminId, propId, admin_name.trim(), admin_phone.trim(), cleanEmail, hashPassword(admin_password), now]
  );

  const property = await db.queryOne('SELECT * FROM properties WHERE id = ?', [propId]);
  const user = safeUser(await db.queryOne('SELECT * FROM users WHERE id = ?', [adminId]));
  const token = signAuthToken({ userId: adminId, propertyId: propId, role: 'admin' });

  res.status(201).json({
    property: { ...property, theme_config: parseJson(property.theme_config, {}) },
    user,
    token,
  });
});

app.patch('/api/properties/:id/theme', requireAuth(['admin'], (req) => req.params.id), async (req, res) => {
  const prop = await db.queryOne('SELECT * FROM properties WHERE id = ?', [req.params.id]);
  if (!prop) return res.status(404).json({ error: 'ไม่พบโครงการ' });

  const currentTheme = parseJson(prop.theme_config, {});
  const nextTheme = req.body.theme_config ? { ...currentTheme, ...req.body.theme_config } : currentTheme;
  const nextName = req.body.name !== undefined && String(req.body.name).trim() ? String(req.body.name).trim() : prop.name;
  const nextCustomDomain = req.body.custom_domain !== undefined ? String(req.body.custom_domain).trim() : prop.custom_domain;
  const pinnedAnnouncement = req.body.pinned_announcement !== undefined ? req.body.pinned_announcement : prop.pinned_announcement;
  const promptpayId = req.body.promptpay_id !== undefined ? req.body.promptpay_id : prop.promptpay_id;
  const waterRate = req.body.water_rate !== undefined ? Number(req.body.water_rate) : prop.water_rate;
  const electricRate = req.body.electric_rate !== undefined ? Number(req.body.electric_rate) : prop.electric_rate;

  await db.execute(
    `UPDATE properties SET name = ?, custom_domain = ?, theme_config = ?, pinned_announcement = ?, promptpay_id = ?, water_rate = ?, electric_rate = ? WHERE id = ?`,
    [nextName, nextCustomDomain, JSON.stringify(nextTheme), pinnedAnnouncement, promptpayId, waterRate, electricRate, req.params.id]
  );

  const updated = await db.queryOne('SELECT * FROM properties WHERE id = ?', [req.params.id]);
  const formatted = { ...updated, theme_config: parseJson(updated.theme_config, {}) };
  broadcastEvent(req.params.id, 'property_theme_updated', formatted);
  res.json(formatted);
});

// ---------- Role Login (Admin / Technician) ----------
app.post('/api/auth/login', async (req, res) => {
  const { property_id, role, identifier, password } = req.body;
  if (!property_id || !role || !identifier || !password) {
    return res.status(400).json({ error: 'กรุณากรอกอีเมล/เบอร์โทร และรหัสผ่านให้ครบถ้วน' });
  }
  if (!['admin', 'technician'].includes(role)) {
    return res.status(400).json({ error: 'Role ไม่ถูกต้องสำหรับการเข้าสู่ระบบด้วยรหัสผ่าน' });
  }

  const cleanId = String(identifier).trim().toLowerCase();
  const user = await db.queryOne(
    'SELECT * FROM users WHERE property_id = ? AND role = ? AND (lower(email) = ? OR phone = ?)',
    [property_id, role, cleanId, String(identifier).trim()]
  );

  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'อีเมล/เบอร์โทร หรือรหัสผ่านไม่ถูกต้องสำหรับโครงการนี้' });
  }
  if (user.status === 'revoked') {
    return res.status(403).json({ error: 'บัญชีนี้ถูกระงับการใช้งานแล้ว' });
  }

  const token = signAuthToken({ userId: user.id, propertyId: user.property_id, role: user.role });
  res.json({ ok: true, token, user: safeUser(user) });
});

// ---------- Public Marketplace: Listings ----------
app.get('/api/listings', async (req, res) => {
  const { property_id, location, type, deal_type, minPrice, maxPrice, minSize, maxSize, q, includeUnpublished } = req.query;
  const conditions = ["p.subscription_status = 'active'"];
  const params = [];

  if (!includeUnpublished) conditions.push('l.is_published = 1');
  if (property_id && property_id !== 'all') {
    conditions.push('l.property_id = ?');
    params.push(property_id);
  }
  if (location && location !== 'all') {
    conditions.push('l.location LIKE ?');
    params.push(`%${location}%`);
  }
  if (type && type !== 'all') {
    conditions.push('l.type = ?');
    params.push(type);
  }
  if (deal_type && deal_type !== 'all') {
    conditions.push('l.deal_type = ?');
    params.push(deal_type);
  }
  if (minPrice) {
    conditions.push('l.price >= ?');
    params.push(Number(minPrice));
  }
  if (maxPrice) {
    conditions.push('l.price <= ?');
    params.push(Number(maxPrice));
  }
  if (minSize) {
    conditions.push('l.size_sqm >= ?');
    params.push(Number(minSize));
  }
  if (maxSize) {
    conditions.push('l.size_sqm <= ?');
    params.push(Number(maxSize));
  }
  if (q) {
    conditions.push('(l.title LIKE ? OR l.location LIKE ? OR l.description LIKE ? OR p.name LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await db.query(
    `SELECT l.*, p.name as property_name, p.slug as property_slug
     FROM listings l
     JOIN properties p ON l.property_id = p.id
     ${whereClause}
     ORDER BY l.created_at DESC`,
    params
  );

  res.json(rows.map((r) => ({ ...r, amenities: parseJson(r.amenities, []), images: parseJson(r.images, []) })));
});

app.get('/api/listings/:id', async (req, res) => {
  const row = await db.queryOne(
    `SELECT l.*, p.name as property_name, p.tagline as property_tagline, p.theme_config as property_theme
     FROM listings l
     JOIN properties p ON l.property_id = p.id
     WHERE l.id = ?`,
    [req.params.id]
  );
  if (!row) return res.status(404).json({ error: 'ไม่พบรายการห้องนี้' });
  res.json({
    ...row,
    amenities: parseJson(row.amenities, []),
    images: parseJson(row.images, []),
    property_theme: parseJson(row.property_theme, {}),
  });
});

app.post('/api/listings', requireAuth(['admin']), async (req, res) => {
  const {
    property_id,
    title,
    type = 'condo',
    deal_type = 'rent',
    price,
    deposit_months = 2,
    size_sqm = 30,
    bedrooms = 1,
    bathrooms = 1,
    floor = 1,
    location,
    address = '',
    promo_badge = '',
    description = '',
    amenities = [],
    images = ['/images/room-condo-1.jpg'],
    is_published = 1,
  } = req.body;

  if (!property_id || !title || !price) {
    return res.status(400).json({ error: 'กรุณากรอกข้อมูลโครงการ ชื่อประกาศ และราคาให้ครบถ้วน' });
  }

  const prop = await db.queryOne('SELECT * FROM properties WHERE id = ?', [property_id]);
  if (!prop) return res.status(404).json({ error: 'ไม่พบโครงการ' });

  const id = uid('lst');
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO listings (id, property_id, title, type, deal_type, price, deposit_months, size_sqm, bedrooms, bathrooms, floor, location, address, lat, lng, promo_badge, description, amenities, images, is_published, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      property_id,
      title,
      type,
      deal_type,
      Number(price),
      Number(deposit_months),
      Number(size_sqm),
      Number(bedrooms),
      Number(bathrooms),
      Number(floor),
      location || prop.location,
      address || prop.address,
      prop.lat,
      prop.lng,
      promo_badge,
      description,
      JSON.stringify(amenities),
      JSON.stringify(images),
      is_published ? 1 : 0,
      now,
    ]
  );

  const created = await db.queryOne('SELECT * FROM listings WHERE id = ?', [id]);
  res.status(201).json({ ...created, amenities: parseJson(created.amenities, []), images: parseJson(created.images, []) });
});

app.patch('/api/listings/:id', requireAuth(['admin']), async (req, res) => {
  const existing = await db.queryOne('SELECT * FROM listings WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'ไม่พบประกาศ' });
  if (existing.property_id !== req.auth.propertyId) return res.status(403).json({ error: 'ไม่อนุญาตให้แก้ไขประกาศข้ามโครงการ' });

  const fields = {
    title: req.body.title ?? existing.title,
    type: req.body.type ?? existing.type,
    deal_type: req.body.deal_type ?? existing.deal_type,
    price: req.body.price !== undefined ? Number(req.body.price) : existing.price,
    deposit_months: req.body.deposit_months !== undefined ? Number(req.body.deposit_months) : existing.deposit_months,
    size_sqm: req.body.size_sqm !== undefined ? Number(req.body.size_sqm) : existing.size_sqm,
    floor: req.body.floor !== undefined ? Number(req.body.floor) : existing.floor,
    location: req.body.location ?? existing.location,
    promo_badge: req.body.promo_badge ?? existing.promo_badge,
    description: req.body.description ?? existing.description,
    amenities: req.body.amenities ? JSON.stringify(req.body.amenities) : existing.amenities,
    images: req.body.images ? JSON.stringify(req.body.images) : existing.images,
    is_published: req.body.is_published !== undefined ? (req.body.is_published ? 1 : 0) : existing.is_published,
  };

  await db.execute(
    `UPDATE listings SET title=?, type=?, deal_type=?, price=?, deposit_months=?, size_sqm=?, floor=?, location=?, promo_badge=?, description=?, amenities=?, images=?, is_published=? WHERE id=?`,
    [
      fields.title,
      fields.type,
      fields.deal_type,
      fields.price,
      fields.deposit_months,
      fields.size_sqm,
      fields.floor,
      fields.location,
      fields.promo_badge,
      fields.description,
      fields.amenities,
      fields.images,
      fields.is_published,
      req.params.id,
    ]
  );

  const updated = await db.queryOne('SELECT * FROM listings WHERE id = ?', [req.params.id]);
  res.json({ ...updated, amenities: parseJson(updated.amenities, []), images: parseJson(updated.images, []) });
});

app.delete('/api/listings/:id', requireAuth(['admin']), async (req, res) => {
  const existing = await db.queryOne('SELECT * FROM listings WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'ไม่พบประกาศ' });
  if (existing.property_id !== req.auth.propertyId) return res.status(403).json({ error: 'ไม่อนุญาตให้ลบประกาศข้ามโครงการ' });
  await db.execute('DELETE FROM listings WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

// ---------- Public Bookings & Chat ----------
app.post('/api/bookings', async (req, res) => {
  const { property_id, listing_id, guest_name, guest_phone, guest_email = '', visit_date = '', visit_time = '', type = 'viewing', message = '' } = req.body;
  if (!property_id || !listing_id || !guest_name || !guest_phone) {
    return res.status(400).json({ error: 'กรุณากรอกชื่อและเบอร์ติดต่อให้ครบถ้วน' });
  }
  const id = uid('bkg');
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO bookings (id, property_id, listing_id, guest_name, guest_phone, guest_email, visit_date, visit_time, type, message, status, admin_reply, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', '', ?)`,
    [id, property_id, listing_id, guest_name, guest_phone, guest_email, visit_date, visit_time, type, message, now]
  );

  const admin = await db.queryOne("SELECT * FROM users WHERE property_id = ? AND role = 'admin' LIMIT 1", [property_id]);
  if (admin) {
    await dispatchNotifications(
      property_id,
      admin.id,
      type === 'viewing' ? '📅 มีนัดหมายดูห้องใหม่' : '💬 มีข้อความสอบถามห้องพัก',
      `${guest_name} (${guest_phone}) — ${message || `${visit_date} ${visit_time}`}`
    );
  }
  res.status(201).json(await db.queryOne('SELECT * FROM bookings WHERE id = ?', [id]));
});

app.get('/api/bookings', requireAuth(['admin']), async (req, res) => {
  const rows = await db.query(
    `SELECT b.*, l.title as listing_title
     FROM bookings b
     LEFT JOIN listings l ON b.listing_id = l.id
     WHERE b.property_id = ?
     ORDER BY b.created_at DESC`,
    [req.auth.propertyId]
  );
  res.json(rows);
});

app.patch('/api/bookings/:id', requireAuth(['admin']), async (req, res) => {
  const { status, admin_reply } = req.body;
  const existing = await db.queryOne('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลนัดหมาย' });
  if (existing.property_id !== req.auth.propertyId) return res.status(403).json({ error: 'ไม่อนุญาตให้เข้าถึงข้อมูลข้ามโครงการ' });
  await db.execute('UPDATE bookings SET status = ?, admin_reply = ? WHERE id = ?', [
    status || existing.status,
    admin_reply !== undefined ? admin_reply : existing.admin_reply,
    req.params.id,
  ]);
  res.json(await db.queryOne('SELECT * FROM bookings WHERE id = ?', [req.params.id]));
});

// ---------- Email OTP Sender ----------
async function sendOtpEmail(toEmail, otp, propertyName, roomNumber) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT || 587),
      secure: Number(SMTP_PORT) === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
    await transporter.sendMail({
      from: SMTP_FROM || `"${propertyName}" <${SMTP_USER}>`,
      to: toEmail,
      subject: `[${propertyName}] รหัส OTP ยืนยันตัวตนห้อง ${roomNumber}`,
      html: `
        <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px">
          <h2 style="color:#0f766e;margin-top:0">${propertyName}</h2>
          <p>รหัส OTP สำหรับยืนยันสิทธิ์ลูกบ้านห้อง <strong>${roomNumber}</strong> ของคุณคือ:</p>
          <div style="font-size:32px;font-weight:800;letter-spacing:6px;color:#0f172a;padding:12px 0">${otp}</div>
          <p style="color:#64748b;font-size:12px">รหัสนี้มีอายุ 5 นาที หากคุณไม่ได้เป็นผู้ทำรายการ กรุณาเพิกเฉยอีเมลนี้</p>
        </div>
      `,
    });
    return { sentViaSmtp: true };
  }
  if (!IS_PROD) {
    console.log(`[Email OTP Dev] To: ${toEmail} | Room: ${roomNumber} | OTP: ${otp}`);
  }
  return { sentViaSmtp: false };
}

// ---------- Resident OTP Gate & Whitelist Auth ----------
app.post('/api/auth/request-otp', async (req, res) => {
  const { property_id, room_number, email, identifier } = req.body;
  const contactInput = String(email || identifier || '').trim();
  if (!property_id || !room_number || !contactInput) {
    return res.status(400).json({ error: 'กรุณาระบุโครงการ เลขห้อง และอีเมลหรือเบอร์โทรที่ลงทะเบียนไว้' });
  }

  const property = await db.queryOne('SELECT * FROM properties WHERE id = ?', [property_id]);
  const room = await db.queryOne('SELECT * FROM rooms WHERE property_id = ? AND room_number = ?', [
    property_id,
    String(room_number).trim(),
  ]);

  if (!room) return res.status(404).json({ error: `ไม่พบเลขห้อง ${room_number} ในโครงการนี้` });
  if (room.whitelist_status !== 'approved') {
    return res.status(403).json({
      error:
        room.whitelist_status === 'revoked'
          ? 'สิทธิ์การเข้าใช้งานของห้องนี้ถูกระงับเนื่องจากย้ายออกแล้ว กรุณาติดต่อนิติบุคคล'
          : 'ห้องนี้ยังไม่ได้รับการอนุมัติ Whitelist จาก Admin กรุณารอการอนุมัติ',
    });
  }

  const normalizedEmail = contactInput.toLowerCase();
  const normalizedPhone = contactInput.replace(/[^0-9]/g, '');
  const roomEmail = String(room.tenant_email || '').trim().toLowerCase();
  const roomPhone = String(room.tenant_phone || '').replace(/[^0-9]/g, '');

  const matchedEmail = Boolean(roomEmail && normalizedEmail === roomEmail);
  const matchedPhone = Boolean(roomPhone && normalizedPhone && normalizedPhone === roomPhone);
  if (!matchedEmail && !matchedPhone) {
    return res.status(403).json({ error: 'อีเมลหรือเบอร์โทรไม่ตรงกับรายชื่อลูกบ้านที่ลงทะเบียนไว้กับเลขห้องนี้' });
  }

  const targetEmail = roomEmail || `${roomPhone}@resident.local`;
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const key = `${property_id}:${room.room_number}:${contactInput.toLowerCase()}`;
  otpStore.set(key, { otp, expiresAt: Date.now() + 5 * 60 * 1000, roomId: room.id, targetEmail });

  try {
    const emailResult = roomEmail
      ? await sendOtpEmail(roomEmail, otp, property?.name || 'BABA HOUSE', room.room_number)
      : { sentViaSmtp: false };
    res.json({
      ok: true,
      sentViaSmtp: emailResult.sentViaSmtp,
      message: emailResult.sentViaSmtp
        ? `ส่งรหัส OTP ไปยังอีเมล ${roomEmail} เรียบร้อยแล้ว`
        : IS_PROD
          ? 'กรุณาตรวจสอบอีเมลของคุณสำหรับรหัส OTP'
          : `ส่งรหัส OTP จำลองสำหรับ ${roomEmail || roomPhone} แล้ว`,
      ...(!emailResult.sentViaSmtp && !IS_PROD ? { demoOtp: otp } : {}),
    });
  } catch (err) {
    res.status(500).json({ error: `ส่งอีเมล OTP ไม่สำเร็จ: ${err.message}` });
  }
});

app.post('/api/auth/verify-otp', async (req, res) => {
  const { property_id, room_number, email, identifier, otp } = req.body;
  const contactInput = String(email || identifier || '').trim().toLowerCase();
  const key = `${property_id}:${String(room_number || '').trim()}:${contactInput}`;
  const record = otpStore.get(key);

  if (!record || record.expiresAt < Date.now()) {
    return res.status(400).json({ error: 'รหัส OTP หมดอายุหรือยังไม่ได้ขอรหัสใหม่' });
  }
  if (record.otp !== String(otp || '').trim()) {
    return res.status(400).json({ error: 'รหัส OTP ไม่ถูกต้อง' });
  }

  otpStore.delete(key);

  const room = await db.queryOne('SELECT * FROM rooms WHERE id = ?', [record.roomId]);
  let user = room.resident_id
    ? await db.queryOne('SELECT * FROM users WHERE id = ?', [room.resident_id])
    : await db.queryOne("SELECT * FROM users WHERE property_id = ? AND lower(email) = ? AND role = 'resident'", [
        property_id,
        record.targetEmail,
      ]);

  const now = new Date().toISOString();
  if (!user) {
    const newUserId = uid('usr_res');
    await db.execute(
      `INSERT INTO users (id, property_id, role, name, phone, email, password_hash, avatar_url, otp_verified, status, line_user_id, push_enabled, email_enabled, line_enabled, created_at)
       VALUES (?, ?, 'resident', ?, ?, ?, '', '', 1, 'active', '', 1, 1, 1, ?)`,
      [newUserId, property_id, room.tenant_name || `ลูกบ้านห้อง ${room.room_number}`, room.tenant_phone || '', record.targetEmail, now]
    );
    await db.execute('UPDATE rooms SET resident_id = ? WHERE id = ?', [newUserId, room.id]);
    user = await db.queryOne('SELECT * FROM users WHERE id = ?', [newUserId]);
  } else {
    await db.execute("UPDATE users SET otp_verified = 1, status = 'active' WHERE id = ?", [user.id]);
    user = await db.queryOne('SELECT * FROM users WHERE id = ?', [user.id]);
  }

  const token = signAuthToken({ userId: user.id, propertyId: property_id, role: 'resident', roomId: room.id });
  res.json({ ok: true, token, user: safeUser(user), room });
});

// ---------- Resident Private Dashboard & Features ----------
async function verifyResidentAccess(propertyId, userId) {
  const user = await db.queryOne("SELECT * FROM users WHERE id = ? AND property_id = ? AND role = 'resident'", [userId, propertyId]);
  if (!user) return { ok: false, status: 404, error: 'ไม่พบบัญชีลูกบ้านในโครงการนี้' };
  if (user.status === 'revoked') return { ok: false, status: 403, error: 'บัญชีนี้ถูกตัดสิทธิ์การใช้งานแล้ว (ย้ายออก)' };

  const room = await db.queryOne("SELECT * FROM rooms WHERE property_id = ? AND resident_id = ? AND whitelist_status = 'approved'", [
    propertyId,
    user.id,
  ]);
  if (!room) return { ok: false, status: 403, error: 'ห้องพักยังไม่ได้รับการอนุมัติหรือถูกยกเลิกสิทธิ์ Whitelist' };

  return { ok: true, user, room };
}

app.get('/api/resident/dashboard', requireAuth(['resident']), async (req, res) => {
  const property_id = req.auth.propertyId;
  const user_id = req.auth.userId;
  const property = await db.queryOne('SELECT * FROM properties WHERE id = ?', [property_id]);
  if (!property) return res.status(404).json({ error: 'ไม่พบโครงการ' });

  const access = await verifyResidentAccess(property_id, user_id);
  if (!access.ok) return res.status(access.status).json({ error: access.error, locked: true });

  const { user, room } = access;
  if (!user.otp_verified) {
    return res.status(403).json({
      locked: true,
      requiresOtp: true,
      room_number: room.room_number,
      email: room.tenant_email || user.email,
      error: 'กรุณายืนยันตัวตนด้วย Email OTP ครั้งแรกเพื่อปลดล็อกโหมดลูกบ้าน',
    });
  }

  const shifts = await db.query(
    `SELECT ts.*, u.name as technician_name, u.phone as technician_phone
     FROM technician_shifts ts
     JOIN users u ON ts.technician_id = u.id
     WHERE ts.property_id = ?
     ORDER BY ts.is_on_duty DESC, u.name ASC`,
    [property_id]
  );

  const repairs = (
    await db.query(
      `SELECT r.*, u.name as technician_name
       FROM repairs r
       LEFT JOIN users u ON r.technician_id = u.id
       WHERE r.property_id = ? AND r.room_id = ?
       ORDER BY r.created_at DESC`,
      [property_id, room.id]
    )
  ).map((r) => ({ ...r, before_media: parseJson(r.before_media, []) }));

  const parcels = await db.query('SELECT * FROM parcels WHERE property_id = ? AND room_id = ? ORDER BY arrived_at DESC', [
    property_id,
    room.id,
  ]);

  const bills = await db.query('SELECT * FROM bills WHERE property_id = ? AND room_id = ? ORDER BY billing_month DESC', [
    property_id,
    room.id,
  ]);

  const commonBookings = await db.query('SELECT * FROM common_bookings WHERE property_id = ? AND room_id = ? ORDER BY booking_date DESC', [
    property_id,
    room.id,
  ]);

  const notifications = await db.query(
    'SELECT * FROM notifications WHERE property_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 20',
    [property_id, user.id]
  );

  res.json({
    locked: false,
    property: { ...property, theme_config: parseJson(property.theme_config, {}) },
    user: safeUser(user),
    room,
    shifts,
    repairs,
    parcels,
    bills,
    commonBookings,
    notifications,
  });
});

// ---------- Real-Time Technician Shifts ----------
app.get('/api/technician-shifts', requireAuth(['resident', 'technician', 'admin']), async (req, res) => {
  const property_id = req.auth.propertyId;
  const shifts = await db.query(
    `SELECT ts.*, u.name as technician_name, u.phone as technician_phone
     FROM technician_shifts ts
     JOIN users u ON ts.technician_id = u.id
     WHERE ts.property_id = ?
     ORDER BY ts.is_on_duty DESC, u.name ASC`,
    [property_id]
  );

  res.json({
    shifts,
    summary: {
      total: shifts.length,
      onDuty: shifts.filter((s) => s.is_on_duty === 1).length,
      available: shifts.filter((s) => s.is_on_duty === 1 && s.availability === 'available').length,
      busy: shifts.filter((s) => s.is_on_duty === 1 && s.availability === 'busy').length,
    },
  });
});

app.post('/api/technicians/:id/shift', requireAuth(['technician']), async (req, res) => {
  const property_id = req.auth.propertyId;
  const { is_on_duty } = req.body;
  const techId = req.auth.userId;
  const shift = await db.queryOne('SELECT * FROM technician_shifts WHERE technician_id = ? AND property_id = ?', [techId, property_id]);
  if (!shift) return res.status(404).json({ error: 'ไม่พบข้อมูลเวรช่าง' });

  const nextOnDuty = is_on_duty ? 1 : 0;
  const nextAvail = !nextOnDuty ? 'off_duty' : shift.current_repair_id ? 'busy' : 'available';
  const now = new Date().toISOString();

  await db.execute('UPDATE technician_shifts SET is_on_duty = ?, availability = ?, updated_at = ? WHERE id = ?', [
    nextOnDuty,
    nextAvail,
    now,
    shift.id,
  ]);

  const updated = await db.queryOne(
    `SELECT ts.*, u.name as technician_name, u.phone as technician_phone
     FROM technician_shifts ts
     JOIN users u ON ts.technician_id = u.id
     WHERE ts.id = ?`,
    [shift.id]
  );

  broadcastEvent(property_id, 'technician_shift_updated', updated);
  res.json(updated);
});

// ---------- Repairs ----------
app.get('/api/repairs', requireAuth(['resident', 'technician', 'admin']), async (req, res) => {
  const property_id = req.auth.propertyId;
  const { room_id } = req.query;
  const rows = room_id
    ? await db.query(
        `SELECT r.*, rm.room_number, u.name as resident_name, t.name as technician_name
         FROM repairs r
         JOIN rooms rm ON r.room_id = rm.id
         JOIN users u ON r.resident_id = u.id
         LEFT JOIN users t ON r.technician_id = t.id
         WHERE r.property_id = ? AND r.room_id = ?
         ORDER BY r.created_at DESC`,
        [property_id, room_id]
      )
    : await db.query(
        `SELECT r.*, rm.room_number, u.name as resident_name, t.name as technician_name
         FROM repairs r
         JOIN rooms rm ON r.room_id = rm.id
         JOIN users u ON r.resident_id = u.id
         LEFT JOIN users t ON r.technician_id = t.id
         WHERE r.property_id = ?
         ORDER BY r.created_at DESC`,
        [property_id]
      );

  res.json(rows.map((r) => ({ ...r, before_media: parseJson(r.before_media, []) })));
});

app.post('/api/repairs', requireAuth(['resident']), async (req, res) => {
  const property_id = req.auth.propertyId;
  const resident_id = req.auth.userId;
  const { room_id, category, title, description = '', preferred_time = '', before_media = [] } = req.body;
  if (!room_id || !category || !title) {
    return res.status(400).json({ error: 'กรุณากรอกหมวดหมู่และรายละเอียดการแจ้งซ่อมให้ครบถ้วน' });
  }

  const access = await verifyResidentAccess(property_id, resident_id);
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  const id = uid('rep');
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO repairs (id, property_id, room_id, resident_id, technician_id, category, title, description, preferred_time, before_media, after_image, technician_note, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, '', '', 'pending', ?, ?)`,
    [id, property_id, room_id, resident_id, category, title, description, preferred_time, JSON.stringify(before_media), now, now]
  );

  const created = await db.queryOne(
    `SELECT r.*, rm.room_number, u.name as resident_name
     FROM repairs r
     JOIN rooms rm ON r.room_id = rm.id
     JOIN users u ON r.resident_id = u.id
     WHERE r.id = ?`,
    [id]
  );

  const formatted = { ...created, before_media: parseJson(created.before_media, []) };
  broadcastEvent(property_id, 'repair_updated', formatted);

  const techs = await db.query(
    'SELECT u.id FROM users u JOIN technician_shifts ts ON u.id = ts.technician_id WHERE u.property_id = ? AND ts.is_on_duty = 1',
    [property_id]
  );
  for (const tech of techs) {
    await dispatchNotifications(property_id, tech.id, `🔧 แจ้งซ่อมใหม่ ห้อง ${created.room_number}`, `${title} (สะดวก: ${preferred_time || 'ทุกเวลา'})`);
  }

  res.status(201).json(formatted);
});

app.post('/api/repairs/:id/accept', requireAuth(['technician']), async (req, res) => {
  const property_id = req.auth.propertyId;
  const technician_id = req.auth.userId;
  const repair = await db.queryOne('SELECT * FROM repairs WHERE id = ? AND property_id = ?', [req.params.id, property_id]);
  if (!repair) return res.status(404).json({ error: 'ไม่พบรายการแจ้งซ่อม' });

  const now = new Date().toISOString();
  await db.execute("UPDATE repairs SET technician_id = ?, status = 'in_progress', updated_at = ? WHERE id = ?", [
    technician_id,
    now,
    repair.id,
  ]);
  await db.execute(
    "UPDATE technician_shifts SET is_on_duty = 1, availability = 'busy', current_repair_id = ?, updated_at = ? WHERE technician_id = ? AND property_id = ?",
    [repair.id, now, technician_id, property_id]
  );

  const updated = await db.queryOne(
    `SELECT r.*, rm.room_number, u.name as resident_name, t.name as technician_name
     FROM repairs r
     JOIN rooms rm ON r.room_id = rm.id
     JOIN users u ON r.resident_id = u.id
     LEFT JOIN users t ON r.technician_id = t.id
     WHERE r.id = ?`,
    [repair.id]
  );

  const shift = await db.queryOne(
    `SELECT ts.*, u.name as technician_name, u.phone as technician_phone
     FROM technician_shifts ts
     JOIN users u ON ts.technician_id = u.id
     WHERE ts.technician_id = ? AND ts.property_id = ?`,
    [technician_id, property_id]
  );

  const formatted = { ...updated, before_media: parseJson(updated.before_media, []) };
  broadcastEvent(property_id, 'repair_updated', formatted);
  broadcastEvent(property_id, 'technician_shift_updated', shift);
  await dispatchNotifications(property_id, repair.resident_id, '🛠️ ช่างรับงานซ่อมแล้ว', `${updated.technician_name} กำลังดำเนินการ: ${repair.title}`);

  res.json(formatted);
});

app.post('/api/repairs/:id/complete', requireAuth(['technician']), async (req, res) => {
  const property_id = req.auth.propertyId;
  const technician_id = req.auth.userId;
  const { after_image, technician_note = '' } = req.body;
  if (!after_image) {
    return res.status(400).json({ error: 'บังคับต้องอัปโหลดรูปหลังซ่อมเสร็จก่อนปิดงาน' });
  }

  const repair = await db.queryOne('SELECT * FROM repairs WHERE id = ? AND property_id = ?', [req.params.id, property_id]);
  if (!repair) return res.status(404).json({ error: 'ไม่พบรายการแจ้งซ่อม' });

  const now = new Date().toISOString();
  await db.execute("UPDATE repairs SET status = 'completed', after_image = ?, technician_note = ?, updated_at = ? WHERE id = ?", [
    after_image,
    technician_note,
    now,
    repair.id,
  ]);

  const shift = await db.queryOne('SELECT * FROM technician_shifts WHERE technician_id = ? AND property_id = ?', [
    technician_id,
    property_id,
  ]);
  if (shift) {
    const nextAvail = shift.is_on_duty ? 'available' : 'off_duty';
    await db.execute("UPDATE technician_shifts SET availability = ?, current_repair_id = '', updated_at = ? WHERE id = ?", [
      nextAvail,
      now,
      shift.id,
    ]);
    const updatedShift = await db.queryOne(
      `SELECT ts.*, u.name as technician_name, u.phone as technician_phone
       FROM technician_shifts ts
       JOIN users u ON ts.technician_id = u.id
       WHERE ts.id = ?`,
      [shift.id]
    );
    broadcastEvent(property_id, 'technician_shift_updated', updatedShift);
  }

  const updated = await db.queryOne(
    `SELECT r.*, rm.room_number, u.name as resident_name, t.name as technician_name
     FROM repairs r
     JOIN rooms rm ON r.room_id = rm.id
     JOIN users u ON r.resident_id = u.id
     LEFT JOIN users t ON r.technician_id = t.id
     WHERE r.id = ?`,
    [repair.id]
  );

  const formatted = { ...updated, before_media: parseJson(updated.before_media, []) };
  broadcastEvent(property_id, 'repair_updated', formatted);
  await dispatchNotifications(property_id, repair.resident_id, '✅ งานซ่อมเสร็จสิ้นแล้ว', `รายการ "${repair.title}" ซ่อมเสร็จเรียบร้อย ดูรูปหลังซ่อมได้ในแอป`);

  res.json(formatted);
});

// ---------- Bills & PromptPay QR ----------
app.get('/api/bills/:id/qr', requireAuth(['resident', 'admin']), async (req, res) => {
  const bill = await db.queryOne('SELECT * FROM bills WHERE id = ?', [req.params.id]);
  if (!bill) return res.status(404).json({ error: 'ไม่พบบิลนี้' });
  if (bill.property_id !== req.auth.propertyId) return res.status(403).json({ error: 'ไม่อนุญาตให้เข้าถึงบิลข้ามโครงการ' });

  const property = await db.queryOne('SELECT * FROM properties WHERE id = ?', [bill.property_id]);
  const { payload, qrDataUrl } = await generatePromptPayQrDataUrl(property.promptpay_id, bill.total_amount);

  res.json({ bill_id: bill.id, promptpay_id: property.promptpay_id, amount: bill.total_amount, payload, qrDataUrl });
});

app.post('/api/bills/:id/slip', requireAuth(['resident']), async (req, res) => {
  const { slip_url } = req.body;
  if (!slip_url) return res.status(400).json({ error: 'กรุณาอัปโหลดรูปสลิปโอนเงิน' });

  const bill = await db.queryOne('SELECT * FROM bills WHERE id = ?', [req.params.id]);
  if (!bill) return res.status(404).json({ error: 'ไม่พบบิลนี้' });
  if (bill.property_id !== req.auth.propertyId) return res.status(403).json({ error: 'ไม่อนุญาตให้เข้าถึงบิลข้ามโครงการ' });

  await db.execute("UPDATE bills SET slip_url = ?, status = 'pending_review', reject_reason = '' WHERE id = ?", [slip_url, bill.id]);
  const updated = await db.queryOne('SELECT * FROM bills WHERE id = ?', [bill.id]);
  broadcastEvent(bill.property_id, 'bill_updated', updated);

  const admin = await db.queryOne("SELECT * FROM users WHERE property_id = ? AND role = 'admin' LIMIT 1", [bill.property_id]);
  if (admin) {
    const room = await db.queryOne('SELECT room_number FROM rooms WHERE id = ?', [bill.room_id]);
    await dispatchNotifications(
      bill.property_id,
      admin.id,
      `🧾 มีสลิปโอนเงินรอตรวจ (ห้อง ${room?.room_number || '-'})`,
      `ยอด ${bill.total_amount.toLocaleString()} บาท เดือน ${bill.billing_month}`
    );
  }
  res.json(updated);
});

// ---------- Common Area Bookings ----------
app.post('/api/common-bookings', requireAuth(['resident']), async (req, res) => {
  const property_id = req.auth.propertyId;
  const resident_id = req.auth.userId;
  const { room_id, facility_name, booking_date, time_slot } = req.body;
  if (!room_id || !facility_name || !booking_date || !time_slot) {
    return res.status(400).json({ error: 'กรุณากรอกข้อมูลการจองส่วนกลางให้ครบถ้วน' });
  }
  const id = uid('cb');
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO common_bookings (id, property_id, room_id, resident_id, facility_name, booking_date, time_slot, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)`,
    [id, property_id, room_id, resident_id, facility_name, booking_date, time_slot, now]
  );

  res.status(201).json(await db.queryOne('SELECT * FROM common_bookings WHERE id = ?', [id]));
});

// ---------- Notifications & Preferences ----------
app.patch('/api/notifications/:id/read', requireAuth(['resident', 'technician', 'admin']), async (req, res) => {
  const ntf = await db.queryOne('SELECT * FROM notifications WHERE id = ?', [req.params.id]);
  if (!ntf || ntf.property_id !== req.auth.propertyId) return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึงแจ้งเตือนนี้' });
  await db.execute('UPDATE notifications SET is_read = 1 WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

app.patch('/api/users/:id/notification-prefs', requireAuth(['resident', 'technician', 'admin']), async (req, res) => {
  if (req.params.id !== req.auth.userId && req.auth.role !== 'admin') {
    return res.status(403).json({ error: 'ไม่อนุญาตให้แก้ไขการตั้งค่าของผู้อื่น' });
  }
  const { push_enabled, email_enabled, line_enabled, line_user_id } = req.body;
  const user = await db.queryOne('SELECT * FROM users WHERE id = ? AND property_id = ?', [req.params.id, req.auth.propertyId]);
  if (!user) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });

  await db.execute('UPDATE users SET push_enabled = ?, email_enabled = ?, line_enabled = ?, line_user_id = ? WHERE id = ?', [
    push_enabled !== undefined ? (push_enabled ? 1 : 0) : user.push_enabled,
    email_enabled !== undefined ? (email_enabled ? 1 : 0) : user.email_enabled,
    line_enabled !== undefined ? (line_enabled ? 1 : 0) : user.line_enabled,
    line_user_id !== undefined ? line_user_id : user.line_user_id,
    user.id,
  ]);
  res.json(safeUser(await db.queryOne('SELECT * FROM users WHERE id = ?', [user.id])));
});

app.post('/api/notifications/test', requireAuth(['resident', 'technician', 'admin']), async (req, res) => {
  const { title = '🔔 ทดสอบการแจ้งเตือน', body = 'ระบบ Web Push, Email และ LINE Messaging API พร้อมใช้งาน' } = req.body;
  const created = await dispatchNotifications(req.auth.propertyId, req.auth.userId, title, body);
  res.json({ ok: true, created });
});

// ---------- Admin Portal Endpoints ----------
app.get('/api/admin/overview', requireAuth(['admin']), async (req, res) => {
  const propertyId = req.auth.propertyId;
  const property = await db.queryOne('SELECT * FROM properties WHERE id = ?', [propertyId]);
  if (!property) return res.status(404).json({ error: 'ไม่พบโครงการ' });

  const listings = (await db.query('SELECT * FROM listings WHERE property_id = ? ORDER BY created_at DESC', [propertyId])).map((r) => ({
    ...r,
    amenities: parseJson(r.amenities, []),
    images: parseJson(r.images, []),
  }));
  const rooms = await db.query('SELECT * FROM rooms WHERE property_id = ? ORDER BY room_number ASC', [propertyId]);
  const bills = await db.query(
    `SELECT b.*, r.room_number, r.tenant_name FROM bills b JOIN rooms r ON b.room_id = r.id WHERE b.property_id = ? ORDER BY b.created_at DESC`,
    [propertyId]
  );
  const parcels = await db.query(
    `SELECT p.*, r.room_number FROM parcels p JOIN rooms r ON p.room_id = r.id WHERE p.property_id = ? ORDER BY p.arrived_at DESC`,
    [propertyId]
  );
  const repairs = (
    await db.query(
      `SELECT rp.*, r.room_number, t.name as technician_name
       FROM repairs rp
       JOIN rooms r ON rp.room_id = r.id
       LEFT JOIN users t ON rp.technician_id = t.id
       WHERE rp.property_id = ?
       ORDER BY rp.created_at DESC`,
      [propertyId]
    )
  ).map((r) => ({ ...r, before_media: parseJson(r.before_media, []) }));
  const shifts = await db.query(
    `SELECT ts.*, u.name as technician_name, u.phone as technician_phone
     FROM technician_shifts ts
     JOIN users u ON ts.technician_id = u.id
     WHERE ts.property_id = ?`,
    [propertyId]
  );
  const bookings = await db.query(
    `SELECT bk.*, l.title as listing_title
     FROM bookings bk
     LEFT JOIN listings l ON bk.listing_id = l.id
     WHERE bk.property_id = ?
     ORDER BY bk.created_at DESC`,
    [propertyId]
  );

  res.json({
    property: { ...property, theme_config: parseJson(property.theme_config, {}) },
    listings,
    rooms,
    bills,
    parcels,
    repairs,
    shifts,
    bookings,
  });
});

app.post('/api/admin/rooms/whitelist', requireAuth(['admin']), async (req, res) => {
  const property_id = req.auth.propertyId;
  const { room_number, building = 'A', floor = 1, tenant_name, tenant_email, tenant_phone = '', monthly_rent = 0, common_fee = 0, auto_approve = true } = req.body;
  const normalizedEmail = String(tenant_email || '').trim().toLowerCase();
  if (!room_number || !tenant_name || !normalizedEmail) {
    return res.status(400).json({ error: 'กรุณากรอกเลขห้อง ชื่อผู้เช่า และอีเมลให้ครบ' });
  }

  const now = new Date().toISOString();
  const existingRoom = await db.queryOne('SELECT * FROM rooms WHERE property_id = ? AND room_number = ?', [property_id, room_number]);
  const status = auto_approve ? 'approved' : 'pending';

  let user = await db.queryOne("SELECT * FROM users WHERE property_id = ? AND lower(email) = ? AND role = 'resident'", [
    property_id,
    normalizedEmail,
  ]);
  if (!user) {
    const newUserId = uid('usr_res');
    await db.execute(
      `INSERT INTO users (id, property_id, role, name, phone, email, password_hash, avatar_url, otp_verified, status, line_user_id, push_enabled, email_enabled, line_enabled, created_at)
       VALUES (?, ?, 'resident', ?, ?, ?, '', '', 0, 'active', '', 1, 1, 1, ?)`,
      [newUserId, property_id, tenant_name, tenant_phone, normalizedEmail, now]
    );
    user = await db.queryOne('SELECT * FROM users WHERE id = ?', [newUserId]);
  } else {
    await db.execute("UPDATE users SET name = ?, phone = ?, email = ?, status = 'active' WHERE id = ?", [
      tenant_name,
      tenant_phone,
      normalizedEmail,
      user.id,
    ]);
  }

  let roomId;
  if (existingRoom) {
    roomId = existingRoom.id;
    await db.execute(
      `UPDATE rooms SET resident_id = ?, tenant_name = ?, tenant_phone = ?, tenant_email = ?, whitelist_status = ?, monthly_rent = ?, common_fee = ?, contract_start = ?, updated_at = ? WHERE id = ?`,
      [user.id, tenant_name, tenant_phone, normalizedEmail, status, Number(monthly_rent), Number(common_fee), now.slice(0, 10), now, roomId]
    );
  } else {
    roomId = uid('room');
    await db.execute(
      `INSERT INTO rooms (id, property_id, room_number, building, floor, resident_id, tenant_name, tenant_phone, tenant_email, whitelist_status, monthly_rent, common_fee, contract_start, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [roomId, property_id, room_number, building, Number(floor), user.id, tenant_name, tenant_phone, normalizedEmail, status, Number(monthly_rent), Number(common_fee), now.slice(0, 10), now]
    );
  }

  const room = await db.queryOne('SELECT * FROM rooms WHERE id = ?', [roomId]);
  broadcastEvent(property_id, 'whitelist_updated', room);
  res.status(201).json(room);
});

app.patch('/api/admin/rooms/:id/whitelist', requireAuth(['admin']), async (req, res) => {
  const { whitelist_status } = req.body;
  const room = await db.queryOne('SELECT * FROM rooms WHERE id = ?', [req.params.id]);
  if (!room) return res.status(404).json({ error: 'ไม่พบห้องพัก' });
  if (room.property_id !== req.auth.propertyId) return res.status(403).json({ error: 'ไม่อนุญาตให้แก้ไขห้องข้ามโครงการ' });

  const now = new Date().toISOString();
  await db.execute('UPDATE rooms SET whitelist_status = ?, updated_at = ? WHERE id = ?', [whitelist_status, now, room.id]);

  if (room.resident_id) {
    if (whitelist_status === 'revoked' || whitelist_status === 'vacant') {
      await db.execute("UPDATE users SET status = 'revoked', otp_verified = 0 WHERE id = ?", [room.resident_id]);
    } else if (whitelist_status === 'approved') {
      await db.execute("UPDATE users SET status = 'active' WHERE id = ?", [room.resident_id]);
    }
  }

  const updated = await db.queryOne('SELECT * FROM rooms WHERE id = ?', [room.id]);
  broadcastEvent(room.property_id, 'whitelist_updated', updated);
  res.json(updated);
});

app.post('/api/admin/technicians', requireAuth(['admin']), async (req, res) => {
  const property_id = req.auth.propertyId;
  const { name, email, phone = '', password, specialty = 'งานช่างทั่วไป' } = req.body;
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!name || !cleanEmail || !password) {
    return res.status(400).json({ error: 'กรุณากรอกชื่อ อีเมล และรหัสผ่านของช่าง' });
  }
  const techId = uid('usr_tech');
  const shiftId = uid('shift');
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO users (id, property_id, role, name, phone, email, password_hash, avatar_url, otp_verified, status, line_user_id, push_enabled, email_enabled, line_enabled, created_at)
     VALUES (?, ?, 'technician', ?, ?, ?, ?, '', 1, 'active', '', 1, 0, 1, ?)`,
    [techId, property_id, name.trim(), phone.trim(), cleanEmail, hashPassword(password), now]
  );
  await db.execute(
    `INSERT INTO technician_shifts (id, property_id, technician_id, specialty, is_on_duty, availability, current_repair_id, updated_at)
     VALUES (?, ?, ?, ?, 0, 'off_duty', '', ?)`,
    [shiftId, property_id, techId, specialty.trim(), now]
  );

  const shift = await db.queryOne(
    'SELECT ts.*, u.name as technician_name, u.phone as technician_phone FROM technician_shifts ts JOIN users u ON ts.technician_id = u.id WHERE ts.id = ?',
    [shiftId]
  );
  res.status(201).json(shift);
});

app.post('/api/admin/bills', requireAuth(['admin']), async (req, res) => {
  const property_id = req.auth.propertyId;
  const { room_id, billing_month, water_prev = 0, water_curr = 0, electric_prev = 0, electric_curr = 0, due_date } = req.body;
  const property = await db.queryOne('SELECT * FROM properties WHERE id = ?', [property_id]);
  const room = await db.queryOne('SELECT * FROM rooms WHERE id = ? AND property_id = ?', [room_id, property_id]);
  if (!property || !room) return res.status(404).json({ error: 'ไม่พบข้อมูลโครงการหรือห้องพัก' });

  const waterUnits = Math.max(0, Number(water_curr) - Number(water_prev));
  const electricUnits = Math.max(0, Number(electric_curr) - Number(electric_prev));
  const waterAmount = waterUnits * property.water_rate;
  const electricAmount = electricUnits * property.electric_rate;
  const rentAmount = room.monthly_rent || 0;
  const commonFee = room.common_fee || property.common_fee_default || 0;
  const totalAmount = rentAmount + commonFee + waterAmount + electricAmount;

  const id = uid('bill');
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO bills (id, property_id, room_id, billing_month, rent_amount, common_fee, water_prev, water_curr, water_amount, electric_prev, electric_curr, electric_amount, total_amount, status, slip_url, reject_reason, due_date, paid_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', '', '', ?, '', ?)`,
    [
      id,
      property_id,
      room_id,
      billing_month || now.slice(0, 7),
      rentAmount,
      commonFee,
      Number(water_prev),
      Number(water_curr),
      waterAmount,
      Number(electric_prev),
      Number(electric_curr),
      electricAmount,
      totalAmount,
      due_date || `${now.slice(0, 7)}-05`,
      now,
    ]
  );

  const created = await db.queryOne('SELECT b.*, r.room_number, r.tenant_name FROM bills b JOIN rooms r ON b.room_id = r.id WHERE b.id = ?', [id]);
  broadcastEvent(property_id, 'bill_updated', created);
  if (room.resident_id) {
    await dispatchNotifications(
      property_id,
      room.resident_id,
      `💳 บิลใหม่เดือน ${created.billing_month} (ห้อง ${room.room_number})`,
      `ยอดชำระรวม ${totalAmount.toLocaleString()} บาท ชำระผ่าน QR พร้อมเพย์ได้ทันที`
    );
  }
  res.status(201).json(created);
});

app.patch('/api/admin/bills/:id/review', requireAuth(['admin']), async (req, res) => {
  const { action, reject_reason = '' } = req.body;
  const bill = await db.queryOne('SELECT * FROM bills WHERE id = ?', [req.params.id]);
  if (!bill) return res.status(404).json({ error: 'ไม่พบบิลนี้' });
  if (bill.property_id !== req.auth.propertyId) return res.status(403).json({ error: 'ไม่อนุญาตให้ตรวจสลิปข้ามโครงการ' });

  const now = new Date().toISOString();
  const nextStatus = action === 'approve' ? 'paid' : 'rejected';
  await db.execute('UPDATE bills SET status = ?, reject_reason = ?, paid_at = ? WHERE id = ?', [
    nextStatus,
    action === 'reject' ? reject_reason || 'สลิปไม่ชัดเจน กรุณาอัปโหลดใหม่' : '',
    action === 'approve' ? now : '',
    bill.id,
  ]);

  const updated = await db.queryOne(
    'SELECT b.*, r.room_number, r.tenant_name, r.resident_id FROM bills b JOIN rooms r ON b.room_id = r.id WHERE b.id = ?',
    [bill.id]
  );
  broadcastEvent(bill.property_id, 'bill_updated', updated);
  if (updated.resident_id) {
    await dispatchNotifications(
      bill.property_id,
      updated.resident_id,
      action === 'approve' ? '✅ ยืนยันการชำระเงินแล้ว' : '⚠️ สลิปโอนเงินไม่ผ่านการตรวจสอบ',
      action === 'approve' ? `บิลเดือน ${bill.billing_month} ยอด ${bill.total_amount.toLocaleString()} บ. ชำระเรียบร้อย` : `เหตุผล: ${updated.reject_reason}`
    );
  }
  res.json(updated);
});

app.post('/api/admin/parcels', requireAuth(['admin']), async (req, res) => {
  const property_id = req.auth.propertyId;
  const { room_id, carrier, tracking_no, photo_url = '/images/parcel-box.svg' } = req.body;
  const room = await db.queryOne('SELECT * FROM rooms WHERE id = ? AND property_id = ?', [room_id, property_id]);
  if (!room || !carrier || !tracking_no) {
    return res.status(400).json({ error: 'กรุณาเลือกห้อง ขนส่ง และเลขพัสดุให้ครบถ้วน' });
  }

  const id = uid('pcl');
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO parcels (id, property_id, room_id, carrier, tracking_no, recipient_name, photo_url, status, arrived_at, picked_up_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'waiting', ?, '')`,
    [id, property_id, room_id, carrier, tracking_no, room.tenant_name || `ห้อง ${room.room_number}`, photo_url, now]
  );

  const created = await db.queryOne('SELECT p.*, r.room_number FROM parcels p JOIN rooms r ON p.room_id = r.id WHERE p.id = ?', [id]);
  broadcastEvent(property_id, 'parcel_updated', created);
  if (room.resident_id) {
    await dispatchNotifications(
      property_id,
      room.resident_id,
      `📦 มีพัสดุมาใหม่ (ห้อง ${room.room_number})`,
      `${carrier} (${tracking_no}) พร้อมให้รับที่นิติบุคคล`
    );
  }
  res.status(201).json(created);
});

app.patch('/api/admin/parcels/:id/pickup', requireAuth(['admin']), async (req, res) => {
  const parcel = await db.queryOne('SELECT * FROM parcels WHERE id = ?', [req.params.id]);
  if (!parcel) return res.status(404).json({ error: 'ไม่พบข้อมูลพัสดุ' });
  if (parcel.property_id !== req.auth.propertyId) return res.status(403).json({ error: 'ไม่อนุญาตให้แก้ไขพัสดุข้ามโครงการ' });

  const now = new Date().toISOString();
  await db.execute("UPDATE parcels SET status = 'picked_up', picked_up_at = ? WHERE id = ?", [now, parcel.id]);
  const updated = await db.queryOne('SELECT p.*, r.room_number FROM parcels p JOIN rooms r ON p.room_id = r.id WHERE p.id = ?', [parcel.id]);
  broadcastEvent(parcel.property_id, 'parcel_updated', updated);
  res.json(updated);
});

// Serve built frontend in production & SPA fallback
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const PORT = process.env.PORT || 3001;

async function start() {
  await initDatabase();
  await seedDatabase();
  app.listen(PORT, () => {
    console.log(`BABA HOUSE server (${db.isPostgres ? 'PostgreSQL' : 'SQLite'}) running on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
