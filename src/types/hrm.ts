export type AppPortalMode = 'employee' | 'admin';

export interface AuthSessionUser {
  uid: string;
  email: string;
  displayName: string;
}

export interface AdminUser {
  uid: string;
  email: string;
  fullName: string;
  role: 'admin';
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface Position {
  id: string;
  title: string;
  department: string;
  dailyRate: number;
  description: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface Employee {
  uid: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string;
  address: string;
  positionId: string;
  positionTitle: string;
  department: string;
  dailyRate: number;
  joinDate: string; // YYYY-MM-DD internal key, displayed as DD-MMM-YYYY
  isActive: boolean;
  essEnabled: boolean;
  annualLeaveQuota: number;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface WorkSchedule {
  id: string;
  companyName: string;
  workDays: number[]; // 0 = Minggu, 1 = Senin, ..., 6 = Sabtu
  clockInTime: string; // HH:mm
  clockOutTime: string; // HH:mm
  lateToleranceMinutes: number;
  holidays: string[]; // YYYY-MM-DD[]
  updatedAt?: string | null;
}

export type ShiftStatus = 'Tepat Waktu' | 'Terlambat';

export interface AttendanceRecord {
  id: string;
  uid: string;
  employeeCode: string;
  employeeName: string;
  positionTitle: string;
  dateKey: string; // YYYY-MM-DD
  clockInAt?: string | null;
  clockInTimeStr: string; // HH:mm
  clockOutAt?: string | null;
  clockOutTimeStr: string; // HH:mm or ''
  shiftStatus: ShiftStatus;
  lateMinutes: number;
  clockInPhotoId: string;
  clockOutPhotoId: string;
  dailyRateSnapshot: number;
  isEligibleForPay: boolean;
  notes: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface AttendancePhoto {
  id: string;
  uid: string;
  attendanceId: string;
  type: 'clock_in' | 'clock_out';
  dateKey: string;
  imageDataUrl: string;
  capturedAt?: string | null;
}

export type LeaveType = 'Cuti Tahunan' | 'Sakit' | 'Izin Khusus';
export type LeaveStatus = 'Menunggu' | 'Disetujui' | 'Ditolak';

export interface LeaveRequest {
  id: string;
  uid: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  leaveType: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  totalDays: number;
  reason: string;
  status: LeaveStatus;
  adminNote: string;
  reviewedBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface PayrollRecord {
  id: string;
  uid: string;
  employeeCode: string;
  employeeName: string;
  positionTitle: string;
  periodKey: string;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  validDays: number;
  incompleteDays: number;
  dailyRate: number;
  totalAmount: number;
  status: 'Diproses' | 'Dibayar';
  paidAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}
