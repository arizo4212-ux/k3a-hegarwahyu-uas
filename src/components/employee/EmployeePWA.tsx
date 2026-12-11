import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  FileBarChart2,
  Home,
  LogOut,
  Save,
  User,
  Wallet,
  XCircle,
  AlertCircle,
  ChevronRight,
  Building2,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  DEFAULT_WORK_SCHEDULE,
  performClockIn,
  performClockOut,
  subscribeEmployeeAttendance,
  subscribeEmployeeByUid,
  subscribeEmployeeLeaves,
  subscribeEmployeePayrolls,
  subscribeWorkSchedule,
  submitLeaveRequest,
  updateEmployeeSelfContact,
} from '../../services/hrmService';
import type {
  AttendanceRecord,
  Employee,
  LeaveRequest,
  LeaveType,
  PayrollRecord,
  WorkSchedule,
} from '../../types/hrm';
import {
  calculateInclusiveDays,
  DAY_SHORT_ID,
  formatCurrencyIDR,
  formatDateDDMMMYYYY,
  formatMonthMMMYYYY,
  getCurrentMonthKey,
  getTodayDateKey,
} from '../../utils/formatters';
import { PWAInstallButton, RealtimeSyncBadge } from '../PWAWidgets';
import { SelfiePreviewModal } from '../SelfiePreviewModal';
import { SelfieCameraAttendance } from './SelfieCameraAttendance';

type EmployeeTab = 'beranda' | 'presensi' | 'cuti' | 'laporan' | 'profil';

