import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  Users,
  X,
  AlertCircle,
  Plus,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { DEMO_ACCOUNTS } from '../../lib/demoConfig';
import {
  createAdditionalAdminAccount,
  DEFAULT_WORK_SCHEDULE,
  seedDemoEnvironment,
  subscribeAdmins,
  subscribeAllAttendance,
  subscribeAllLeaves,
  subscribeAllPayrolls,
  subscribeEmployees,
  subscribePositions,
  subscribeWorkSchedule,
} from '../../services/hrmService';
import type {
  AdminUser,
  AttendanceRecord,
  Employee,
  LeaveRequest,
  PayrollRecord,
  Position,
  WorkSchedule,
} from '../../types/hrm';
import {
  formatCurrencyIDR,
  formatDateDDMMMYYYY,
  getCurrentMonthKey,
  getTodayDateKey,
} from '../../utils/formatters';
import { RealtimeSyncBadge } from '../PWAWidgets';
import { SelfiePreviewModal } from '../SelfiePreviewModal';
import { DailyPayrollManager } from './DailyPayrollManager';
import { EmployeePositionManager } from './EmployeePositionManager';
import {
  AttendanceLeaveManager,
  WorkScheduleManager,
} from './ScheduleAttendanceLeaveManager';

type AdminSection =
  | 'overview'
  | 'employees'
  | 'schedule'
  | 'attendance'
  | 'payroll'
  | 'admins';

