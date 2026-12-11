import {
  apiFetch,
  getAuthToken,
  setSyncingState,
  subscribeRealtimeMessages,
} from '../lib/apiClient';
import type {
  AdminUser,
  AttendancePhoto,
  AttendanceRecord,
  Employee,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  PayrollRecord,
  Position,
  WorkSchedule,
} from '../types/hrm';
import { calculateInclusiveDays } from '../utils/formatters';

export const DEFAULT_WORK_SCHEDULE: WorkSchedule = {
  id: 'default',
  companyName: 'PT Nusantara Sejahtera',
  workDays: [1, 2, 3, 4, 5],
  clockInTime: '08:00',
  clockOutTime: '17:00',
  lateToleranceMinutes: 15,
  holidays: [],
};

interface BootstrapSnapshot {
  schedule: WorkSchedule;
  positions: Position[];
  employees: Employee[];
  employee: Employee | null;
  attendance: AttendanceRecord[];
  leaves: LeaveRequest[];
  payrolls: PayrollRecord[];
  admins: AdminUser[];
}

let snapshot: BootstrapSnapshot = {
  schedule: DEFAULT_WORK_SCHEDULE,
  positions: [],
  employees: [],
  employee: null,
  attendance: [],
  leaves: [],
  payrolls: [],
  admins: [],
};

let hasLoadedOnce = false;
let inflightBootstrap: Promise<void> | null = null;
let sseListenerAttached = false;

const adminListeners = new Set<(admins: AdminUser[]) => void>();
const positionListeners = new Set<(positions: Position[]) => void>();
const employeesListeners = new Set<(employees: Employee[]) => void>();
const employeeByUidListeners = new Map<string, Set<(emp: Employee | null) => void>>();
const scheduleListeners = new Set<(schedule: WorkSchedule) => void>();
const allAttendanceListeners = new Set<(records: AttendanceRecord[]) => void>();
const empAttendanceListeners = new Map<string, Set<(records: AttendanceRecord[]) => void>>();
const allLeavesListeners = new Set<(leaves: LeaveRequest[]) => void>();
const empLeavesListeners = new Map<string, Set<(leaves: LeaveRequest[]) => void>>();
const allPayrollsListeners = new Set<(records: PayrollRecord[]) => void>();
const empPayrollsListeners = new Map<string, Set<(records: PayrollRecord[]) => void>>();

function notifyAllListeners() {
  for (const cb of adminListeners) cb(snapshot.admins);
  for (const cb of positionListeners) cb(snapshot.positions);
  for (const cb of employeesListeners) cb(snapshot.employees);
  for (const cb of scheduleListeners) cb(snapshot.schedule);
  for (const cb of allAttendanceListeners) cb(snapshot.attendance);
  for (const cb of allLeavesListeners) cb(snapshot.leaves);
  for (const cb of allPayrollsListeners) cb(snapshot.payrolls);

  for (const [uid, set] of employeeByUidListeners.entries()) {
    const matched =
      snapshot.employee?.uid === uid
        ? snapshot.employee
        : snapshot.employees.find((e) => e.uid === uid) || null;
    for (const cb of set) cb(matched);
  }
  for (const [uid, set] of empAttendanceListeners.entries()) {
    const filtered = snapshot.attendance.filter((a) => a.uid === uid);
    for (const cb of set) cb(filtered);
  }
  for (const [uid, set] of empLeavesListeners.entries()) {
    const filtered = snapshot.leaves.filter((l) => l.uid === uid);
    for (const cb of set) cb(filtered);
  }
  for (const [uid, set] of empPayrollsListeners.entries()) {
    const filtered = snapshot.payrolls.filter((p) => p.uid === uid);
    for (const cb of set) cb(filtered);
  }
}

function ensureSseAttached() {
  if (sseListenerAttached) return;
  sseListenerAttached = true;
  subscribeRealtimeMessages(() => {
    void refreshBootstrap();
  });
}

