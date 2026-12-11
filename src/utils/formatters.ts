import type { ShiftStatus, WorkSchedule } from '../types/hrm';

const MONTHS_MMM = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export const DAY_NAMES_ID: Record<number, string> = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
  0: 'Minggu',
};

export const DAY_SHORT_ID: Record<number, string> = {
  1: 'Sen',
  2: 'Sel',
  3: 'Rab',
  4: 'Kam',
  5: 'Jum',
  6: 'Sab',
  0: 'Min',
};

/**
 * Global mandatory date format: DD-MMM-YYYY (e.g., 10-Des-2026)
 */
export function formatDateDDMMMYYYY(
  input: string | Date | { toDate?: () => Date } | null | undefined
): string {
  if (!input) return '-';

  let dateObj: Date | null = null;

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split('-').map(Number);
      return `${String(d).padStart(2, '0')}-${MONTHS_MMM[m - 1] ?? 'Jan'}-${y}`;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      dateObj = parsed;
    }
  } else if (input instanceof Date) {
    dateObj = input;
  } else if (typeof input === 'object' && 'toDate' in input && typeof input.toDate === 'function') {
    dateObj = input.toDate();
  }

  if (!dateObj || Number.isNaN(dateObj.getTime())) return '-';

  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mmm = MONTHS_MMM[dateObj.getMonth()] ?? 'Jan';
  const yyyy = dateObj.getFullYear();
  return `${dd}-${mmm}-${yyyy}`;
}

export function formatMonthMMMYYYY(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-').map(Number);
  return `${MONTHS_MMM[m - 1] ?? 'Jan'}-${y}`;
}

export function getTodayDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getMonthRange(monthKey: string): { startDate: string; endDate: string } {
  const [y, m] = monthKey.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    startDate: `${monthKey}-01`,
    endDate: `${monthKey}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function formatTimeHHmm(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatCurrencyIDR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function calculateInclusiveDays(startDate: string, endDate: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return 1;
  }
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return diff > 0 ? diff : 1;
}

export function evaluateShiftStatus(
  clockInTimeStr: string,
  schedule: WorkSchedule
): { shiftStatus: ShiftStatus; lateMinutes: number } {
  const [inH, inM] = clockInTimeStr.split(':').map(Number);
  const [schedH, schedM] = schedule.clockInTime.split(':').map(Number);

  const actualMinutes = inH * 60 + inM;
  const scheduledMinutes = schedH * 60 + schedM;
  const diff = actualMinutes - scheduledMinutes;

  if (diff <= schedule.lateToleranceMinutes) {
    return {
      shiftStatus: 'Tepat Waktu',
      lateMinutes: diff > 0 ? diff : 0,
    };
  }

  return {
    shiftStatus: 'Terlambat',
    lateMinutes: diff,
  };
}

export function isWorkingDayToday(date: Date, schedule: WorkSchedule): { isWorkDay: boolean; reason?: string } {
  const dateKey = getTodayDateKey(date);
  if (schedule.holidays.includes(dateKey)) {
    return { isWorkDay: false, reason: 'Hari Libur Nasional' };
  }
  const dayIndex = date.getDay();
  if (!schedule.workDays.includes(dayIndex)) {
    return { isWorkDay: false, reason: `Hari ${DAY_NAMES_ID[dayIndex]} (Bukan Hari Kerja)` };
  }
  return { isWorkDay: true };
}
