import type {
  AdminUser,
  AttendancePhoto,
  AttendanceRecord,
  Employee,
  LeaveRequest,
  PayrollRecord,
  Position,
  WorkSchedule,
} from '../types/hrm';

const DB_KEY = 'nusahr_local_db_v1';
const PHOTO_KEY = 'nusahr_local_photos_v1';
const CHANNEL_NAME = 'nusahr_realtime_v1';

interface StoredAdmin extends AdminUser {
  passwordHash: string;
}

interface StoredEmployee extends Employee {
  passwordHash: string;
}

interface LocalDbState {
  admins: StoredAdmin[];
  positions: Position[];
  employees: StoredEmployee[];
  schedule: WorkSchedule;
  attendance: AttendanceRecord[];
  leaves: LeaveRequest[];
  payrolls: PayrollRecord[];
}

interface LocalSession {
  uid: string;
  email: string;
  role: 'admin' | 'employee';
}

const sessionMap = new Map<string, LocalSession>();
let broadcastChannel: BroadcastChannel | null = null;
let fallbackMemoryDb: LocalDbState | null = null;
let fallbackMemoryPhotos: Record<string, AttendancePhoto> = {};

function getDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getTimeStr(d = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function createDemoSvgDataUrl(initials: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#0F172A"/><circle cx="120" cy="120" r="76" fill="#059669"/><text x="120" y="138" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="56" font-weight="bold">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 0;
  for (let i = 0; i < text.length; i++) {
    h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  }
  return Math.abs(h).toString(16);
}

async function hashPassword(password: string): Promise<string> {
  const saltBytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(saltBytes);
  }
  const salt = Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const digest = await sha256Hex(`${salt}:${password}`);
  return `${salt}:${digest}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, expected] = storedHash.split(':');
  if (!salt || !expected) return false;
  const actual = await sha256Hex(`${salt}:${password}`);
  return actual === expected;
}

async function createSeededDb(): Promise<{ db: LocalDbState; photos: Record<string, AttendancePhoto> }> {
  const nowIso = new Date().toISOString();
  const joinDateObj = new Date();
  joinDateObj.setDate(joinDateObj.getDate() - 45);
  const joinKey = getDateKey(joinDateObj);

  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  const yKey = getDateKey(yest);

  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 4);
  const leaveDate = getDateKey(nextWeek);

  const adminPass = await hashPassword('AdminDemo123!');
  const empPass = await hashPassword('Karyawan123!');

  const budiAttId = `emp_demo_budi_${yKey}`;
  const sitiAttId = `emp_demo_siti_${yKey}`;

  const photos: Record<string, AttendancePhoto> = {
    [`in_${budiAttId}`]: {
      id: `in_${budiAttId}`,
      uid: 'emp_demo_budi',
      attendanceId: budiAttId,
      type: 'clock_in',
      dateKey: yKey,
      imageDataUrl: createDemoSvgDataUrl('HD'),
      capturedAt: nowIso,
    },
    [`out_${budiAttId}`]: {
      id: `out_${budiAttId}`,
      uid: 'emp_demo_budi',
      attendanceId: budiAttId,
      type: 'clock_out',
      dateKey: yKey,
      imageDataUrl: createDemoSvgDataUrl('HD'),
      capturedAt: nowIso,
    },
    [`in_${sitiAttId}`]: {
      id: `in_${sitiAttId}`,
      uid: 'emp_demo_siti',
      attendanceId: sitiAttId,
      type: 'clock_in',
      dateKey: yKey,
      imageDataUrl: createDemoSvgDataUrl('SR'),
      capturedAt: nowIso,
    },
    [`out_${sitiAttId}`]: {
      id: `out_${sitiAttId}`,
      uid: 'emp_demo_siti',
      attendanceId: sitiAttId,
      type: 'clock_out',
      dateKey: yKey,
      imageDataUrl: createDemoSvgDataUrl('SR'),
      capturedAt: nowIso,
    },
  };

  const db: LocalDbState = {
    admins: [
      {
        uid: 'adm_demo_1',
        email: 'admin.hegardemo@nusahr.id',
        fullName: 'hegardemo',
        role: 'admin',
        passwordHash: adminPass,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        uid: 'adm_owner_1',
        email: 'arizo4212@gmail.com',
        fullName: 'Arizo Administrator',
        role: 'admin',
        passwordHash: adminPass,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    positions: [
      {
        id: 'pos_staff_ops',
        title: 'Staf Operasional',
        department: 'Operasional',
        dailyRate: 175000,
        description: 'Pelaksana operasional harian dan logistik.',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'pos_finance',
        title: 'Analis Keuangan',
        department: 'Keuangan',
        dailyRate: 250000,
        description: 'Pengelolaan pembukuan, rekonsiliasi, dan kas.',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'pos_tech',
        title: 'Software Engineer',
        department: 'Teknologi',
        dailyRate: 350000,
        description: 'Pengembangan sistem aplikasi dan infrastruktur.',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'pos_supervisor',
        title: 'Supervisor Lapangan',
        department: 'Operasional',
        dailyRate: 280000,
        description: 'Koordinasi shift harian dan pengawasan tim.',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    employees: [
      {
        uid: 'emp_demo_budi',
        employeeCode: 'EMP-001',
        fullName: 'hegardemo',
        email: 'hegardemo@nusahr.id',
        passwordHash: empPass,
        phone: '081234567890',
        address: 'Jl. Sudirman Kav. 24, Jakarta Selatan',
        positionId: 'pos_staff_ops',
        positionTitle: 'Staf Operasional',
        department: 'Operasional',
        dailyRate: 175000,
        joinDate: joinKey,
        isActive: true,
        essEnabled: true,
        annualLeaveQuota: 12,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        uid: 'emp_demo_siti',
        employeeCode: 'EMP-002',
        fullName: 'Siti Rahmawati',
        email: 'siti.demo@nusahr.id',
        passwordHash: empPass,
        phone: '081298765432',
        address: 'Jl. Gatot Subroto No. 18, Jakarta Pusat',
        positionId: 'pos_finance',
        positionTitle: 'Analis Keuangan',
        department: 'Keuangan',
        dailyRate: 250000,
        joinDate: joinKey,
        isActive: true,
        essEnabled: true,
        annualLeaveQuota: 12,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    schedule: {
      id: 'default',
      companyName: 'PT Nusantara Sejahtera',
      workDays: [1, 2, 3, 4, 5],
      clockInTime: '08:00',
      clockOutTime: '17:00',
      lateToleranceMinutes: 15,
      holidays: [],
      updatedAt: nowIso,
    },
    attendance: [
      {
        id: budiAttId,
        uid: 'emp_demo_budi',
        employeeCode: 'EMP-001',
        employeeName: 'hegardemo',
        positionTitle: 'Staf Operasional',
        dateKey: yKey,
        clockInAt: nowIso,
        clockInTimeStr: '07:54',
        clockOutAt: nowIso,
        clockOutTimeStr: '17:06',
        shiftStatus: 'Tepat Waktu',
        lateMinutes: 0,
        clockInPhotoId: `in_${budiAttId}`,
        clockOutPhotoId: `out_${budiAttId}`,
        dailyRateSnapshot: 175000,
        isEligibleForPay: true,
        notes: 'Presensi lengkap contoh demo',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: sitiAttId,
        uid: 'emp_demo_siti',
        employeeCode: 'EMP-002',
        employeeName: 'Siti Rahmawati',
        positionTitle: 'Analis Keuangan',
        dateKey: yKey,
        clockInAt: nowIso,
        clockInTimeStr: '08:02',
        clockOutAt: nowIso,
        clockOutTimeStr: '17:12',
        shiftStatus: 'Tepat Waktu',
        lateMinutes: 2,
        clockInPhotoId: `in_${sitiAttId}`,
        clockOutPhotoId: `out_${sitiAttId}`,
        dailyRateSnapshot: 250000,
        isEligibleForPay: true,
        notes: 'Presensi lengkap contoh demo',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    leaves: [
      {
        id: 'leave_demo_budi_1',
        uid: 'emp_demo_budi',
        employeeCode: 'EMP-001',
        employeeName: 'hegardemo',
        department: 'Operasional',
        leaveType: 'Cuti Tahunan',
        startDate: leaveDate,
        endDate: leaveDate,
        totalDays: 1,
        reason: 'Keperluan keluarga (data contoh demo)',
        status: 'Menunggu',
        adminNote: '',
        reviewedBy: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    payrolls: [],
  };

  return { db, photos };
}

async function loadDb(): Promise<LocalDbState> {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      return JSON.parse(raw) as LocalDbState;
    }
  } catch {
    if (fallbackMemoryDb) return fallbackMemoryDb;
  }

  const seeded = await createSeededDb();
  fallbackMemoryDb = seeded.db;
  fallbackMemoryPhotos = seeded.photos;
  saveDb(seeded.db);
  savePhotos(seeded.photos);
  return seeded.db;
}

function saveDb(db: LocalDbState) {
  fallbackMemoryDb = db;
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // Fallback to memory if storage is unavailable
  }
}

function loadPhotos(): Record<string, AttendancePhoto> {
  try {
    const raw = localStorage.getItem(PHOTO_KEY);
    if (raw) {
      return JSON.parse(raw) as Record<string, AttendancePhoto>;
    }
  } catch {
    // Ignore storage read errors
  }
  return fallbackMemoryPhotos;
}

function savePhotos(photos: Record<string, AttendancePhoto>) {
  fallbackMemoryPhotos = photos;
  try {
    localStorage.setItem(PHOTO_KEY, JSON.stringify(photos));
  } catch {
    // Ignore quota errors on very large image batches
  }
}

function stripAdmin(a: StoredAdmin): AdminUser {
  const { passwordHash: _ph, ...rest } = a;
  return rest;
}

function stripEmployee(e: StoredEmployee): Employee {
  const { passwordHash: _ph, ...rest } = e;
  return rest;
}

let onUpdateCb: ((scope: string) => void) | null = null;

export function attachLocalRealtimeListener(cb: (scope: string) => void): void {
  onUpdateCb = cb;
  if (!broadcastChannel && typeof BroadcastChannel !== 'undefined') {
    broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
    broadcastChannel.onmessage = (ev) => {
      const scope = typeof ev.data?.scope === 'string' ? ev.data.scope : 'all';
      onUpdateCb?.(scope);
    };
  }
}

function broadcastLocal(scope: string) {
  onUpdateCb?.(scope);
  if (!broadcastChannel && typeof BroadcastChannel !== 'undefined') {
    broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
  }
  broadcastChannel?.postMessage({ scope, ts: Date.now() });
}

function requireSession(token: string | null): LocalSession {
  if (!token) throw new Error('Sesi tidak valid. Silakan masuk kembali.');
  const sess = sessionMap.get(token);
  if (sess) return sess;
  // Recover session from token prefix if page stayed open
  const parts = token.split('.');
  if (parts.length === 2) {
    try {
      const parsed = JSON.parse(atob(parts[1])) as LocalSession;
      if (parsed.uid && parsed.role) {
        sessionMap.set(token, parsed);
        return parsed;
      }
    } catch {
      // ignore
    }
  }
  throw new Error('Sesi telah berakhir. Silakan masuk kembali.');
}

export async function handleLocalFallbackRequest<T>(
  path: string,
  options: RequestInit,
  token: string | null
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? (JSON.parse(String(options.body)) as Record<string, unknown>) : {};
  const db = await loadDb();

  if (path === '/api/health') {
    return { ok: true, mode: 'local-sync', timestamp: new Date().toISOString() } as T;
  }

  if (path === '/api/auth/quick-access' && method === 'POST') {
    const fullName = String(body.fullName || '').trim().slice(0, 80);
    const portalMode = body.portalMode === 'admin' ? 'admin' : 'employee';
    if (fullName.length < 2) {
      throw new Error('Masukkan nama minimal 2 karakter.');
    }

    const slug =
      fullName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '.')
        .replace(/^\.+|\.+$/g, '') || `user${Date.now()}`;
    const nowIso = new Date().toISOString();

    if (portalMode === 'admin') {
      let admin = db.admins.find(
        (a) =>
          a.fullName.toLowerCase() === fullName.toLowerCase() ||
          a.email.toLowerCase() === fullName.toLowerCase()
      );
      if (!admin) {
        const uid = `adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        let email = `${slug}.admin@nusahr.id`;
        if (db.admins.some((a) => a.email.toLowerCase() === email)) {
          email = `${slug}.${Date.now().toString().slice(-4)}@nusahr.id`;
        }
        admin = {
          uid,
          email,
          fullName,
          role: 'admin',
          passwordHash: await hashPassword('AdminDemo123!'),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        db.admins.push(admin);
        saveDb(db);
        broadcastLocal('admins');
      }
      const nextToken = `local.${btoa(JSON.stringify({ uid: admin.uid, email: admin.email, role: 'admin' }))}`;
      sessionMap.set(nextToken, { uid: admin.uid, email: admin.email, role: 'admin' });
      return { token: nextToken, role: 'admin', adminProfile: stripAdmin(admin) } as T;
    }

    let emp = db.employees.find(
      (e) =>
        e.fullName.toLowerCase() === fullName.toLowerCase() ||
        e.email.toLowerCase() === fullName.toLowerCase() ||
        e.employeeCode.toLowerCase() === fullName.toLowerCase()
    );
    if (!emp) {
      const pos = db.positions[0] || {
        id: 'pos_staff_ops',
        title: 'Staf Operasional',
        department: 'Operasional',
        dailyRate: 175000,
      };
      const uid = `emp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      let email = `${slug}@nusahr.id`;
      if (db.employees.some((e) => e.email.toLowerCase() === email)) {
        email = `${slug}.${Date.now().toString().slice(-4)}@nusahr.id`;
      }
      emp = {
        uid,
        employeeCode: `EMP-${String(db.employees.length + 1).padStart(3, '0')}`,
        fullName,
        email,
        passwordHash: await hashPassword('Karyawan123!'),
        phone: '',
        address: '',
        positionId: pos.id,
        positionTitle: pos.title,
        department: pos.department,
        dailyRate: pos.dailyRate,
        joinDate: getDateKey(),
        isActive: true,
        essEnabled: true,
        annualLeaveQuota: 12,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.employees.push(emp);
      saveDb(db);
      broadcastLocal('employees');
    }
    if (!emp.isActive || !emp.essEnabled) {
      throw new Error('Akun ESS Anda sedang dinonaktifkan oleh HR/Manajemen.');
    }
    const nextToken = `local.${btoa(JSON.stringify({ uid: emp.uid, email: emp.email, role: 'employee' }))}`;
    sessionMap.set(nextToken, { uid: emp.uid, email: emp.email, role: 'employee' });
    return { token: nextToken, role: 'employee', employeeProfile: stripEmployee(emp) } as T;
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const rawIdentifier = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const portalMode = body.portalMode === 'admin' ? 'admin' : 'employee';

    if (!rawIdentifier || !password) {
      throw new Error('Email/akun dan password wajib diisi.');
    }

    if (portalMode === 'admin') {
      const lookup =
        rawIdentifier === 'admin.demo@nusahr.id' || rawIdentifier === 'hegardemo'
          ? 'admin.hegardemo@nusahr.id'
          : rawIdentifier;
      const admin = db.admins.find(
        (a) => a.email.toLowerCase() === lookup || a.fullName.toLowerCase() === rawIdentifier
      );
      if (!admin) {
        const isEmp = db.employees.some(
          (e) => e.email.toLowerCase() === rawIdentifier || e.fullName.toLowerCase() === rawIdentifier
        );
        throw new Error(
          isEmp
            ? 'Akun ini terdaftar sebagai Karyawan. Silakan beralih ke tab Mobile PWA (HP).'
            : 'Email atau password Admin tidak sesuai.'
        );
      }
      if (!(await verifyPassword(password, admin.passwordHash))) {
        throw new Error('Email atau password Admin tidak sesuai.');
      }
      const nextToken = `local.${btoa(JSON.stringify({ uid: admin.uid, email: admin.email, role: 'admin' }))}`;
      sessionMap.set(nextToken, { uid: admin.uid, email: admin.email, role: 'admin' });
      return { token: nextToken, role: 'admin', adminProfile: stripAdmin(admin) } as T;
    }

    const empLookup =
      rawIdentifier === 'budi.demo@nusahr.id' || rawIdentifier === 'hegardemo'
        ? 'hegardemo@nusahr.id'
        : rawIdentifier;
    const emp = db.employees.find(
      (e) =>
        e.email.toLowerCase() === empLookup ||
        e.fullName.toLowerCase() === rawIdentifier ||
        e.employeeCode.toLowerCase() === rawIdentifier
    );
    if (!emp) {
      const isAdm = db.admins.some(
        (a) => a.email.toLowerCase() === rawIdentifier || a.fullName.toLowerCase() === rawIdentifier
      );
      throw new Error(
        isAdm
          ? 'Akun ini adalah Administrator. Silakan beralih ke tab Backoffice (Laptop).'
          : 'Email atau password Karyawan tidak sesuai.'
      );
    }
    if (!(await verifyPassword(password, emp.passwordHash))) {
      throw new Error('Email atau password Karyawan tidak sesuai.');
    }
    if (!emp.isActive || !emp.essEnabled) {
      throw new Error('Akun ESS Anda sedang dinonaktifkan oleh HR/Manajemen.');
    }
    const nextToken = `local.${btoa(JSON.stringify({ uid: emp.uid, email: emp.email, role: 'employee' }))}`;
    sessionMap.set(nextToken, { uid: emp.uid, email: emp.email, role: 'employee' });
    return { token: nextToken, role: 'employee', employeeProfile: stripEmployee(emp) } as T;
  }

  const sess = requireSession(token);

  if (path === '/api/hrm/bootstrap' && method === 'GET') {
    if (sess.role === 'admin') {
      return {
        schedule: db.schedule,
        positions: [...db.positions].sort((a, b) => a.title.localeCompare(b.title)),
        employees: [...db.employees].sort((a, b) => a.fullName.localeCompare(b.fullName)).map(stripEmployee),
        attendance: [...db.attendance].sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
        leaves: [...db.leaves].sort((a, b) => b.startDate.localeCompare(a.startDate)),
        payrolls: [...db.payrolls].sort((a, b) => b.periodStart.localeCompare(a.periodStart)),
        admins: [...db.admins].sort((a, b) => a.fullName.localeCompare(b.fullName)).map(stripAdmin),
      } as T;
    }

    const emp = db.employees.find((e) => e.uid === sess.uid);
    if (!emp) throw new Error('Profil karyawan tidak ditemukan.');
    return {
      schedule: db.schedule,
      employee: stripEmployee(emp),
      attendance: db.attendance.filter((a) => a.uid === sess.uid).sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
      leaves: db.leaves.filter((l) => l.uid === sess.uid).sort((a, b) => b.startDate.localeCompare(a.startDate)),
      payrolls: db.payrolls.filter((p) => p.uid === sess.uid).sort((a, b) => b.periodStart.localeCompare(a.periodStart)),
    } as T;
  }

  if (path.startsWith('/api/attendance-photos/') && method === 'GET') {
    const photoId = decodeURIComponent(path.replace('/api/attendance-photos/', ''));
    const photos = loadPhotos();
    const photo = photos[photoId];
    if (!photo) throw new Error('Foto presensi tidak ditemukan.');
    return photo as T;
  }

  if (path === '/api/employee/clock-in' && method === 'POST') {
    const emp = db.employees.find((e) => e.uid === sess.uid);
    if (!emp) throw new Error('Profil karyawan tidak ditemukan.');
    const now = new Date();
    const nowIso = now.toISOString();
    const dateKey = getDateKey(now);
    const clockInTimeStr = getTimeStr(now);
    const id = `${sess.uid}_${dateKey}`;
    if (db.attendance.some((a) => a.id === id)) {
      throw new Error('Anda sudah melakukan Clock-In hari ini.');
    }
    const [inH, inM] = clockInTimeStr.split(':').map(Number);
    const [sH, sM] = db.schedule.clockInTime.split(':').map(Number);
    const diff = inH * 60 + inM - (sH * 60 + sM);
    const shiftStatus = diff <= db.schedule.lateToleranceMinutes ? 'Tepat Waktu' : 'Terlambat';
    const photoId = `in_${id}_${Date.now()}`;
    const photos = loadPhotos();
    photos[photoId] = {
      id: photoId,
      uid: sess.uid,
      attendanceId: id,
      type: 'clock_in',
      dateKey,
      imageDataUrl: String(body.imageDataUrl || ''),
      capturedAt: nowIso,
    };
    savePhotos(photos);

    db.attendance.unshift({
      id,
      uid: sess.uid,
      employeeCode: emp.employeeCode,
      employeeName: emp.fullName,
      positionTitle: emp.positionTitle,
      dateKey,
      clockInAt: nowIso,
      clockInTimeStr,
      clockOutAt: null,
      clockOutTimeStr: '',
      shiftStatus,
      lateMinutes: diff > 0 ? diff : 0,
      clockInPhotoId: photoId,
      clockOutPhotoId: '',
      dailyRateSnapshot: emp.dailyRate,
      isEligibleForPay: false,
      notes: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    saveDb(db);
    broadcastLocal('attendance');
    return { ok: true, id, clockInTimeStr, shiftStatus } as T;
  }

  if (path === '/api/employee/clock-out' && method === 'POST') {
    const attendanceId = String(body.attendanceId || '');
    const rec = db.attendance.find((a) => a.id === attendanceId && a.uid === sess.uid);
    if (!rec) throw new Error('Catatan Clock-In hari ini tidak ditemukan.');
    const now = new Date();
    const nowIso = now.toISOString();
    const clockOutTimeStr = getTimeStr(now);
    const photoId = `out_${rec.id}_${Date.now()}`;
    const photos = loadPhotos();
    photos[photoId] = {
      id: photoId,
      uid: sess.uid,
      attendanceId: rec.id,
      type: 'clock_out',
      dateKey: rec.dateKey,
      imageDataUrl: String(body.imageDataUrl || ''),
      capturedAt: nowIso,
    };
    savePhotos(photos);

    rec.clockOutAt = nowIso;
    rec.clockOutTimeStr = clockOutTimeStr;
    rec.clockOutPhotoId = photoId;
    rec.isEligibleForPay = true;
    rec.updatedAt = nowIso;
    saveDb(db);
    broadcastLocal('attendance');
    return { ok: true, clockOutTimeStr } as T;
  }

  if (path === '/api/employee/leaves' && method === 'POST') {
    const emp = db.employees.find((e) => e.uid === sess.uid);
    if (!emp) throw new Error('Profil karyawan tidak ditemukan.');
    const id = `leave_${sess.uid}_${Date.now()}`;
    const nowIso = new Date().toISOString();
    db.leaves.unshift({
      id,
      uid: sess.uid,
      employeeCode: emp.employeeCode,
      employeeName: emp.fullName,
      department: emp.department,
      leaveType: body.leaveType as LeaveRequest['leaveType'],
      startDate: String(body.startDate || ''),
      endDate: String(body.endDate || ''),
      totalDays: Number(body.totalDays || 1),
      reason: String(body.reason || ''),
      status: 'Menunggu',
      adminNote: '',
      reviewedBy: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    saveDb(db);
    broadcastLocal('leaves');
    return { ok: true, id } as T;
  }

  if (path === '/api/employee/profile' && method === 'PUT') {
    const emp = db.employees.find((e) => e.uid === sess.uid);
    if (emp) {
      emp.phone = String(body.phone || '');
      emp.address = String(body.address || '');
      emp.updatedAt = new Date().toISOString();
      saveDb(db);
      broadcastLocal('employees');
    }
    return { ok: true } as T;
  }

  if (sess.role !== 'admin') {
    throw new Error('Akses ditolak. Khusus Administrator Backoffice.');
  }

  if (path === '/api/admin/seed-demo' && method === 'POST') {
    const seeded = await createSeededDb();
    saveDb(seeded.db);
    savePhotos(seeded.photos);
    broadcastLocal('all');
    return { ok: true } as T;
  }

  if (path === '/api/admin/admins' && method === 'POST') {
    const uid = `adm_${Date.now()}`;
    const nowIso = new Date().toISOString();
    db.admins.push({
      uid,
      email: String(body.email || '').trim().toLowerCase(),
      fullName: String(body.fullName || '').trim(),
      role: 'admin',
      passwordHash: await hashPassword(String(body.password || '')),
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    saveDb(db);
    broadcastLocal('admins');
    return { ok: true, uid } as T;
  }

  if (path === '/api/admin/positions' && method === 'POST') {
    const id = typeof body.id === 'string' && body.id ? body.id : `pos_${Date.now()}`;
    const nowIso = new Date().toISOString();
    const existing = db.positions.find((p) => p.id === id);
    if (existing) {
      existing.title = String(body.title || '');
      existing.department = String(body.department || '');
      existing.dailyRate = Number(body.dailyRate || 0);
      existing.description = String(body.description || '');
      existing.updatedAt = nowIso;
    } else {
      db.positions.push({
        id,
        title: String(body.title || ''),
        department: String(body.department || ''),
        dailyRate: Number(body.dailyRate || 0),
        description: String(body.description || ''),
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
    saveDb(db);
    broadcastLocal('positions');
    return { ok: true, id } as T;
  }

  if (path.startsWith('/api/admin/positions/') && method === 'DELETE') {
    const id = decodeURIComponent(path.replace('/api/admin/positions/', ''));
    db.positions = db.positions.filter((p) => p.id !== id);
    saveDb(db);
    broadcastLocal('positions');
    return { ok: true } as T;
  }

  if (path === '/api/admin/employees' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    if (db.employees.some((e) => e.email.toLowerCase() === email)) {
      throw new Error('Email karyawan sudah digunakan.');
    }
    const pos = db.positions.find((p) => p.id === body.positionId);
    if (!pos) throw new Error('Jabatan tidak ditemukan.');
    const uid = `emp_${Date.now()}`;
    const nowIso = new Date().toISOString();
    db.employees.push({
      uid,
      employeeCode: String(body.employeeCode || ''),
      fullName: String(body.fullName || ''),
      email,
      passwordHash: await hashPassword(String(body.password || '')),
      phone: String(body.phone || ''),
      address: String(body.address || ''),
      positionId: pos.id,
      positionTitle: pos.title,
      department: pos.department,
      dailyRate: Number(body.dailyRate || pos.dailyRate),
      joinDate: String(body.joinDate || getDateKey()),
      isActive: true,
      essEnabled: body.essEnabled !== false,
      annualLeaveQuota: Number(body.annualLeaveQuota ?? 12),
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    saveDb(db);
    broadcastLocal('employees');
    return { ok: true, uid } as T;
  }

  if (path.startsWith('/api/admin/employees/') && path.endsWith('/password') && method === 'POST') {
    const uid = decodeURIComponent(path.replace('/api/admin/employees/', '').replace('/password', ''));
    const emp = db.employees.find((e) => e.uid === uid);
    if (!emp) throw new Error('Karyawan tidak ditemukan.');
    emp.passwordHash = await hashPassword(String(body.newPassword || ''));
    emp.updatedAt = new Date().toISOString();
    saveDb(db);
    broadcastLocal('employees');
    return { ok: true } as T;
  }

  if (path.startsWith('/api/admin/employees/') && method === 'PUT') {
    const uid = decodeURIComponent(path.replace('/api/admin/employees/', ''));
    const emp = db.employees.find((e) => e.uid === uid);
    if (!emp) throw new Error('Karyawan tidak ditemukan.');
    const pos = db.positions.find((p) => p.id === body.positionId);
    if (!pos) throw new Error('Jabatan tidak ditemukan.');
    emp.employeeCode = String(body.employeeCode || emp.employeeCode);
    emp.fullName = String(body.fullName || emp.fullName);
    if (typeof body.email === 'string' && body.email.trim()) {
      emp.email = body.email.trim().toLowerCase();
    }
    emp.phone = String(body.phone || '');
    emp.address = String(body.address || '');
    emp.positionId = pos.id;
    emp.positionTitle = pos.title;
    emp.department = pos.department;
    emp.dailyRate = Number(body.dailyRate || 0);
    emp.joinDate = String(body.joinDate || emp.joinDate);
    emp.isActive = body.isActive !== false;
    emp.essEnabled = body.essEnabled !== false;
    emp.annualLeaveQuota = Number(body.annualLeaveQuota ?? 12);
    emp.updatedAt = new Date().toISOString();
    saveDb(db);
    broadcastLocal('employees');
    return { ok: true } as T;
  }

  if (path.startsWith('/api/admin/employees/') && method === 'DELETE') {
    const uid = decodeURIComponent(path.replace('/api/admin/employees/', ''));
    db.employees = db.employees.filter((e) => e.uid !== uid);
    saveDb(db);
    broadcastLocal('employees');
    return { ok: true } as T;
  }

  if (path === '/api/admin/schedule' && method === 'PUT') {
    db.schedule = {
      id: 'default',
      companyName: String(body.companyName || 'PT Nusantara Sejahtera'),
      workDays: Array.isArray(body.workDays) ? (body.workDays as number[]) : [1, 2, 3, 4, 5],
      clockInTime: String(body.clockInTime || '08:00'),
      clockOutTime: String(body.clockOutTime || '17:00'),
      lateToleranceMinutes: Number(body.lateToleranceMinutes ?? 15),
      holidays: Array.isArray(body.holidays) ? (body.holidays as string[]) : [],
      updatedAt: new Date().toISOString(),
    };
    saveDb(db);
    broadcastLocal('schedule');
    return { ok: true } as T;
  }

  if (path.startsWith('/api/admin/attendance/') && method === 'PUT') {
    const id = decodeURIComponent(path.replace('/api/admin/attendance/', ''));
    const rec = db.attendance.find((a) => a.id === id);
    if (!rec) throw new Error('Catatan presensi tidak ditemukan.');
    rec.clockOutTimeStr = String(body.clockOutTimeStr || '');
    rec.clockOutAt = rec.clockOutTimeStr ? new Date().toISOString() : null;
    rec.isEligibleForPay = Boolean(body.isEligibleForPay);
    rec.notes = String(body.notes || '');
    rec.updatedAt = new Date().toISOString();
    saveDb(db);
    broadcastLocal('attendance');
    return { ok: true } as T;
  }

  if (path.startsWith('/api/admin/leaves/') && path.endsWith('/review') && method === 'PUT') {
    const id = decodeURIComponent(path.replace('/api/admin/leaves/', '').replace('/review', ''));
    const lv = db.leaves.find((l) => l.id === id);
    if (!lv) throw new Error('Pengajuan cuti tidak ditemukan.');
    lv.status = body.status === 'Disetujui' ? 'Disetujui' : 'Ditolak';
    lv.adminNote = String(body.adminNote || '');
    lv.reviewedBy = sess.uid;
    lv.updatedAt = new Date().toISOString();
    saveDb(db);
    broadcastLocal('leaves');
    return { ok: true } as T;
  }

  if (path === '/api/admin/payrolls' && method === 'POST') {
    const uid = String(body.uid || '');
    const periodKey = String(body.periodKey || '');
    const id = `pay_${uid}_${periodKey}`;
    const nowIso = new Date().toISOString();
    const status = body.status === 'Dibayar' ? 'Dibayar' : 'Diproses';
    const existing = db.payrolls.find((p) => p.id === id);
    const nextRec: PayrollRecord = {
      id,
      uid,
      employeeCode: String(body.employeeCode || ''),
      employeeName: String(body.employeeName || ''),
      positionTitle: String(body.positionTitle || ''),
      periodKey,
      periodStart: String(body.periodStart || ''),
      periodEnd: String(body.periodEnd || ''),
      validDays: Number(body.validDays || 0),
      incompleteDays: Number(body.incompleteDays || 0),
      dailyRate: Number(body.dailyRate || 0),
      totalAmount: Number(body.totalAmount || 0),
      status,
      paidAt: status === 'Dibayar' ? nowIso : null,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    if (existing) {
      Object.assign(existing, nextRec);
    } else {
      db.payrolls.unshift(nextRec);
    }
    saveDb(db);
    broadcastLocal('payrolls');
    return { ok: true, id } as T;
  }

  throw new Error(`Endpoint tidak ditemukan (${path})`);
}