export function resetHrmStore(): void {
  hasLoadedOnce = false;
  inflightBootstrap = null;
  snapshot = {
    schedule: DEFAULT_WORK_SCHEDULE,
    positions: [],
    employees: [],
    employee: null,
    attendance: [],
    leaves: [],
    payrolls: [],
    admins: [],
  };
}

export async function refreshBootstrap(): Promise<void> {
  if (!getAuthToken()) return;
  if (inflightBootstrap) return inflightBootstrap;

  setSyncingState(true);
  inflightBootstrap = apiFetch<Partial<BootstrapSnapshot>>('/api/hrm/bootstrap')
    .then((data) => {
      snapshot = {
        schedule: data.schedule || DEFAULT_WORK_SCHEDULE,
        positions: data.positions || [],
        employees: data.employees || [],
        employee: data.employee || null,
        attendance: data.attendance || [],
        leaves: data.leaves || [],
        payrolls: data.payrolls || [],
        admins: data.admins || [],
      };
      hasLoadedOnce = true;
      notifyAllListeners();
    })
    .catch((err) => {
      console.error('Bootstrap sync failed:', err);
    })
    .finally(() => {
      inflightBootstrap = null;
      setSyncingState(false);
    });

  return inflightBootstrap;
}

function registerAndSync<T>(
  set: Set<(data: T) => void>,
  cb: (data: T) => void,
  currentValue: () => T
): () => void {
  ensureSseAttached();
  set.add(cb);
  if (hasLoadedOnce) {
    cb(currentValue());
  } else {
    void refreshBootstrap();
  }
  return () => {
    set.delete(cb);
  };
}

// --- Admins ---
export function subscribeAdmins(onData: (admins: AdminUser[]) => void) {
  return registerAndSync(adminListeners, onData, () => snapshot.admins);
}