export const AdminBackoffice: React.FC = () => {
  const { user, adminProfile, logout } = useAuth();
  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [schedule, setSchedule] = useState<WorkSchedule>(DEFAULT_WORK_SCHEDULE);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [payrolls, setPayrolls] = useState<PayrollRecord[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [previewRecord, setPreviewRecord] = useState<AttendanceRecord | null>(null);

  // Demo seeder state
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [demoResult, setDemoResult] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add Admin form state
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [adminSaving, setAdminSaving] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const unsubEmp = subscribeEmployees(setEmployees);
    const unsubPos = subscribePositions(setPositions);
    const unsubSched = subscribeWorkSchedule(setSchedule);
    const unsubAtt = subscribeAllAttendance(setAttendance);
    const unsubLeaves = subscribeAllLeaves(setLeaves);
    const unsubPay = subscribeAllPayrolls(setPayrolls);
    const unsubAdmins = subscribeAdmins(setAdmins);

    return () => {
      unsubEmp();
      unsubPos();
      unsubSched();
      unsubAtt();
      unsubLeaves();
      unsubPay();
      unsubAdmins();
    };
  }, []);

  const todayKey = getTodayDateKey();
  const currentMonthKey = getCurrentMonthKey();

  const kpis = useMemo(() => {
    const activeEmployees = employees.filter((e) => e.isActive).length;
    const todayAttendance = attendance.filter((a) => a.dateKey === todayKey);
    const pendingLeaves = leaves.filter((l) => l.status === 'Menunggu').length;
    const monthPayrollEst = attendance
      .filter((a) => a.dateKey.startsWith(currentMonthKey) && a.isEligibleForPay)
      .reduce((sum, a) => sum + (a.dailyRateSnapshot || 0), 0);
    return {
      activeEmployees,
      presentToday: todayAttendance.length,
      pendingLeaves,
      monthPayrollEst,
      todayAttendance,
    };
  }, [employees, attendance, leaves, todayKey, currentMonthKey]);

  const navItems: {
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
    { id: 'employees', label: 'Karyawan & Jabatan', icon: Users },
    { id: 'schedule', label: 'Hari & Jam Kerja', icon: CalendarClock },
    { id: 'attendance', label: 'Kehadiran & Cuti', icon: ClipboardCheck },
    { id: 'payroll', label: 'Payroll Harian', icon: Banknote },
    { id: 'admins', label: 'Akses Admin', icon: Shield },
  ];

  const activeTitle = navItems.find((n) => n.id === section)?.label || 'Ringkasan';

  const handleSeedDemo = async () => {
    setSeedingDemo(true);
    setDemoResult(null);
    try {
      await seedDemoEnvironment();
      setDemoResult({
        type: 'success',
        text: `Akun Demo aktif & tersinkron real-time! Admin: ${DEMO_ACCOUNTS.admin.email} (${DEMO_ACCOUNTS.admin.password}) · Karyawan: ${DEMO_ACCOUNTS.employee.email} (${DEMO_ACCOUNTS.employee.password}).`,
      });
    } catch (err) {
      setDemoResult({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyiapkan akun demo.',
      });
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminFeedback(null);
    setAdminSaving(true);
    try {
      await createAdditionalAdminAccount({
        fullName: newAdminName,
        email: newAdminEmail,
        password: newAdminPass,
      });
      setAdminFeedback({
        type: 'success',
        text: `Akun Admin (${newAdminEmail}) berhasil dibuat dan siap digunakan login Backoffice.`,
      });
      setNewAdminName('');
      setNewAdminEmail('');
      setNewAdminPass('');
    } catch (err) {
      setAdminFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membuat akun Admin.',
      });
    } finally {
      setAdminSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop / Laptop Fixed Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 text-white border-r border-slate-800">
        <div className="h-16 px-6 flex items-center gap-3 border-b border-slate-800">
          <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
            N
          </div>
          <div className="min-w-0">
            <p className="font-display font-bold text-base tracking-tight text-white truncate">
              NusaHR
            </p>
            <p className="text-[11px] text-slate-400 truncate">Backoffice Laptop</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="px-2">
            <p className="text-xs font-semibold text-white truncate">
              {adminProfile?.fullName || 'Administrator'}
            </p>
            <p className="text-[11px] font-mono text-slate-400 truncate">
              {user?.email}
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 py-2.5 text-xs font-semibold text-slate-200 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-slate-900 text-white flex flex-col h-full z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
              <span className="font-display font-bold text-base">NusaHR Backoffice</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-semibold transition-colors ${
                      active ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800">
              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-800 py-2.5 text-xs font-semibold text-white"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Laptop/Desktop Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract (3 zones) */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              aria-label="Buka menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">{schedule.companyName}</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-bold text-slate-900 truncate">{activeTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <RealtimeSyncBadge enabled={Boolean(user)} />
            <span className="hidden sm:inline text-slate-300">·</span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {formatDateDDMMMYYYY(new Date())}
            </span>
          </div>
        </header>

        {/* Active Section Body */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* OVERVIEW */}
          {section === 'overview' && (
            <div className="space-y-6">
              {/* 4-column KPI strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-2xl bg-white border border-slate-200 p-5">
                  <p className="text-xs text-slate-500">Karyawan Aktif</p>
                  <p className="text-3xl font-mono font-bold tabular-nums text-slate-900 mt-1.5">
                    {kpis.activeEmployees}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {positions.length} jabatan terdaftar
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200 p-5">
                  <p className="text-xs text-slate-500">Hadir Hari Ini</p>
                  <p className="text-3xl font-mono font-bold tabular-nums text-emerald-700 mt-1.5">
                    {kpis.presentToday}
                  </p>
                  <p className="text-[11px] text-slate-400 font-mono mt-1">
                    {formatDateDDMMMYYYY(new Date())}
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200 p-5">
                  <p className="text-xs text-slate-500">Approval Cuti Menunggu</p>
                  <p className="text-3xl font-mono font-bold tabular-nums text-amber-600 mt-1.5">
                    {kpis.pendingLeaves}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSection('attendance')}
                    className="text-[11px] font-semibold text-emerald-700 hover:underline mt-1"
                  >
                    Tinjau pengajuan →
                  </button>
                </div>
                <div className="rounded-2xl bg-slate-900 text-white p-5">
                  <p className="text-xs text-slate-400">Estimasi Payroll Bulan Ini</p>
                  <p className="text-2xl font-mono font-bold tabular-nums text-emerald-400 mt-1.5">
                    {formatCurrencyIDR(kpis.monthPayrollEst)}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Akumulasi hari Clock-In + Out
                  </p>
                </div>
              </div>

              {/* 1-Click Demo Provisioning Banner */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-sm font-display font-bold text-emerald-950 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    <span>Inisialisasi Akun Demo & Data Awal Real-Time</span>
                  </h2>
                  <p className="text-xs text-emerald-800">
                    Master Jabatan, Jadwal Kerja, Akun Demo Admin (<code>{DEMO_ACCOUNTS.admin.email}</code>), dan Akun Demo Karyawan (<code>{DEMO_ACCOUNTS.employee.email}</code>) terhubung ke database real-time. Klik untuk memastikan data awal tersedia.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={seedingDemo}
                  onClick={handleSeedDemo}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {seedingDemo ? 'Menyiapkan Data Demo...' : 'Siapkan Akun Demo & Data Awal'}
                </button>
              </div>

              {demoResult && (
                <div
                  className={`rounded-2xl p-4 text-xs flex items-start gap-2.5 ${
                    demoResult.type === 'success'
                      ? 'bg-white border border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border border-red-200 text-red-800'
                  }`}
                >
                  {demoResult.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <span>{demoResult.text}</span>
                </div>
              )}

              {/* Today's Attendance Feed */}
              <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-display font-bold text-slate-900">
                      Presensi Selfie Hari Ini · {formatDateDDMMMYYYY(new Date())}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Shift standar: {schedule.clockInTime} – {schedule.clockOutTime}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('attendance')}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Lihat Semua
                  </button>
                </div>

                {kpis.todayAttendance.length === 0 ? (
                  <p className="text-sm text-slate-500 py-8 text-center">
                    Belum ada karyawan yang melakukan Clock-In hari ini.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500">
                          <th className="py-3 px-4">Karyawan</th>
                          <th className="py-3 px-4">Clock-In</th>
                          <th className="py-3 px-4">Clock-Out</th>
                          <th className="py-3 px-4">Status Shift</th>
                          <th className="py-3 px-4 text-right">Selfie</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {kpis.todayAttendance.map((rec) => (
                          <tr key={rec.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-900">{rec.employeeName}</p>
                              <p className="text-[11px] text-slate-500">{rec.positionTitle}</p>
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-slate-800">
                              {rec.clockInTimeStr}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-slate-800">
                              {rec.clockOutTimeStr || '--:--'}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`font-semibold ${
                                  rec.shiftStatus === 'Tepat Waktu'
                                    ? 'text-emerald-700'
                                    : 'text-amber-700'
                                }`}
                              >
                                {rec.shiftStatus}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => setPreviewRecord(rec)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                <Camera className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Lihat Foto</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'employees' && (
            <EmployeePositionManager employees={employees} positions={positions} />
          )}

          {section === 'schedule' && <WorkScheduleManager schedule={schedule} />}

          {section === 'attendance' && (
            <AttendanceLeaveManager
              adminUid={user?.uid || ''}
              attendance={attendance}
              leaves={leaves}
            />
          )}

          {section === 'payroll' && (
            <DailyPayrollManager
              employees={employees}
              attendance={attendance}
              payrollRecords={payrolls}
            />
          )}

          {/* ADMINS MANAGEMENT */}
          {section === 'admins' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100">
                  <h2 className="text-base font-display font-bold text-slate-900">
                    Daftar Administrator Backoffice
                  </h2>
                </div>
                <div className="divide-y divide-slate-100">
                  {admins.map((adm) => (
                    <div key={adm.uid} className="px-5 py-3.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{adm.fullName}</p>
                        <p className="font-mono text-slate-500 mt-0.5">{adm.email}</p>
                      </div>
                      <span className="font-semibold text-emerald-700">Admin</span>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleAddAdmin}
                className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-5 space-y-4"
              >
                <h3 className="text-sm font-display font-bold text-slate-900">
                  Tambah Akun Admin Backoffice (Email & Password)
                </h3>

                {adminFeedback && (
                  <div
                    className={`rounded-xl p-3 text-xs flex items-start gap-2 ${
                      adminFeedback.type === 'success'
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border border-red-200 text-red-800'
                    }`}
                  >
                    {adminFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <span>{adminFeedback.text}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Admin</label>
                  <input
                    type="text"
                    required
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder="Nama Manajer HR"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Login</label>
                  <input
                    type="email"
                    required
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="hr@perusahaan.co.id"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newAdminPass}
                    onChange={(e) => setNewAdminPass(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={adminSaving}
                  className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 py-3 text-xs font-semibold text-white flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>{adminSaving ? 'Membuat Akun...' : 'Tambah Admin Backoffice'}</span>
                </button>
              </form>
            </div>
          )}
        </main>
      </div>

      <SelfiePreviewModal record={previewRecord} onClose={() => setPreviewRecord(null)} />
    </div>
  );
};
