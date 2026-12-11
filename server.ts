import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

// --- Database Initialization ---
const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.resolve(dataDir, 'nusahr.sqlite');
const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS admins (
    uid TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS positions (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    department TEXT NOT NULL,
    daily_rate INTEGER NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS employees (
    uid TEXT PRIMARY KEY,
    employee_code TEXT NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    position_id TEXT NOT NULL,
    position_title TEXT NOT NULL,
    department TEXT NOT NULL,
    daily_rate INTEGER NOT NULL,
    join_date TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    ess_enabled INTEGER NOT NULL DEFAULT 1,
    annual_leave_quota INTEGER NOT NULL DEFAULT 12,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS work_schedules (
    id TEXT PRIMARY KEY,
    company_name TEXT NOT NULL,
    work_days_json TEXT NOT NULL,
    clock_in_time TEXT NOT NULL,
    clock_out_time TEXT NOT NULL,
    late_tolerance_minutes INTEGER NOT NULL DEFAULT 15,
    holidays_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS attendance (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    employee_code TEXT NOT NULL,
    employee_name TEXT NOT NULL,
    position_title TEXT NOT NULL,
    date_key TEXT NOT NULL,
    clock_in_at TEXT NOT NULL,
    clock_in_time_str TEXT NOT NULL,
    clock_out_at TEXT,
    clock_out_time_str TEXT NOT NULL DEFAULT '',
    shift_status TEXT NOT NULL,
    late_minutes INTEGER NOT NULL DEFAULT 0,
    clock_in_photo_id TEXT NOT NULL,
    clock_out_photo_id TEXT NOT NULL DEFAULT '',
    daily_rate_snapshot INTEGER NOT NULL,
    is_eligible_for_pay INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS attendance_photos (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    attendance_id TEXT NOT NULL,
    type TEXT NOT NULL,
    date_key TEXT NOT NULL,
    image_data_url TEXT NOT NULL,
    captured_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS leave_requests (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    employee_code TEXT NOT NULL,
    employee_name TEXT NOT NULL,
    department TEXT NOT NULL,
    leave_type TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    total_days INTEGER NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Menunggu',
    admin_note TEXT NOT NULL DEFAULT '',
    reviewed_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payroll_records (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    employee_code TEXT NOT NULL,
    employee_name TEXT NOT NULL,
    position_title TEXT NOT NULL,
    period_key TEXT NOT NULL,
    period_start TEXT NOT NULL,
    period_end TEXT NOT NULL,
    valid_days INTEGER NOT NULL,
    incomplete_days INTEGER NOT NULL,
    daily_rate INTEGER NOT NULL,
    total_amount INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Diproses',
    paid_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

// --- Password & Token Helpers ---
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

interface SessionPayload {
  uid: string;
  email: string;
  role: 'admin' | 'employee';
  exp: number;
}

function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.role || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

// --- Date/Time Helpers ---
function getDateAndTimeInZone(d = new Date(), timeZone?: string): { dateKey: string; timeStr: string } {
  const safeTz = (() => {
    if (timeZone) {
      try {
        new Intl.DateTimeFormat('en-CA', { timeZone }).format(d);
        return timeZone;
      } catch {
        // Fallback to Asia/Jakarta if invalid timezone string sent
      }
    }
    return 'Asia/Jakarta';
  })();

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const hh = get('hour') === '24' ? '00' : get('hour');
  return {
    dateKey: `${get('year')}-${get('month')}-${get('day')}`,
    timeStr: `${hh}:${get('minute')}`,
  };
}

function getDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function createDemoSvgDataUrl(initials: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#0F172A"/><circle cx="120" cy="120" r="76" fill="#059669"/><text x="120" y="138" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="56" font-weight="bold">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// --- Seed Initial Demo Data (Idempotent) ---
function seedDemoData() {
  const nowIso = new Date().toISOString();

  // 1. Default work schedule
  const schedCount = db.prepare('SELECT COUNT(*) as cnt FROM work_schedules').get() as { cnt: number };
  if (schedCount.cnt === 0) {
    db.prepare(`
      INSERT INTO work_schedules (id, company_name, work_days_json, clock_in_time, clock_out_time, late_tolerance_minutes, holidays_json, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run('default', 'PT Nusantara Sejahtera', JSON.stringify([1, 2, 3, 4, 5]), '08:00', '17:00', 15, '[]', nowIso);
  }

  // 2. Demo Admins (always ensure demo admin exists)
  const insertAdmin = db.prepare(`
    INSERT OR IGNORE INTO admins (uid, email, password_hash, full_name, role, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'admin', ?, ?)
  `);
  insertAdmin.run('adm_demo_1', 'admin.hegardemo@nusahr.id', hashPassword('AdminDemo123!'), 'hegardemo', nowIso, nowIso);
  insertAdmin.run('adm_owner_1', 'arizo4212@gmail.com', hashPassword('AdminDemo123!'), 'Arizo Administrator', nowIso, nowIso);

  // 3. Default Positions
  const posCount = db.prepare('SELECT COUNT(*) as cnt FROM positions').get() as { cnt: number };
  if (posCount.cnt === 0) {
    const insertPos = db.prepare(`
      INSERT OR IGNORE INTO positions (id, title, department, daily_rate, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertPos.run('pos_staff_ops', 'Staf Operasional', 'Operasional', 175000, 'Pelaksana operasional harian dan logistik.', nowIso, nowIso);
    insertPos.run('pos_finance', 'Analis Keuangan', 'Keuangan', 250000, 'Pengelolaan pembukuan, rekonsiliasi, dan kas.', nowIso, nowIso);
    insertPos.run('pos_tech', 'Software Engineer', 'Teknologi', 350000, 'Pengembangan sistem aplikasi dan infrastruktur.', nowIso, nowIso);
    insertPos.run('pos_supervisor', 'Supervisor Lapangan', 'Operasional', 280000, 'Koordinasi shift harian dan pengawasan tim.', nowIso, nowIso);
  }

  // 4. Demo Employees
  const empCount = db.prepare('SELECT COUNT(*) as cnt FROM employees').get() as { cnt: number };
  if (empCount.cnt === 0) {
    const joinDateObj = new Date();
    joinDateObj.setDate(joinDateObj.getDate() - 45);
    const joinKey = getDateKey(joinDateObj);

    const insertEmp = db.prepare(`
      INSERT OR IGNORE INTO employees (
        uid, employee_code, full_name, email, password_hash, phone, address,
        position_id, position_title, department, daily_rate, join_date,
        is_active, ess_enabled, annual_leave_quota, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 12, ?, ?)
    `);

    insertEmp.run(
      'emp_demo_budi',
      'EMP-001',
      'hegardemo',
      'hegardemo@nusahr.id',
      hashPassword('Karyawan123!'),
      '081234567890',
      'Jl. Sudirman Kav. 24, Jakarta Selatan',
      'pos_staff_ops',
      'Staf Operasional',
      'Operasional',
      175000,
      joinKey,
      nowIso,
      nowIso
    );

    insertEmp.run(
      'emp_demo_siti',
      'EMP-002',
      'Siti Rahmawati',
      'siti.demo@nusahr.id',
      hashPassword('Karyawan123!'),
      '081298765432',
      'Jl. Gatot Subroto No. 18, Jakarta Pusat',
      'pos_finance',
      'Analis Keuangan',
      'Keuangan',
      250000,
      joinKey,
      nowIso,
      nowIso
    );

    // Seed yesterday completed attendance for Budi & Siti so payroll/reports show live figures immediately
    const yest = new Date();
    yest.setDate(yest.getDate() - 1);
    const yKey = getDateKey(yest);

    const insertPhoto = db.prepare(`
      INSERT OR IGNORE INTO attendance_photos (id, uid, attendance_id, type, date_key, image_data_url, captured_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertAtt = db.prepare(`
      INSERT OR IGNORE INTO attendance (
        id, uid, employee_code, employee_name, position_title, date_key,
        clock_in_at, clock_in_time_str, clock_out_at, clock_out_time_str,
        shift_status, late_minutes, clock_in_photo_id, clock_out_photo_id,
        daily_rate_snapshot, is_eligible_for_pay, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);

    const budiAttId = `emp_demo_budi_${yKey}`;
    insertPhoto.run(`in_${budiAttId}`, 'emp_demo_budi', budiAttId, 'clock_in', yKey, createDemoSvgDataUrl('HD'), nowIso);
    insertPhoto.run(`out_${budiAttId}`, 'emp_demo_budi', budiAttId, 'clock_out', yKey, createDemoSvgDataUrl('HD'), nowIso);
    insertAtt.run(
      budiAttId,
      'emp_demo_budi',
      'EMP-001',
      'hegardemo',
      'Staf Operasional',
      yKey,
      nowIso,
      '07:54',
      nowIso,
      '17:06',
      'Tepat Waktu',
      0,
      `in_${budiAttId}`,
      `out_${budiAttId}`,
      175000,
      'Presensi lengkap contoh demo',
      nowIso,
      nowIso
    );

    const sitiAttId = `emp_demo_siti_${yKey}`;
    insertPhoto.run(`in_${sitiAttId}`, 'emp_demo_siti', sitiAttId, 'clock_in', yKey, createDemoSvgDataUrl('SR'), nowIso);
    insertPhoto.run(`out_${sitiAttId}`, 'emp_demo_siti', sitiAttId, 'clock_out', yKey, createDemoSvgDataUrl('SR'), nowIso);
    insertAtt.run(
      sitiAttId,
      'emp_demo_siti',
      'EMP-002',
      'Siti Rahmawati',
      'Analis Keuangan',
      yKey,
      nowIso,
      '08:02',
      nowIso,
      '17:12',
      'Tepat Waktu',
      2,
      `in_${sitiAttId}`,
      `out_${sitiAttId}`,
      250000,
      'Presensi lengkap contoh demo',
      nowIso,
      nowIso
    );

    // Seed 1 pending leave request for Budi
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 4);
    const leaveDate = getDateKey(nextWeek);
    db.prepare(`
      INSERT OR IGNORE INTO leave_requests (
        id, uid, employee_code, employee_name, department, leave_type,
        start_date, end_date, total_days, reason, status, admin_note, reviewed_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu', '', '', ?, ?)
    `).run(
      'leave_demo_budi_1',
      'emp_demo_budi',
      'EMP-001',
      'hegardemo',
      'Operasional',
      'Cuti Tahunan',
      leaveDate,
      leaveDate,
      1,
      'Keperluan keluarga (data contoh demo)',
      nowIso,
      nowIso
    );
  }

  // Sync previously seeded demo records to the updated 'hegardemo' identity
  db.prepare(`UPDATE admins SET full_name = 'hegardemo', email = 'admin.hegardemo@nusahr.id' WHERE uid = 'adm_demo_1' AND email = 'admin.demo@nusahr.id'`).run();
  db.prepare(`UPDATE employees SET full_name = 'hegardemo', email = 'hegardemo@nusahr.id' WHERE uid = 'emp_demo_budi' AND email = 'budi.demo@nusahr.id'`).run();
  db.prepare(`UPDATE attendance SET employee_name = 'hegardemo' WHERE uid = 'emp_demo_budi' AND employee_name = 'Budi Santoso'`).run();
  db.prepare(`UPDATE leave_requests SET employee_name = 'hegardemo' WHERE uid = 'emp_demo_budi' AND employee_name = 'Budi Santoso'`).run();
  db.prepare(`UPDATE payroll_records SET employee_name = 'hegardemo' WHERE uid = 'emp_demo_budi' AND employee_name = 'Budi Santoso'`).run();
}

seedDemoData();

// --- Row Mappers (camelCase matching frontend types) ---
function mapAdmin(row: Record<string, unknown>) {
  return {
    uid: row.uid,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPosition(row: Record<string, unknown>) {
  return {
    id: row.id,
    title: row.title,
    department: row.department,
    dailyRate: Number(row.daily_rate),
    description: row.description,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEmployee(row: Record<string, unknown>) {
  return {
    uid: row.uid,
    employeeCode: row.employee_code,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    address: row.address,
    positionId: row.position_id,
    positionTitle: row.position_title,
    department: row.department,
    dailyRate: Number(row.daily_rate),
    joinDate: row.join_date,
    isActive: Boolean(row.is_active),
    essEnabled: Boolean(row.ess_enabled),
    annualLeaveQuota: Number(row.annual_leave_quota),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSchedule(row: Record<string, unknown>) {
  return {
    id: row.id,
    companyName: row.company_name,
    workDays: JSON.parse(String(row.work_days_json || '[]')),
    clockInTime: row.clock_in_time,
    clockOutTime: row.clock_out_time,
    lateToleranceMinutes: Number(row.late_tolerance_minutes),
    holidays: JSON.parse(String(row.holidays_json || '[]')),
    updatedAt: row.updated_at,
  };
}

function mapAttendance(row: Record<string, unknown>) {
  return {
    id: row.id,
    uid: row.uid,
    employeeCode: row.employee_code,
    employeeName: row.employee_name,
    positionTitle: row.position_title,
    dateKey: row.date_key,
    clockInAt: row.clock_in_at,
    clockInTimeStr: row.clock_in_time_str,
    clockOutAt: row.clock_out_at,
    clockOutTimeStr: row.clock_out_time_str,
    shiftStatus: row.shift_status,
    lateMinutes: Number(row.late_minutes),
    clockInPhotoId: row.clock_in_photo_id,
    clockOutPhotoId: row.clock_out_photo_id,
    dailyRateSnapshot: Number(row.daily_rate_snapshot),
    isEligibleForPay: Boolean(row.is_eligible_for_pay),
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapLeave(row: Record<string, unknown>) {
  return {
    id: row.id,
    uid: row.uid,
    employeeCode: row.employee_code,
    employeeName: row.employee_name,
    department: row.department,
    leaveType: row.leave_type,
    startDate: row.start_date,
    endDate: row.end_date,
    totalDays: Number(row.total_days),
    reason: row.reason,
    status: row.status,
    adminNote: row.admin_note,
    reviewedBy: row.reviewed_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPayroll(row: Record<string, unknown>) {
  return {
    id: row.id,
    uid: row.uid,
    employeeCode: row.employee_code,
    employeeName: row.employee_name,
    positionTitle: row.position_title,
    periodKey: row.period_key,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    validDays: Number(row.valid_days),
    incompleteDays: Number(row.incomplete_days),
    dailyRate: Number(row.daily_rate),
    totalAmount: Number(row.total_amount),
    status: row.status,
    paidAt: row.paid_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// --- Real-Time SSE Clients ---
interface SseClient {
  id: string;
  user: SessionPayload;
  res: Response;
}
const sseClients = new Map<string, SseClient>();

function broadcastRealtimeUpdate(scope: string, targetUid?: string) {
  const payload = JSON.stringify({ scope, targetUid: targetUid || null, ts: Date.now() });
  for (const client of sseClients.values()) {
    if (client.user.role === 'admin' || !targetUid || client.user.uid === targetUid) {
      client.res.write(`event: hrm_update\ndata: ${payload}\n\n`);
    }
  }
}

setInterval(() => {
  for (const client of sseClients.values()) {
    client.res.write(`: heartbeat ${Date.now()}\n\n`);
  }
}, 25000);

// --- Express App ---
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

interface AuthenticatedRequest extends Request {
  authUser?: SessionPayload;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : null;
  const session = verifySessionToken(bearerToken || queryToken);
  if (!session) {
    res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.' });
    return;
  }
  req.authUser = session;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Akses ditolak. Khusus Administrator Backoffice.' });
    return;
  }
  next();
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// Quick name-only login / instant registration (no friction)
app.post('/api/auth/quick-access', (req, res) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 80) : '';
  const portalMode = req.body?.portalMode === 'admin' ? 'admin' : 'employee';

  if (fullName.length < 2) {
    res.status(400).json({ error: 'Masukkan nama minimal 2 karakter.' });
    return;
  }

  const slug =
    fullName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '') || `user${Date.now()}`;
  const nowIso = new Date().toISOString();

  if (portalMode === 'admin') {
    let adminRow = db
      .prepare('SELECT * FROM admins WHERE LOWER(full_name) = ? OR LOWER(email) = ? LIMIT 1')
      .get(fullName.toLowerCase(), fullName.toLowerCase()) as Record<string, unknown> | undefined;

    if (!adminRow) {
      const uid = `adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      let email = `${slug}.admin@nusahr.id`;
      if (db.prepare('SELECT uid FROM admins WHERE LOWER(email) = ?').get(email)) {
        email = `${slug}.${Date.now().toString().slice(-4)}@nusahr.id`;
      }
      db.prepare(`
        INSERT INTO admins (uid, email, password_hash, full_name, role, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'admin', ?, ?)
      `).run(uid, email, hashPassword(crypto.randomBytes(12).toString('hex')), fullName, nowIso, nowIso);
      adminRow = db.prepare('SELECT * FROM admins WHERE uid = ?').get(uid) as Record<string, unknown>;
      broadcastRealtimeUpdate('admins');
    }

    const token = signSessionToken({
      uid: String(adminRow.uid),
      email: String(adminRow.email),
      role: 'admin',
    });
    res.json({ token, role: 'admin', adminProfile: mapAdmin(adminRow) });
    return;
  }

  let empRow = db
    .prepare('SELECT * FROM employees WHERE LOWER(full_name) = ? OR LOWER(email) = ? OR LOWER(employee_code) = ? LIMIT 1')
    .get(fullName.toLowerCase(), fullName.toLowerCase(), fullName.toLowerCase()) as Record<string, unknown> | undefined;

  if (!empRow) {
    const posRow = (db.prepare('SELECT * FROM positions ORDER BY daily_rate ASC LIMIT 1').get() as Record<string, unknown> | undefined) || {
      id: 'pos_staff_ops',
      title: 'Staf Operasional',
      department: 'Operasional',
      daily_rate: 175000,
    };
    const countRow = db.prepare('SELECT COUNT(*) as cnt FROM employees').get() as { cnt: number };
    const empCode = `EMP-${String(countRow.cnt + 1).padStart(3, '0')}`;
    const uid = `emp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let email = `${slug}@nusahr.id`;
    if (db.prepare('SELECT uid FROM employees WHERE LOWER(email) = ?').get(email)) {
      email = `${slug}.${Date.now().toString().slice(-4)}@nusahr.id`;
    }

    db.prepare(`
      INSERT INTO employees (
        uid, employee_code, full_name, email, password_hash, phone, address,
        position_id, position_title, department, daily_rate, join_date,
        is_active, ess_enabled, annual_leave_quota, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, '', '', ?, ?, ?, ?, ?, 1, 1, 12, ?, ?)
    `).run(
      uid,
      empCode,
      fullName,
      email,
      hashPassword('Karyawan123!'),
      String(posRow.id),
      String(posRow.title),
      String(posRow.department),
      Number(posRow.daily_rate),
      getDateKey(),
      nowIso,
      nowIso
    );
    empRow = db.prepare('SELECT * FROM employees WHERE uid = ?').get(uid) as Record<string, unknown>;
    broadcastRealtimeUpdate('employees');
  }

  if (!empRow.is_active || !empRow.ess_enabled) {
    res.status(403).json({
      error: 'Akun ESS Anda sedang dinonaktifkan oleh HR/Manajemen. Hubungi Admin Backoffice.',
    });
    return;
  }

  const token = signSessionToken({
    uid: String(empRow.uid),
    email: String(empRow.email),
    role: 'employee',
  });
  res.json({ token, role: 'employee', employeeProfile: mapEmployee(empRow) });
});

// Login endpoint (supports email or demo username 'hegardemo')
app.post('/api/auth/login', (req, res) => {
  const rawIdentifier = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const portalMode = req.body?.portalMode === 'admin' ? 'admin' : 'employee';

  if (!rawIdentifier || !password) {
    res.status(400).json({ error: 'Email/akun dan password wajib diisi.' });
    return;
  }

  if (portalMode === 'admin') {
    const adminLookup =
      rawIdentifier === 'admin.demo@nusahr.id' || rawIdentifier === 'hegardemo'
        ? 'admin.hegardemo@nusahr.id'
        : rawIdentifier;
    const adminRow = db
      .prepare('SELECT * FROM admins WHERE LOWER(email) = ? OR LOWER(full_name) = ? LIMIT 1')
      .get(adminLookup, rawIdentifier) as Record<string, unknown> | undefined;
    if (!adminRow) {
      const empRow = db
        .prepare('SELECT uid FROM employees WHERE LOWER(email) = ? OR LOWER(full_name) = ? LIMIT 1')
        .get(rawIdentifier, rawIdentifier);
      res.status(401).json({
        error: empRow
          ? 'Akun ini terdaftar sebagai Karyawan. Silakan beralih ke tab Mobile PWA (HP).'
          : 'Email atau password Admin tidak sesuai.',
      });
      return;
    }
    if (!verifyPassword(password, String(adminRow.password_hash))) {
      res.status(401).json({ error: 'Email atau password Admin tidak sesuai.' });
      return;
    }
    const token = signSessionToken({ uid: String(adminRow.uid), email: String(adminRow.email), role: 'admin' });
    res.json({ token, role: 'admin', adminProfile: mapAdmin(adminRow) });
    return;
  }

  const empLookup =
    rawIdentifier === 'budi.demo@nusahr.id' || rawIdentifier === 'hegardemo'
      ? 'hegardemo@nusahr.id'
      : rawIdentifier;
  const empRow = db
    .prepare('SELECT * FROM employees WHERE LOWER(email) = ? OR LOWER(full_name) = ? OR LOWER(employee_code) = ? LIMIT 1')
    .get(empLookup, rawIdentifier, rawIdentifier) as Record<string, unknown> | undefined;
  if (!empRow) {
    const adminRow = db
      .prepare('SELECT uid FROM admins WHERE LOWER(email) = ? OR LOWER(full_name) = ? LIMIT 1')
      .get(rawIdentifier, rawIdentifier);
    res.status(401).json({
      error: adminRow
        ? 'Akun ini adalah Administrator. Silakan beralih ke tab Backoffice (Laptop).'
        : 'Email atau password Karyawan tidak sesuai.',
    });
    return;
  }
  if (!verifyPassword(password, String(empRow.password_hash))) {
    res.status(401).json({ error: 'Email atau password Karyawan tidak sesuai.' });
    return;
  }
  if (!empRow.is_active || !empRow.ess_enabled) {
    res.status(403).json({
      error: 'Akun ESS Anda sedang dinonaktifkan oleh HR/Manajemen. Hubungi Admin Backoffice.',
    });
    return;
  }
  const token = signSessionToken({ uid: String(empRow.uid), email: String(empRow.email), role: 'employee' });
  res.json({ token, role: 'employee', employeeProfile: mapEmployee(empRow) });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  if (user.role === 'admin') {
    const row = db.prepare('SELECT * FROM admins WHERE uid = ?').get(user.uid) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(401).json({ error: 'Akun Admin tidak ditemukan.' });
      return;
    }
    res.json({ role: 'admin', adminProfile: mapAdmin(row) });
    return;
  }
  const row = db.prepare('SELECT * FROM employees WHERE uid = ?').get(user.uid) as Record<string, unknown> | undefined;
  if (!row || !row.is_active || !row.ess_enabled) {
    res.status(401).json({ error: 'Akun Karyawan tidak aktif.' });
    return;
  }
  res.json({ role: 'employee', employeeProfile: mapEmployee(row) });
});

// Real-Time SSE Stream
app.get('/api/realtime/stream', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  const clientId = `${user.uid}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  sseClients.set(clientId, { id: clientId, user, res });
  res.write(`event: connected\ndata: ${JSON.stringify({ clientId, ts: Date.now() })}\n\n`);

  req.on('close', () => {
    sseClients.delete(clientId);
  });
});

// Bootstrap Data
app.get('/api/hrm/bootstrap', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const schedRow = db.prepare('SELECT * FROM work_schedules WHERE id = ?').get('default') as Record<string, unknown> | undefined;
  const schedule = schedRow
    ? mapSchedule(schedRow)
    : {
        id: 'default',
        companyName: 'PT Nusantara Sejahtera',
        workDays: [1, 2, 3, 4, 5],
        clockInTime: '08:00',
        clockOutTime: '17:00',
        lateToleranceMinutes: 15,
        holidays: [],
      };

  if (user.role === 'admin') {
    const positions = (db.prepare('SELECT * FROM positions ORDER BY title ASC').all() as Record<string, unknown>[]).map(mapPosition);
    const employees = (db.prepare('SELECT * FROM employees ORDER BY full_name ASC').all() as Record<string, unknown>[]).map(mapEmployee);
    const attendance = (db.prepare('SELECT * FROM attendance ORDER BY date_key DESC, clock_in_at DESC LIMIT 300').all() as Record<string, unknown>[]).map(mapAttendance);
    const leaves = (db.prepare('SELECT * FROM leave_requests ORDER BY start_date DESC, created_at DESC LIMIT 200').all() as Record<string, unknown>[]).map(mapLeave);
    const payrolls = (db.prepare('SELECT * FROM payroll_records ORDER BY period_start DESC LIMIT 200').all() as Record<string, unknown>[]).map(mapPayroll);
    const admins = (db.prepare('SELECT * FROM admins ORDER BY full_name ASC').all() as Record<string, unknown>[]).map(mapAdmin);
    res.json({ schedule, positions, employees, attendance, leaves, payrolls, admins });
    return;
  }

  const empRow = db.prepare('SELECT * FROM employees WHERE uid = ?').get(user.uid) as Record<string, unknown> | undefined;
  if (!empRow) {
    res.status(404).json({ error: 'Profil karyawan tidak ditemukan.' });
    return;
  }
  const attendance = (db.prepare('SELECT * FROM attendance WHERE uid = ? ORDER BY date_key DESC LIMIT 120').all(user.uid) as Record<string, unknown>[]).map(mapAttendance);
  const leaves = (db.prepare('SELECT * FROM leave_requests WHERE uid = ? ORDER BY start_date DESC LIMIT 100').all(user.uid) as Record<string, unknown>[]).map(mapLeave);
  const payrolls = (db.prepare('SELECT * FROM payroll_records WHERE uid = ? ORDER BY period_start DESC LIMIT 60').all(user.uid) as Record<string, unknown>[]).map(mapPayroll);
  res.json({ schedule, employee: mapEmployee(empRow), attendance, leaves, payrolls });
});

// Shared Photo Fetch
app.get('/api/attendance-photos/:photoId', requireAuth, (req: AuthenticatedRequest, res) => {
  const photoId = String(req.params.photoId || '');
  const row = db.prepare('SELECT * FROM attendance_photos WHERE id = ?').get(photoId) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Foto presensi tidak ditemukan.' });
    return;
  }
  if (req.authUser!.role !== 'admin' && row.uid !== req.authUser!.uid) {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke foto ini.' });
    return;
  }
  res.json({
    id: row.id,
    uid: row.uid,
    attendanceId: row.attendance_id,
    type: row.type,
    dateKey: row.date_key,
    imageDataUrl: row.image_data_url,
    capturedAt: row.captured_at,
  });
});

// --- Employee Actions ---
app.post('/api/employee/clock-in', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  if (user.role !== 'employee') {
    res.status(403).json({ error: 'Hanya akun karyawan yang dapat melakukan Clock-In.' });
    return;
  }
  const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl : '';
  if (!imageDataUrl.startsWith('data:image/')) {
    res.status(400).json({ error: 'Foto selfie wajib diambil saat Clock-In.' });
    return;
  }

  const empRow = db.prepare('SELECT * FROM employees WHERE uid = ?').get(user.uid) as Record<string, unknown> | undefined;
  if (!empRow || !empRow.is_active) {
    res.status(403).json({ error: 'Akun karyawan tidak aktif.' });
    return;
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const clientTz = typeof req.body?.timeZone === 'string' ? req.body.timeZone : undefined;
  const { dateKey, timeStr: clockInTimeStr } = getDateAndTimeInZone(now, clientTz);
  const attendanceId = `${user.uid}_${dateKey}`;

  const existing = db.prepare('SELECT id FROM attendance WHERE id = ?').get(attendanceId);
  if (existing) {
    res.status(409).json({ error: 'Anda sudah melakukan Clock-In hari ini.' });
    return;
  }

  const schedRow = db.prepare('SELECT * FROM work_schedules WHERE id = ?').get('default') as Record<string, unknown> | undefined;
  const schedIn = String(schedRow?.clock_in_time || '08:00');
  const tolerance = Number(schedRow?.late_tolerance_minutes ?? 15);
  const [inH, inM] = clockInTimeStr.split(':').map(Number);
  const [sH, sM] = schedIn.split(':').map(Number);
  const diff = inH * 60 + inM - (sH * 60 + sM);
  const shiftStatus = diff <= tolerance ? 'Tepat Waktu' : 'Terlambat';
  const lateMinutes = diff > 0 ? diff : 0;

  const photoId = `in_${user.uid}_${dateKey}_${Date.now()}`;

  db.prepare(`
    INSERT INTO attendance_photos (id, uid, attendance_id, type, date_key, image_data_url, captured_at)
    VALUES (?, ?, ?, 'clock_in', ?, ?, ?)
  `).run(photoId, user.uid, attendanceId, dateKey, imageDataUrl, nowIso);

  db.prepare(`
    INSERT INTO attendance (
      id, uid, employee_code, employee_name, position_title, date_key,
      clock_in_at, clock_in_time_str, clock_out_at, clock_out_time_str,
      shift_status, late_minutes, clock_in_photo_id, clock_out_photo_id,
      daily_rate_snapshot, is_eligible_for_pay, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, '', ?, ?, ?, '', ?, 0, '', ?, ?)
  `).run(
    attendanceId,
    user.uid,
    String(empRow.employee_code || ''),
    String(empRow.full_name || ''),
    String(empRow.position_title || ''),
    dateKey,
    nowIso,
    clockInTimeStr,
    shiftStatus,
    lateMinutes,
    photoId,
    Number(empRow.daily_rate || 0),
    nowIso,
    nowIso
  );

  broadcastRealtimeUpdate('attendance', user.uid);
  res.json({ ok: true, id: attendanceId, clockInTimeStr, shiftStatus });
});

app.post('/api/employee/clock-out', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  if (user.role !== 'employee') {
    res.status(403).json({ error: 'Hanya akun karyawan yang dapat melakukan Clock-Out.' });
    return;
  }
  const attendanceId = typeof req.body?.attendanceId === 'string' ? req.body.attendanceId : '';
  const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl : '';
  if (!imageDataUrl.startsWith('data:image/')) {
    res.status(400).json({ error: 'Foto selfie wajib diambil saat Clock-Out.' });
    return;
  }

  const attRow = db.prepare('SELECT * FROM attendance WHERE id = ? AND uid = ?').get(attendanceId, user.uid) as Record<string, unknown> | undefined;
  if (!attRow) {
    res.status(404).json({ error: 'Catatan Clock-In hari ini tidak ditemukan.' });
    return;
  }
  if (attRow.clock_out_time_str) {
    res.status(409).json({ error: 'Anda sudah melakukan Clock-Out hari ini.' });
    return;
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const clientTz = typeof req.body?.timeZone === 'string' ? req.body.timeZone : undefined;
  const { timeStr: clockOutTimeStr } = getDateAndTimeInZone(now, clientTz);
  const photoId = `out_${user.uid}_${String(attRow.date_key)}_${Date.now()}`;

  db.prepare(`
    INSERT INTO attendance_photos (id, uid, attendance_id, type, date_key, image_data_url, captured_at)
    VALUES (?, ?, ?, 'clock_out', ?, ?, ?)
  `).run(photoId, user.uid, attendanceId, String(attRow.date_key), imageDataUrl, nowIso);

  db.prepare(`
    UPDATE attendance
    SET clock_out_at = ?, clock_out_time_str = ?, clock_out_photo_id = ?, is_eligible_for_pay = 1, updated_at = ?
    WHERE id = ? AND uid = ?
  `).run(nowIso, clockOutTimeStr, photoId, nowIso, attendanceId, user.uid);

  broadcastRealtimeUpdate('attendance', user.uid);
  res.json({ ok: true, clockOutTimeStr });
});

app.post('/api/employee/leaves', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  if (user.role !== 'employee') {
    res.status(403).json({ error: 'Hanya karyawan yang dapat mengajukan cuti.' });
    return;
  }
  const empRow = db.prepare('SELECT * FROM employees WHERE uid = ?').get(user.uid) as Record<string, unknown> | undefined;
  if (!empRow) {
    res.status(404).json({ error: 'Profil karyawan tidak ditemukan.' });
    return;
  }

  const leaveType = String(req.body?.leaveType || 'Cuti Tahunan');
  const startDate = String(req.body?.startDate || '');
  const endDate = String(req.body?.endDate || '');
  const reason = String(req.body?.reason || '').trim();
  const totalDays = Number(req.body?.totalDays || 1);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || reason.length < 3) {
    res.status(400).json({ error: 'Lengkapi tanggal dan alasan pengajuan cuti minimal 3 karakter.' });
    return;
  }

  const id = `leave_${user.uid}_${Date.now()}`;
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO leave_requests (
      id, uid, employee_code, employee_name, department, leave_type,
      start_date, end_date, total_days, reason, status, admin_note, reviewed_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu', '', '', ?, ?)
  `).run(
    id,
    user.uid,
    String(empRow.employee_code || ''),
    String(empRow.full_name || ''),
    String(empRow.department || ''),
    leaveType,
    startDate,
    endDate,
    totalDays,
    reason,
    nowIso,
    nowIso
  );

  broadcastRealtimeUpdate('leaves', user.uid);
  res.json({ ok: true, id });
});

app.put('/api/employee/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser!;
  const phone = String(req.body?.phone || '').trim().slice(0, 30);
  const address = String(req.body?.address || '').trim().slice(0, 250);
  const nowIso = new Date().toISOString();

  db.prepare('UPDATE employees SET phone = ?, address = ?, updated_at = ? WHERE uid = ?').run(
    phone,
    address,
    nowIso,
    user.uid
  );

  broadcastRealtimeUpdate('employees', user.uid);
  res.json({ ok: true });
});

// --- Admin Management Routes ---
app.post('/api/admin/seed-demo', requireAuth, requireAdmin, (_req, res) => {
  seedDemoData();
  broadcastRealtimeUpdate('all');
  res.json({ ok: true });
});

app.post('/api/admin/admins', requireAuth, requireAdmin, (req, res) => {
  const fullName = String(req.body?.fullName || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!fullName || !email || password.length < 6) {
    res.status(400).json({ error: 'Nama, email, dan password minimal 6 karakter wajib diisi.' });
    return;
  }
  const dup = db.prepare('SELECT uid FROM admins WHERE LOWER(email) = ?').get(email);
  if (dup) {
    res.status(409).json({ error: 'Email admin sudah terdaftar.' });
    return;
  }

  const uid = `adm_${Date.now()}`;
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO admins (uid, email, password_hash, full_name, role, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'admin', ?, ?)
  `).run(uid, email, hashPassword(password), fullName, nowIso, nowIso);

  broadcastRealtimeUpdate('admins');
  res.json({ ok: true, uid });
});

app.post('/api/admin/positions', requireAuth, requireAdmin, (req, res) => {
  const id = typeof req.body?.id === 'string' && req.body.id ? req.body.id : `pos_${Date.now()}`;
  const title = String(req.body?.title || '').trim();
  const department = String(req.body?.department || '').trim();
  const dailyRate = Math.max(0, Number(req.body?.dailyRate || 0));
  const description = String(req.body?.description || '').trim().slice(0, 300);

  if (!title || !department) {
    res.status(400).json({ error: 'Nama jabatan dan departemen wajib diisi.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const existing = db.prepare('SELECT id FROM positions WHERE id = ?').get(id);
  if (existing) {
    db.prepare(`
      UPDATE positions SET title = ?, department = ?, daily_rate = ?, description = ?, updated_at = ?
      WHERE id = ?
    `).run(title, department, dailyRate, description, nowIso, id);
  } else {
    db.prepare(`
      INSERT INTO positions (id, title, department, daily_rate, description, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, title, department, dailyRate, description, nowIso, nowIso);
  }

  broadcastRealtimeUpdate('positions');
  res.json({ ok: true, id });
});

app.delete('/api/admin/positions/:id', requireAuth, requireAdmin, (req, res) => {
  db.prepare('DELETE FROM positions WHERE id = ?').run(String(req.params.id));
  broadcastRealtimeUpdate('positions');
  res.json({ ok: true });
});

app.post('/api/admin/employees', requireAuth, requireAdmin, (req, res) => {
  const employeeCode = String(req.body?.employeeCode || '').trim();
  const fullName = String(req.body?.fullName || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const phone = String(req.body?.phone || '').trim();
  const address = String(req.body?.address || '').trim();
  const positionId = String(req.body?.positionId || '');
  const dailyRate = Math.max(0, Number(req.body?.dailyRate || 0));
  const joinDate = String(req.body?.joinDate || getDateKey());
  const annualLeaveQuota = Math.max(0, Number(req.body?.annualLeaveQuota ?? 12));
  const essEnabled = req.body?.essEnabled !== false;

  if (!employeeCode || !fullName || !email || password.length < 6 || !positionId) {
    res.status(400).json({ error: 'Lengkapi NIP, nama, email, jabatan, dan password minimal 6 karakter.' });
    return;
  }

  const posRow = db.prepare('SELECT * FROM positions WHERE id = ?').get(positionId) as Record<string, unknown> | undefined;
  if (!posRow) {
    res.status(400).json({ error: 'Jabatan tidak ditemukan.' });
    return;
  }

  const dup = db.prepare('SELECT uid FROM employees WHERE LOWER(email) = ?').get(email);
  if (dup) {
    res.status(409).json({ error: 'Email karyawan sudah digunakan.' });
    return;
  }

  const uid = `emp_${Date.now()}`;
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO employees (
      uid, employee_code, full_name, email, password_hash, phone, address,
      position_id, position_title, department, daily_rate, join_date,
      is_active, ess_enabled, annual_leave_quota, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
  `).run(
    uid,
    employeeCode,
    fullName,
    email,
    hashPassword(password),
    phone,
    address,
    positionId,
    String(posRow.title),
    String(posRow.department),
    dailyRate,
    joinDate,
    essEnabled ? 1 : 0,
    annualLeaveQuota,
    nowIso,
    nowIso
  );

  broadcastRealtimeUpdate('employees');
  res.json({ ok: true, uid });
});

app.put('/api/admin/employees/:uid', requireAuth, requireAdmin, (req, res) => {
  const uid = String(req.params.uid);
  const employeeCode = String(req.body?.employeeCode || '').trim();
  const fullName = String(req.body?.fullName || '').trim();
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const phone = String(req.body?.phone || '').trim();
  const address = String(req.body?.address || '').trim();
  const positionId = String(req.body?.positionId || '');
  const dailyRate = Math.max(0, Number(req.body?.dailyRate || 0));
  const joinDate = String(req.body?.joinDate || getDateKey());
  const isActive = req.body?.isActive !== false ? 1 : 0;
  const essEnabled = req.body?.essEnabled !== false ? 1 : 0;
  const annualLeaveQuota = Math.max(0, Number(req.body?.annualLeaveQuota ?? 12));

  const existingEmp = db.prepare('SELECT email FROM employees WHERE uid = ?').get(uid) as { email: string } | undefined;
  if (!existingEmp) {
    res.status(404).json({ error: 'Karyawan tidak ditemukan.' });
    return;
  }

  const nextEmail = email || existingEmp.email;
  if (nextEmail !== existingEmp.email) {
    const dup = db.prepare('SELECT uid FROM employees WHERE LOWER(email) = ? AND uid != ?').get(nextEmail, uid);
    if (dup) {
      res.status(409).json({ error: 'Email ESS tersebut sudah digunakan karyawan lain.' });
      return;
    }
  }

  const posRow = db.prepare('SELECT * FROM positions WHERE id = ?').get(positionId) as Record<string, unknown> | undefined;
  if (!posRow) {
    res.status(400).json({ error: 'Jabatan tidak ditemukan.' });
    return;
  }

  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE employees
    SET employee_code = ?, full_name = ?, email = ?, phone = ?, address = ?,
        position_id = ?, position_title = ?, department = ?, daily_rate = ?,
        join_date = ?, is_active = ?, ess_enabled = ?, annual_leave_quota = ?, updated_at = ?
    WHERE uid = ?
  `).run(
    employeeCode,
    fullName,
    nextEmail,
    phone,
    address,
    positionId,
    String(posRow.title),
    String(posRow.department),
    dailyRate,
    joinDate,
    isActive,
    essEnabled,
    annualLeaveQuota,
    nowIso,
    uid
  );

  broadcastRealtimeUpdate('employees', uid);
  res.json({ ok: true });
});

app.post('/api/admin/employees/:uid/password', requireAuth, requireAdmin, (req, res) => {
  const uid = String(req.params.uid);
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 6) {
    res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    return;
  }
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE employees SET password_hash = ?, updated_at = ? WHERE uid = ?').run(
    hashPassword(newPassword),
    nowIso,
    uid
  );
  broadcastRealtimeUpdate('employees', uid);
  res.json({ ok: true });
});

app.delete('/api/admin/employees/:uid', requireAuth, requireAdmin, (req, res) => {
  db.prepare('DELETE FROM employees WHERE uid = ?').run(String(req.params.uid));
  broadcastRealtimeUpdate('employees');
  res.json({ ok: true });
});

app.put('/api/admin/schedule', requireAuth, requireAdmin, (req, res) => {
  const companyName = String(req.body?.companyName || 'PT Nusantara Sejahtera').trim();
  const workDays = Array.isArray(req.body?.workDays) ? req.body.workDays : [1, 2, 3, 4, 5];
  const clockInTime = String(req.body?.clockInTime || '08:00');
  const clockOutTime = String(req.body?.clockOutTime || '17:00');
  const lateToleranceMinutes = Math.max(0, Number(req.body?.lateToleranceMinutes ?? 15));
  const holidays = Array.isArray(req.body?.holidays) ? req.body.holidays : [];
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO work_schedules (id, company_name, work_days_json, clock_in_time, clock_out_time, late_tolerance_minutes, holidays_json, updated_at)
    VALUES ('default', ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      company_name = excluded.company_name,
      work_days_json = excluded.work_days_json,
      clock_in_time = excluded.clock_in_time,
      clock_out_time = excluded.clock_out_time,
      late_tolerance_minutes = excluded.late_tolerance_minutes,
      holidays_json = excluded.holidays_json,
      updated_at = excluded.updated_at
  `).run(
    companyName,
    JSON.stringify(workDays),
    clockInTime,
    clockOutTime,
    lateToleranceMinutes,
    JSON.stringify(holidays),
    nowIso
  );

  broadcastRealtimeUpdate('schedule');
  res.json({ ok: true });
});

app.put('/api/admin/attendance/:id', requireAuth, requireAdmin, (req, res) => {
  const id = String(req.params.id);
  const clockOutTimeStr = String(req.body?.clockOutTimeStr || '');
  const isEligibleForPay = req.body?.isEligibleForPay ? 1 : 0;
  const notes = String(req.body?.notes || '').trim().slice(0, 300);
  const nowIso = new Date().toISOString();

  const row = db.prepare('SELECT uid FROM attendance WHERE id = ?').get(id) as { uid?: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Catatan presensi tidak ditemukan.' });
    return;
  }

  db.prepare(`
    UPDATE attendance
    SET clock_out_time_str = ?, clock_out_at = ?, is_eligible_for_pay = ?, notes = ?, updated_at = ?
    WHERE id = ?
  `).run(clockOutTimeStr, clockOutTimeStr ? nowIso : null, isEligibleForPay, notes, nowIso, id);

  broadcastRealtimeUpdate('attendance', row.uid);
  res.json({ ok: true });
});

app.put('/api/admin/leaves/:id/review', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const status = req.body?.status === 'Disetujui' ? 'Disetujui' : 'Ditolak';
  const adminNote = String(req.body?.adminNote || '').trim().slice(0, 300);
  const nowIso = new Date().toISOString();

  const row = db.prepare('SELECT uid FROM leave_requests WHERE id = ?').get(id) as { uid?: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Pengajuan cuti tidak ditemukan.' });
    return;
  }

  db.prepare(`
    UPDATE leave_requests SET status = ?, admin_note = ?, reviewed_by = ?, updated_at = ?
    WHERE id = ?
  `).run(status, adminNote, req.authUser!.uid, nowIso, id);

  broadcastRealtimeUpdate('leaves', row.uid);
  res.json({ ok: true });
});

app.post('/api/admin/payrolls', requireAuth, requireAdmin, (req, res) => {
  const uid = String(req.body?.uid || '');
  const periodKey = String(req.body?.periodKey || '');
  const id = `pay_${uid}_${periodKey}`;
  const nowIso = new Date().toISOString();
  const status = req.body?.status === 'Dibayar' ? 'Dibayar' : 'Diproses';
  const paidAt = status === 'Dibayar' ? nowIso : null;

  db.prepare(`
    INSERT INTO payroll_records (
      id, uid, employee_code, employee_name, position_title, period_key,
      period_start, period_end, valid_days, incomplete_days, daily_rate, total_amount,
      status, paid_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      valid_days = excluded.valid_days,
      incomplete_days = excluded.incomplete_days,
      daily_rate = excluded.daily_rate,
      total_amount = excluded.total_amount,
      status = excluded.status,
      paid_at = excluded.paid_at,
      updated_at = excluded.updated_at
  `).run(
    id,
    uid,
    String(req.body?.employeeCode || ''),
    String(req.body?.employeeName || ''),
    String(req.body?.positionTitle || ''),
    periodKey,
    String(req.body?.periodStart || ''),
    String(req.body?.periodEnd || ''),
    Number(req.body?.validDays || 0),
    Number(req.body?.incompleteDays || 0),
    Number(req.body?.dailyRate || 0),
    Number(req.body?.totalAmount || 0),
    status,
    paidAt,
    nowIso,
    nowIso
  );

  broadcastRealtimeUpdate('payrolls', uid);
  res.json({ ok: true, id });
});

// --- Vite / Production Static Mount ---
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NusaHR server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