export const EmployeePWA: React.FC = () => {
  const { user, employeeProfile: initialProfile, logout } = useAuth();
  const uid = user?.uid || '';

  const [activeTab, setActiveTab] = useState<EmployeeTab>('beranda');
  const [employee, setEmployee] = useState<Employee | null>(initialProfile);
  const [schedule, setSchedule] = useState<WorkSchedule>(DEFAULT_WORK_SCHEDULE);
  const [attendanceList, setAttendanceList] = useState<AttendanceRecord[]>([]);
  const [leaveList, setLeaveList] = useState<LeaveRequest[]>([]);
  const [payrollList, setPayrollList] = useState<PayrollRecord[]>([]);
  const [previewRecord, setPreviewRecord] = useState<AttendanceRecord | null>(null);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthKey());

  const [leaveType, setLeaveType] = useState<LeaveType>('Cuti Tahunan');
  const [leaveStart, setLeaveStart] = useState<string>(() => getTodayDateKey());
  const [leaveEnd, setLeaveEnd] = useState<string>(() => getTodayDateKey());
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveSubmitting, setLeaveSubmitting] = useState(false);
  const [leaveFeedback, setLeaveFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [phoneInput, setPhoneInput] = useState(initialProfile?.phone || '');
  const [addressInput, setAddressInput] = useState(initialProfile?.address || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    const unsubEmp = subscribeEmployeeByUid(uid, (emp) => {
      if (emp) {
        setEmployee(emp);
        setPhoneInput(emp.phone || '');
        setAddressInput(emp.address || '');
      }
    });
    const unsubSched = subscribeWorkSchedule(setSchedule);
    const unsubAtt = subscribeEmployeeAttendance(uid, setAttendanceList);
    const unsubLeaves = subscribeEmployeeLeaves(uid, setLeaveList);
    const unsubPay = subscribeEmployeePayrolls(uid, setPayrollList);

    return () => {
      unsubEmp();
      unsubSched();
      unsubAtt();
      unsubLeaves();
      unsubPay();
    };
  }, [uid]);

  const todayKey = getTodayDateKey();
  const todayRecord = useMemo(
    () => attendanceList.find((r) => r.dateKey === todayKey),
    [attendanceList, todayKey]
  );

  const currentMonthKey = getCurrentMonthKey();

  const currentMonthStats = useMemo(() => {
    const monthly = attendanceList.filter((r) => r.dateKey.startsWith(currentMonthKey));
    const validDays = monthly.filter((r) => r.isEligibleForPay).length;
    const incompleteDays = monthly.filter((r) => !r.isEligibleForPay).length;
    const lateCount = monthly.filter((r) => r.shiftStatus === 'Terlambat').length;
    const estimatedPay = monthly
      .filter((r) => r.isEligibleForPay)
      .reduce((sum, r) => sum + (r.dailyRateSnapshot || employee?.dailyRate || 0), 0);
    return { validDays, incompleteDays, lateCount, estimatedPay, totalLogs: monthly.length };
  }, [attendanceList, currentMonthKey, employee?.dailyRate]);

  const reportMonthData = useMemo(() => {
    const filtered = attendanceList.filter((r) => r.dateKey.startsWith(selectedMonth));
    const validDays = filtered.filter((r) => r.isEligibleForPay).length;
    const incompleteDays = filtered.filter((r) => !r.isEligibleForPay).length;
    const lateDays = filtered.filter((r) => r.shiftStatus === 'Terlambat').length;
    const totalPay = filtered
      .filter((r) => r.isEligibleForPay)
      .reduce((sum, r) => sum + (r.dailyRateSnapshot || employee?.dailyRate || 0), 0);
    return { records: filtered, validDays, incompleteDays, lateDays, totalPay };
  }, [attendanceList, selectedMonth, employee?.dailyRate]);

  const leaveQuotaSummary = useMemo(() => {
    const approvedDays = leaveList
      .filter((l) => l.leaveType === 'Cuti Tahunan' && l.status === 'Disetujui')
      .reduce((sum, l) => sum + l.totalDays, 0);
    const quota = employee?.annualLeaveQuota ?? 12;
    return {
      quota,
      used: approvedDays,
      remaining: Math.max(0, quota - approvedDays),
    };
  }, [leaveList, employee?.annualLeaveQuota]);

  if (!employee) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-500">Memuat profil karyawan...</p>
        </div>
      </div>
    );
  }

  const handleClockIn = async (imageDataUrl: string) => {
    await performClockIn(employee, schedule, imageDataUrl);
  };

  const handleClockOut = async (record: AttendanceRecord, imageDataUrl: string) => {
    await performClockOut(record, imageDataUrl);
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeaveFeedback(null);
    if (leaveEnd < leaveStart) {
      setLeaveFeedback({ type: 'error', text: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' });
      return;
    }
    if (leaveReason.trim().length < 3) {
      setLeaveFeedback({ type: 'error', text: 'Mohon isi alasan cuti minimal 3 karakter.' });
      return;
    }
    setLeaveSubmitting(true);
    try {
      await submitLeaveRequest(employee, {
        leaveType,
        startDate: leaveStart,
        endDate: leaveEnd,
        reason: leaveReason,
      });
      setLeaveReason('');
      setLeaveFeedback({
        type: 'success',
        text: `Pengajuan ${leaveType} (${formatDateDDMMMYYYY(leaveStart)} s/d ${formatDateDDMMMYYYY(leaveEnd)}) berhasil dikirim.`,
      });
    } catch (err) {
      setLeaveFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengirim pengajuan cuti.',
      });
    } finally {
      setLeaveSubmitting(false);
    }
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileFeedback(null);
    try {
      await updateEmployeeSelfContact(employee.uid, phoneInput, addressInput);
      setProfileFeedback('Biodata kontak berhasil diperbarui.');
    } catch (err) {
      setProfileFeedback(err instanceof Error ? err.message : 'Gagal memperbarui kontak.');
    } finally {
      setProfileSaving(false);
    }
  };

  const navItems: { id: EmployeeTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'beranda', label: 'Beranda', icon: Home },
    { id: 'presensi', label: 'Presensi', icon: Camera },
    { id: 'cuti', label: 'Cuti', icon: CalendarDays },
    { id: 'laporan', label: 'Laporan', icon: FileBarChart2 },
    { id: 'profil', label: 'Profil', icon: User },
  ];

  return (
    <div className="min-h-screen bg-slate-100 sm:py-5 sm:px-4 flex flex-col items-center justify-center">
      {/* Desktop Studio Strip Above Phone Frame */}
      <div className="hidden sm:flex w-full max-w-[430px] items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <Smartphone className="w-4 h-4 text-emerald-600" />
          <span>Mode Handphone · Mobile PWA</span>
        </div>
        <div className="flex items-center gap-3">
          <PWAInstallButton variant="compact" />
          <button
            type="button"
            onClick={logout}
            className="text-xs font-semibold text-slate-600 hover:text-red-600 transition-colors"
          >
            Ganti Akun
          </button>
        </div>
      </div>

      {/* Authentic Smartphone Viewport Frame */}
      <div className="w-full min-h-screen sm:min-h-0 sm:max-w-[430px] sm:h-[836px] sm:max-h-[calc(100vh-5rem)] sm:rounded-[2.75rem] sm:border-[10px] sm:border-slate-900 sm:shadow-2xl bg-slate-50 text-slate-900 flex flex-col overflow-hidden relative">
        {/* Mobile App Top Bar */}
        <header className="shrink-0 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between gap-2 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
              N
            </div>
            <div className="min-w-0">
              <p className="text-sm font-display font-bold text-slate-900 truncate leading-tight">
                {schedule.companyName}
              </p>
              <p className="text-[10px] font-mono text-slate-400 leading-tight">
                {formatDateDDMMMYYYY(new Date())}
              </p>
            </div>
          </div>

          <RealtimeSyncBadge enabled={Boolean(uid)} />
        </header>

        {/* Scrollable Phone Screen Body (Single-column mobile layout) */}
        <main className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* TAB 1: BERANDA */}
          {activeTab === 'beranda' && (
            <div className="space-y-4">
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  {employee.employeeCode} · {employee.positionTitle}
                </p>
                <h1 className="text-xl font-display font-bold text-slate-900 mt-0.5">
                  Halo, {employee.fullName}
                </h1>
              </div>

              {/* Fintech Balance Card */}
              <div className="rounded-3xl bg-slate-900 text-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-medium text-slate-400">
                      Akumulasi Gaji · {formatMonthMMMYYYY(currentMonthKey)}
                    </p>
                    <p className="text-3xl font-mono font-bold tabular-nums tracking-tight mt-1.5 text-white">
                      {formatCurrencyIDR(currentMonthStats.estimatedPay)}
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                </div>

                <div className="mt-4 pt-3.5 border-t border-slate-800 grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <p className="text-slate-400">Tarif/Hari</p>
                    <p className="font-mono font-semibold tabular-nums text-white mt-0.5">
                      {formatCurrencyIDR(employee.dailyRate)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Hari Valid</p>
                    <p className="font-mono font-semibold tabular-nums text-emerald-400 mt-0.5">
                      {currentMonthStats.validDays} hari
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Belum Out</p>
                    <p className="font-mono font-semibold tabular-nums text-amber-400 mt-0.5">
                      {currentMonthStats.incompleteDays} hari
                    </p>
                  </div>
                </div>
              </div>

              {/* Quick Clock-In / Clock-Out Trigger */}
              <div className="rounded-3xl bg-white border border-slate-200 p-4">
                <p className="text-[11px] font-medium text-slate-500">Status Presensi Hari Ini</p>
                <p className="text-base font-display font-bold text-slate-900 mt-0.5">
                  {!todayRecord
                    ? 'Belum Clock-In'
                    : !todayRecord.clockOutTimeStr
                    ? `Masuk Pukul ${todayRecord.clockInTimeStr}`
                    : `Lengkap (${todayRecord.clockInTimeStr} – ${todayRecord.clockOutTimeStr})`}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {!todayRecord
                    ? 'Foto selfie sekalian klik Masuk untuk mencatat kehadiran.'
                    : !todayRecord.clockOutTimeStr
                    ? 'Lakukan selfie Clock-Out saat pulang agar gaji harian terhitung penuh.'
                    : `Status ${todayRecord.shiftStatus} · Gaji harian telah tercatat sah.`}
                </p>

                <button
                  type="button"
                  onClick={() => setActiveTab('presensi')}
                  className={`mt-3.5 w-full rounded-2xl py-3.5 px-4 text-sm font-display font-bold text-white flex items-center justify-center gap-2 transition-colors min-h-[48px] ${
                    !todayRecord
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : !todayRecord.clockOutTimeStr
                      ? 'bg-slate-900 hover:bg-slate-800'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  <Camera className="w-4 h-4" />
                  <span>
                    {!todayRecord
                      ? 'Foto Selfie & Clock-In'
                      : !todayRecord.clockOutTimeStr
                      ? 'Foto Selfie & Clock-Out'
                      : 'Lihat Presensi Hari Ini'}
                  </span>
                </button>
              </div>

              {/* Work Schedule Card */}
              <div className="rounded-3xl bg-white border border-slate-200 p-4">
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="text-xs font-display font-bold text-slate-900">
                    Jadwal Kerja Aktif
                  </h2>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {schedule.clockInTime} – {schedule.clockOutTime}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                    const active = schedule.workDays.includes(d);
                    return (
                      <span
                        key={d}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                          active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {DAY_SHORT_ID[d]}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Recent Attendance Feed */}
              <div className="rounded-3xl bg-white border border-slate-200 p-4">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-xs font-display font-bold text-slate-900">
                    Aktivitas Terbaru
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('laporan')}
                    className="text-xs font-semibold text-emerald-700 flex items-center gap-0.5"
                  >
                    <span>Laporan</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {attendanceList.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    Belum ada catatan presensi.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {attendanceList.slice(0, 4).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setPreviewRecord(item)}
                        className="w-full py-2.5 flex items-center justify-between gap-2 text-left"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-mono font-semibold tabular-nums text-slate-900">
                            {formatDateDDMMMYYYY(item.dateKey)}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {item.clockInTimeStr} – {item.clockOutTimeStr || '--:--'} · {item.shiftStatus}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${
                            item.isEligibleForPay ? 'text-emerald-700' : 'text-amber-600'
                          }`}
                        >
                          {item.isEligibleForPay
                            ? formatCurrencyIDR(item.dailyRateSnapshot)
                            : 'Menunggu Out'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: PRESENSI */}
          {activeTab === 'presensi' && (
            <div className="space-y-4">
              <SelfieCameraAttendance
                employee={employee}
                schedule={schedule}
                todayRecord={todayRecord}
                onClockIn={handleClockIn}
                onClockOut={handleClockOut}
              />

              <div className="rounded-3xl bg-white border border-slate-200 p-4">
                <h2 className="text-sm font-display font-bold text-slate-900 mb-1">
                  Riwayat Presensi & Selfie
                </h2>
                <p className="text-[11px] text-slate-500 mb-3">
                  Ketuk baris untuk melihat foto selfie Clock-In & Clock-Out
                </p>

                {attendanceList.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Belum ada riwayat presensi tercatat.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {attendanceList.slice(0, 15).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setPreviewRecord(item)}
                        className="w-full py-3 flex items-center justify-between gap-2 text-left"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              item.isEligibleForPay
                                ? 'bg-emerald-50 text-emerald-600'
                                : 'bg-amber-50 text-amber-600'
                            }`}
                          >
                            <Camera className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-mono font-bold tabular-nums text-slate-900">
                              {formatDateDDMMMYYYY(item.dateKey)}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                              In {item.clockInTimeStr} · Out {item.clockOutTimeStr || '--:--'}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p
                            className={`text-[11px] font-semibold ${
                              item.shiftStatus === 'Tepat Waktu' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {item.shiftStatus}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-500">
                            {item.isEligibleForPay
                              ? formatCurrencyIDR(item.dailyRateSnapshot)
                              : 'Belum lengkap'}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: CUTI */}
          {activeTab === 'cuti' && (
            <div className="space-y-4">
              <div className="rounded-3xl bg-slate-900 text-white p-4 grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-[10px] text-slate-400">Jatah/Thn</p>
                  <p className="text-lg font-mono font-bold tabular-nums mt-0.5">
                    {leaveQuotaSummary.quota}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">Terpakai</p>
                  <p className="text-lg font-mono font-bold tabular-nums text-amber-400 mt-0.5">
                    {leaveQuotaSummary.used}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400">Sisa Cuti</p>
                  <p className="text-lg font-mono font-bold tabular-nums text-emerald-400 mt-0.5">
                    {leaveQuotaSummary.remaining}
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleSubmitLeave}
                className="rounded-3xl bg-white border border-slate-200 p-4 space-y-3.5"
              >
                <h2 className="text-sm font-display font-bold text-slate-900">
                  Ajukan Cuti atau Izin
                </h2>

                {leaveFeedback && (
                  <div
                    className={`rounded-2xl p-3 text-xs flex items-start gap-2 ${
                      leaveFeedback.type === 'success'
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border border-red-200 text-red-800'
                    }`}
                  >
                    {leaveFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <span>{leaveFeedback.text}</span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
                  {(['Cuti Tahunan', 'Sakit', 'Izin Khusus'] as LeaveType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setLeaveType(t)}
                      className={`py-2 px-1.5 rounded-lg text-[11px] font-semibold transition-colors min-h-[38px] ${
                        leaveType === t
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Mulai
                    </label>
                    <input
                      type="date"
                      required
                      value={leaveStart}
                      onChange={(e) => setLeaveStart(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-mono"
                    />
                    <p className="text-[10px] font-mono text-slate-500 mt-1">
                      {formatDateDDMMMYYYY(leaveStart)}
                    </p>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Selesai
                    </label>
                    <input
                      type="date"
                      required
                      value={leaveEnd}
                      onChange={(e) => setLeaveEnd(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-mono"
                    />
                    <p className="text-[10px] font-mono text-slate-500 mt-1">
                      {formatDateDDMMMYYYY(leaveEnd)}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Durasi</span>
                  <span className="font-mono font-bold text-slate-900">
                    {calculateInclusiveDays(leaveStart, leaveEnd)} Hari
                  </span>
                </div>

                <textarea
                  required
                  rows={2}
                  maxLength={500}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Alasan pengajuan cuti/izin..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                />

                <button
                  type="submit"
                  disabled={leaveSubmitting}
                  className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-3 text-xs font-semibold min-h-[44px]"
                >
                  {leaveSubmitting ? 'Mengirim...' : 'Kirim Pengajuan Cuti'}
                </button>
              </form>

              <div className="rounded-3xl bg-white border border-slate-200 p-4">
                <h2 className="text-sm font-display font-bold text-slate-900 mb-2">
                  Status Pengajuan Cuti
                </h2>
                {leaveList.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    Belum ada pengajuan cuti.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {leaveList.map((lv) => (
                      <div key={lv.id} className="py-3 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-slate-900">
                              {lv.leaveType} · <span className="font-mono">{lv.totalDays} hr</span>
                            </p>
                            <p className="text-[11px] font-mono text-slate-500">
                              {formatDateDDMMMYYYY(lv.startDate)} – {formatDateDDMMMYYYY(lv.endDate)}
                            </p>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                              lv.status === 'Disetujui'
                                ? 'text-emerald-700'
                                : lv.status === 'Ditolak'
                                ? 'text-red-600'
                                : 'text-amber-600'
                            }`}
                          >
                            {lv.status === 'Disetujui' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : lv.status === 'Ditolak' ? (
                              <XCircle className="w-3.5 h-3.5" />
                            ) : (
                              <Clock className="w-3.5 h-3.5" />
                            )}
                            <span>{lv.status}</span>
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">{lv.reason}</p>
                        {lv.adminNote && (
                          <p className="text-[11px] text-slate-500 bg-slate-50 rounded-lg px-2.5 py-1.5">
                            Catatan HR: {lv.adminNote}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: LAPORAN */}
          {activeTab === 'laporan' && (
            <div className="space-y-4">
              <div className="rounded-3xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-display font-bold text-slate-900">
                    Laporan & Gaji Harian
                  </h2>
                  <p className="text-[11px] text-slate-500">{formatMonthMMMYYYY(selectedMonth)}</p>
                </div>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
                  <p className="text-[11px] text-slate-500">Hari Valid (In+Out)</p>
                  <p className="text-xl font-mono font-bold tabular-nums text-emerald-700 mt-0.5">
                    {reportMonthData.validDays} hari
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-900 text-white p-3.5">
                  <p className="text-[11px] text-slate-400">Estimasi Gaji</p>
                  <p className="text-lg font-mono font-bold tabular-nums text-emerald-400 mt-0.5">
                    {formatCurrencyIDR(reportMonthData.totalPay)}
                  </p>
                </div>
              </div>

              <div className="rounded-3xl bg-white border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-xs font-display font-bold text-slate-900">
                    Rincian Kehadiran
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500">
                    {reportMonthData.records.length} log
                  </span>
                </div>
                {reportMonthData.records.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Tidak ada catatan pada bulan ini.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {reportMonthData.records.map((rec) => (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => setPreviewRecord(rec)}
                        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50"
                      >
                        <div>
                          <p className="text-xs font-mono font-bold text-slate-900">
                            {formatDateDDMMMYYYY(rec.dateKey)}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500">
                            {rec.clockInTimeStr}–{rec.clockOutTimeStr || '--:--'} · {rec.shiftStatus}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-mono font-semibold ${
                            rec.isEligibleForPay ? 'text-emerald-700' : 'text-amber-600'
                          }`}
                        >
                          {rec.isEligibleForPay
                            ? formatCurrencyIDR(rec.dailyRateSnapshot)
                            : 'Belum Out'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {payrollList.length > 0 && (
                <div className="rounded-3xl bg-white border border-slate-200 p-4">
                  <h3 className="text-xs font-display font-bold text-slate-900 mb-2">
                    Arsip Slip Payroll Disahkan
                  </h3>
                  <div className="divide-y divide-slate-100">
                    {payrollList.map((pay) => (
                      <div key={pay.id} className="py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-mono font-semibold text-slate-900">
                            {formatDateDDMMMYYYY(pay.periodStart)} – {formatDateDDMMMYYYY(pay.periodEnd)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {pay.validDays} hr × {formatCurrencyIDR(pay.dailyRate)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono font-bold text-slate-900">
                            {formatCurrencyIDR(pay.totalAmount)}
                          </p>
                          <p
                            className={`text-[11px] font-semibold ${
                              pay.status === 'Dibayar' ? 'text-emerald-700' : 'text-amber-600'
                            }`}
                          >
                            {pay.status}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: PROFIL (BIODATA DAN GAJI) */}
          {activeTab === 'profil' && (
            <div className="space-y-4">
              <div className="rounded-3xl bg-slate-900 text-white p-5">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                    {employee.fullName.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-display font-bold text-white truncate">
                      {employee.fullName}
                    </h2>
                    <p className="text-xs text-slate-300 truncate">
                      {employee.positionTitle} · {employee.department}
                    </p>
                    <p className="text-[11px] font-mono text-emerald-400">
                      NIP: {employee.employeeCode}
                    </p>
                  </div>
                </div>

                <div className="mt-4 pt-3.5 border-t border-slate-800 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-slate-400">Tarif Gaji Harian</p>
                    <p className="text-xl font-mono font-bold tabular-nums text-emerald-400">
                      {formatCurrencyIDR(employee.dailyRate)} / hari
                    </p>
                  </div>
                  <Building2 className="w-5 h-5 text-slate-500" />
                </div>
              </div>

              <div className="rounded-3xl bg-white border border-slate-200 p-4 space-y-2">
                <h3 className="text-xs font-display font-bold text-slate-900">
                  Biodata Kepegawaian
                </h3>
                <dl className="divide-y divide-slate-100 text-xs">
                  <div className="py-2 flex justify-between gap-2">
                    <dt className="text-slate-500">Email ESS</dt>
                    <dd className="font-mono text-slate-900 truncate">{employee.email}</dd>
                  </div>
                  <div className="py-2 flex justify-between gap-2">
                    <dt className="text-slate-500">Tgl Masuk</dt>
                    <dd className="font-mono text-slate-900">
                      {formatDateDDMMMYYYY(employee.joinDate)}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-2">
                    <dt className="text-slate-500">Jatah Cuti</dt>
                    <dd className="font-mono text-slate-900">{employee.annualLeaveQuota} hari/thn</dd>
                  </div>
                </dl>
              </div>

              <form
                onSubmit={handleSaveContact}
                className="rounded-3xl bg-white border border-slate-200 p-4 space-y-3"
              >
                <h3 className="text-xs font-display font-bold text-slate-900">
                  Perbarui Kontak
                </h3>
                {profileFeedback && (
                  <p className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                    {profileFeedback}
                  </p>
                )}
                <input
                  type="tel"
                  maxLength={30}
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="No. HP / WhatsApp"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-mono"
                />
                <textarea
                  rows={2}
                  maxLength={250}
                  value={addressInput}
                  onChange={(e) => setAddressInput(e.target.value)}
                  placeholder="Alamat domisili..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="w-full rounded-xl bg-slate-900 text-white py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 min-h-[44px]"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{profileSaving ? 'Menyimpan...' : 'Simpan Kontak'}</span>
                </button>
              </form>

              <div className="space-y-2.5">
                <PWAInstallButton variant="card" />
                <button
                  type="button"
                  onClick={logout}
                  className="w-full rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 py-3 text-xs font-semibold flex items-center justify-center gap-2 min-h-[44px]"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Keluar dari Aplikasi ESS</span>
                </button>
              </div>
            </div>
          )}
        </main>

        {/* Pinned Bottom Navigation inside Phone Viewport (5 Tabs) */}
        <nav
          aria-label="Navigasi bawah mobile karyawan"
          className="shrink-0 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center pb-safe z-20"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-full flex flex-col items-center justify-center gap-1 transition-colors min-w-[44px] ${
                  active ? 'text-emerald-600' : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold tracking-tight leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Selfie Inspection Modal */}
      <SelfiePreviewModal record={previewRecord} onClose={() => setPreviewRecord(null)} />
    </div>
  );
};
