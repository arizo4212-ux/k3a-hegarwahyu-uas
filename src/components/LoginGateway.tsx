import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Laptop,
  Lock,
  Mail,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DEMO_ACCOUNTS } from '../lib/demoConfig';
import { formatDateDDMMMYYYY } from '../utils/formatters';
import { PWAInstallButton, RealtimeSyncBadge } from './PWAWidgets';

export const LoginGateway: React.FC = () => {
  const {
    portalMode,
    setPortalMode,
    authError,
    clearAuthError,
    loginWithEmail,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isEmployeeMode = portalMode === 'employee';
  const todayFormatted = formatDateDDMMMYYYY(new Date());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    try {
      await loginWithEmail(email, password, portalMode);
    } catch {
      // Error surfaced via authError
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoQuickLogin = async (customEmail?: string, customPassword?: string) => {
    clearAuthError();
    const demoCred = isEmployeeMode ? DEMO_ACCOUNTS.employee : DEMO_ACCOUNTS.admin;
    const targetEmail = customEmail || demoCred.email;
    const targetPass = customPassword || demoCred.password;
    setEmail(targetEmail);
    setPassword(targetPass);
    setSubmitting(true);
    try {
      await loginWithEmail(targetEmail, targetPass, portalMode);
    } catch {
      // Error surfaced via authError
    } finally {
      setSubmitting(false);
    }
  };

  const handlePortalSwitch = (mode: 'employee' | 'admin') => {
    setPortalMode(mode);
    setEmail('');
    setPassword('');
    clearAuthError();
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      {/* Top Bar Contract (3 zones) */}
      <header className="w-full border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 flex items-center justify-center text-white font-display font-bold text-sm">
              N
            </div>
            <span className="font-display font-bold text-lg tracking-tight text-slate-900 whitespace-nowrap">
              NusaHR
            </span>
          </div>

          <div className="hidden md:flex items-center gap-3 text-xs text-slate-500 font-mono tabular-nums">
            <span>{todayFormatted}</span>
            <span aria-hidden="true">·</span>
            <RealtimeSyncBadge enabled={false} />
          </div>

          <div className="shrink-0">
            <PWAInstallButton variant="compact" />
          </div>
        </div>
      </header>

      {/* Main Centered Split Canvas */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Editorial / Value Column */}
          <div className="lg:col-span-5 flex flex-col justify-between rounded-3xl bg-slate-900 text-white p-7 sm:p-9">
            <div>
              <p className="text-xs font-medium text-emerald-400 tracking-wide">
                HRM Terpadu · Tersinkron Real-Time
              </p>
              <h1 className="mt-3 text-2xl sm:text-3xl font-display font-bold tracking-tight leading-tight text-balance">
                Satu sumber data untuk Presensi Selfie dan Payroll Harian.
              </h1>
              <p className="mt-4 text-sm text-slate-300 leading-relaxed">
                Karyawan masuk melalui Mobile PWA bergaya aplikasi handphone untuk Clock-In/Out selfie, sementara Manajemen mengelola karyawan, jam kerja, cuti, dan payroll dari Backoffice laptop secara real-time.
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-800 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Mobile PWA Karyawan (Tampilan HP)</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Presensi kamera selfie, cuti, laporan kehadiran, & slip harian.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Backoffice Manajemen (Tampilan Laptop)</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Pengaturan email & password ESS karyawan, jam kerja, & payroll Rp/hari.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Switch & Login Form */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 sm:p-9 flex flex-col justify-center">
            {/* Switch Tampilan Awal: Mobile App Karyawan vs Backoffice Manajemen */}
            <div className="mb-5">
              <p className="text-xs font-medium text-slate-500 mb-2">
                Pilih Mode Portal Masuk
              </p>
              <div
                role="tablist"
                aria-label="Pilih mode login"
                className="grid grid-cols-2 gap-1.5 p-1.5 bg-slate-100 rounded-2xl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isEmployeeMode}
                  onClick={() => handlePortalSwitch('employee')}
                  className={`flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all min-h-[44px] ${
                    isEmployeeMode
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span className="truncate">Mobile PWA (HP)</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isEmployeeMode}
                  onClick={() => handlePortalSwitch('admin')}
                  className={`flex items-center justify-center gap-2 py-3 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all min-h-[44px] ${
                    !isEmployeeMode
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Laptop className="w-4 h-4 shrink-0" />
                  <span className="truncate">Backoffice (Laptop)</span>
                </button>
              </div>
            </div>

            {/* Active Mode Heading */}
            <div className="mb-5">
              <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900">
                {isEmployeeMode
                  ? 'Masuk Karyawan (ESS Mobile)'
                  : 'Masuk Panel Backoffice'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {isEmployeeMode
                  ? 'Gunakan email dan password ESS atau klik Akun Demo Karyawan di bawah.'
                  : 'Kelola karyawan, akun login ESS, jam kerja, cuti, dan payroll harian.'}
              </p>
            </div>

            {authError && (
              <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-red-800 space-y-1">
                  <p className="font-semibold">Autentikasi Gagal</p>
                  <p>{authError}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email atau Nama Akun Demo
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="email"
                    required
                    autoComplete="username"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (authError) clearAuthError();
                    }}
                    placeholder={isEmployeeMode ? DEMO_ACCOUNTS.employee.email : DEMO_ACCOUNTS.admin.email}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-3 text-sm text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (authError) clearAuthError();
                    }}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-11 py-3 text-sm text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`w-full rounded-xl py-3.5 px-4 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors min-h-[48px] disabled:opacity-60 ${
                  isEmployeeMode
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                <span>
                  {submitting
                    ? 'Menghubungkan...'
                    : isEmployeeMode
                    ? 'Masuk ke Aplikasi Karyawan'
                    : 'Masuk ke Panel Backoffice'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Demo Account Card (Ready immediately from SQLite backend) */}
            <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    {isEmployeeMode
                      ? 'Akun Demo Karyawan: hegardemo'
                      : 'Akun Demo Admin Backoffice: hegardemo'}
                  </span>
                </p>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoQuickLogin()}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  Isi & Masuk Demo
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono bg-white border border-emerald-100 rounded-xl px-3 py-2">
                <div>
                  <span className="text-slate-400">Email / Akun: </span>
                  <span className="text-slate-800 font-semibold">
                    {isEmployeeMode ? DEMO_ACCOUNTS.employee.email : DEMO_ACCOUNTS.admin.email}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">Pass: </span>
                  <span className="text-slate-800 font-semibold">
                    {isEmployeeMode ? DEMO_ACCOUNTS.employee.password : DEMO_ACCOUNTS.admin.password}
                  </span>
                </div>
              </div>
              {isEmployeeMode && (
                <div className="flex items-center justify-between text-[11px] text-slate-600 pt-0.5">
                  <span>
                    Karyawan kedua: <code className="font-mono font-semibold">siti.demo@nusahr.id</code>
                  </span>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDemoQuickLogin('siti.demo@nusahr.id', 'Karyawan123!')}
                    className="font-semibold text-emerald-700 hover:underline"
                  >
                    Masuk sebagai Siti →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