export async function createAdditionalAdminAccount(input: {
  fullName: string;
  email: string;
  password: string;
}): Promise<string> {
  const res = await apiFetch<{ ok: boolean; uid: string }>('/api/admin/admins', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  await refreshBootstrap();
  return res.uid;
}

// --- Positions ---
export function subscribePositions(onData: (positions: Position[]) => void) {
  return registerAndSync(positionListeners, onData, () => snapshot.positions);
}

export async function savePosition(input: {
  id?: string;
  title: string;
  department: string;
  dailyRate: number;
  description: string;
}): Promise<string> {
  const res = await apiFetch<{ ok: boolean; id: string }>('/api/admin/positions', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  await refreshBootstrap();
  return res.id;
}

export async function deletePosition(positionId: string): Promise<void> {
  await apiFetch(`/api/admin/positions/${encodeURIComponent(positionId)}`, {
    method: 'DELETE',
  });
  await refreshBootstrap();
}

export async function seedDefaultPositions(): Promise<void> {
  await apiFetch('/api/admin/seed-demo', { method: 'POST' });
  await refreshBootstrap();
}

// --- Employees & ESS Credentials ---
export function subscribeEmployees(onData: (employees: Employee[]) => void) {
  return registerAndSync(employeesListeners, onData, () => snapshot.employees);
}

export function subscribeEmployeeByUid(
  uid: string,
  onData: (employee: Employee | null) => void
) {
  ensureSseAttached();
  let set = employeeByUidListeners.get(uid);
  if (!set) {
    set = new Set();
    employeeByUidListeners.set(uid, set);
  }
  set.add(onData);
  if (hasLoadedOnce) {
    const matched =
      snapshot.employee?.uid === uid
        ? snapshot.employee
        : snapshot.employees.find((e) => e.uid === uid) || null;
    onData(matched);
  } else {
    void refreshBootstrap();
  }
  return () => {
    set?.delete(onData);
  };
}

export async function createEmployeeWithESS(input: {
  employeeCode: string;
  fullName: string;
  email: string;
  password: string;
  phone: string;
  address: string;
  position: Position;
  dailyRate: number;
  joinDate: string;
  annualLeaveQuota: number;
  essEnabled: boolean;
}): Promise<string> {
  const res = await apiFetch<{ ok: boolean; uid: string }>('/api/admin/employees', {
    method: 'POST',
    body: JSON.stringify({
      employeeCode: input.employeeCode,
      fullName: input.fullName,
      email: input.email,
      password: input.password,
      phone: input.phone,
      address: input.address,
      positionId: input.position.id,
      dailyRate: input.dailyRate,
      joinDate: input.joinDate,
      annualLeaveQuota: input.annualLeaveQuota,
      essEnabled: input.essEnabled,
    }),
  });
  await refreshBootstrap();
  return res.uid;
}

export async function updateEmployeeAdmin(
  uid: string,
  input: {
    employeeCode: string;
    fullName: string;
    email?: string;
    phone: string;
    address: string;
    position: Position;
    dailyRate: number;
    joinDate: string;
    isActive: boolean;
    essEnabled: boolean;
    annualLeaveQuota: number;
  }
): Promise<void> {
  await apiFetch(`/api/admin/employees/${encodeURIComponent(uid)}`, {
    method: 'PUT',
    body: JSON.stringify({
      employeeCode: input.employeeCode,
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      address: input.address,
      positionId: input.position.id,
      dailyRate: input.dailyRate,
      joinDate: input.joinDate,
      isActive: input.isActive,
      essEnabled: input.essEnabled,
      annualLeaveQuota: input.annualLeaveQuota,
    }),
  });
  await refreshBootstrap();
}

export async function updateEmployeePasswordAdmin(
  uid: string,
  newPassword: string
): Promise<void> {
  await apiFetch(`/api/admin/employees/${encodeURIComponent(uid)}/password`, {
    method: 'POST',
    body: JSON.stringify({ newPassword }),
  });
  await refreshBootstrap();
}

export async function updateEmployeeSelfContact(
  _uid: string,
  phone: string,
  address: string
): Promise<void> {
  await apiFetch('/api/employee/profile', {
    method: 'PUT',
    body: JSON.stringify({ phone, address }),
  });
  await refreshBootstrap();
}

export async function deleteEmployee(uid: string): Promise<void> {
  await apiFetch(`/api/admin/employees/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
  });
  await refreshBootstrap();
}

// --- Work Schedule ---
export function subscribeWorkSchedule(onData: (schedule: WorkSchedule) => void) {
  return registerAndSync(scheduleListeners, onData, () => snapshot.schedule);
}

export async function saveWorkSchedule(
  schedule: Omit<WorkSchedule, 'id' | 'updatedAt'>
): Promise<void> {
  await apiFetch('/api/admin/schedule', {
    method: 'PUT',
    body: JSON.stringify(schedule),
  });
  await refreshBootstrap();
}

// --- Attendance & Selfie Photos ---
export async function performClockIn(
  _employee: Employee,
  _schedule: WorkSchedule,
  imageDataUrl: string
): Promise<void> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  await apiFetch('/api/employee/clock-in', {
    method: 'POST',
    body: JSON.stringify({ imageDataUrl, timeZone }),
  });
  await refreshBootstrap();
}

export async function performClockOut(
  attendance: AttendanceRecord,
  imageDataUrl: string
): Promise<void> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  await apiFetch('/api/employee/clock-out', {
    method: 'POST',
    body: JSON.stringify({ attendanceId: attendance.id, imageDataUrl, timeZone }),
  });
  await refreshBootstrap();
}

export async function adminUpdateAttendance(
  attendanceId: string,
  updates: {
    clockOutTimeStr: string;
    isEligibleForPay: boolean;
    notes: string;
  }
): Promise<void> {
  await apiFetch(`/api/admin/attendance/${encodeURIComponent(attendanceId)}`, {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
  await refreshBootstrap();
}

export async function getAttendancePhoto(photoId: string): Promise<AttendancePhoto | null> {
  if (!photoId) return null;
  try {
    return await apiFetch<AttendancePhoto>(`/api/attendance-photos/${encodeURIComponent(photoId)}`);
  } catch {
    return null;
  }
}

export function subscribeEmployeeAttendance(
  uid: string,
  onData: (records: AttendanceRecord[]) => void
) {
  ensureSseAttached();
  let set = empAttendanceListeners.get(uid);
  if (!set) {
    set = new Set();
    empAttendanceListeners.set(uid, set);
  }
  set.add(onData);
  if (hasLoadedOnce) {
    onData(snapshot.attendance.filter((a) => a.uid === uid));
  } else {
    void refreshBootstrap();
  }
  return () => {
    set?.delete(onData);
  };
}

export function subscribeAllAttendance(onData: (records: AttendanceRecord[]) => void) {
  return registerAndSync(allAttendanceListeners, onData, () => snapshot.attendance);
}

// --- Leave Requests ---
export async function submitLeaveRequest(
  _employee: Employee,
  input: {
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
  }
): Promise<string> {
  const totalDays = calculateInclusiveDays(input.startDate, input.endDate);
  const res = await apiFetch<{ ok: boolean; id: string }>('/api/employee/leaves', {
    method: 'POST',
    body: JSON.stringify({
      ...input,
      totalDays,
    }),
  });
  await refreshBootstrap();
  return res.id;
}

export async function reviewLeaveRequest(
  leaveId: string,
  status: Exclude<LeaveStatus, 'Menunggu'>,
  adminNote: string,
  _adminUid: string
): Promise<void> {
  await apiFetch(`/api/admin/leaves/${encodeURIComponent(leaveId)}/review`, {
    method: 'PUT',
    body: JSON.stringify({ status, adminNote }),
  });
  await refreshBootstrap();
}

export function subscribeEmployeeLeaves(
  uid: string,
  onData: (leaves: LeaveRequest[]) => void
) {
  ensureSseAttached();
  let set = empLeavesListeners.get(uid);
  if (!set) {
    set = new Set();
    empLeavesListeners.set(uid, set);
  }
  set.add(onData);
  if (hasLoadedOnce) {
    onData(snapshot.leaves.filter((l) => l.uid === uid));
  } else {
    void refreshBootstrap();
  }
  return () => {
    set?.delete(onData);
  };
}

export function subscribeAllLeaves(onData: (leaves: LeaveRequest[]) => void) {
  return registerAndSync(allLeavesListeners, onData, () => snapshot.leaves);
}

// --- Payroll ---
export function subscribeEmployeePayrolls(
  uid: string,
  onData: (records: PayrollRecord[]) => void
) {
  ensureSseAttached();
  let set = empPayrollsListeners.get(uid);
  if (!set) {
    set = new Set();
    empPayrollsListeners.set(uid, set);
  }
  set.add(onData);
  if (hasLoadedOnce) {
    onData(snapshot.payrolls.filter((p) => p.uid === uid));
  } else {
    void refreshBootstrap();
  }
  return () => {
    set?.delete(onData);
  };
}

export function subscribeAllPayrolls(onData: (records: PayrollRecord[]) => void) {
  return registerAndSync(allPayrollsListeners, onData, () => snapshot.payrolls);
}

export async function savePayrollRecord(input: {
  uid: string;
  employeeCode: string;
  employeeName: string;
  positionTitle: string;
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  validDays: number;
  incompleteDays: number;
  dailyRate: number;
  totalAmount: number;
  status: 'Diproses' | 'Dibayar';
}): Promise<string> {
  const res = await apiFetch<{ ok: boolean; id: string }>('/api/admin/payrolls', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  await refreshBootstrap();
  return res.id;
}

export async function seedDemoEnvironment(): Promise<void> {
  await apiFetch('/api/admin/seed-demo', { method: 'POST' });
  await refreshBootstrap();
}
