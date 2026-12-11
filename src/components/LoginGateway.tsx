import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  Lock,
  Mail,
  Smartphone,
  User,
  Zap,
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
    loginQuickByName,
    loginWithEmail,
  } = useAuth();

  const [quickName, setQuickName] = useState('');
  const [useEmailMode, setUseEmailMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isEmployeeMode = portalMode === 'employee';
  const todayFormatted = formatDateDDMMMYYYY(new Date());

  const handleQuickNameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quickName.trim().length < 2) return;
    setSubmitting(true);
    try {
      await loginQuickByName(quickName.trim(), portalMode);
    } catch {
      // Error surfaced via authError
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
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

          {/* Right Switch & Zero-Friction Login */}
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

            {authError && (
              <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-red-800 space-y-1">
                  <p className="font-semibold">Autentikasi Gagal</p>
                  <p>{authError}</p>
                </div>
              </div>
            )}

            {!useEmailMode ? (
              /* MODE UTAMA: CUKUP MASUKKAN NAMA (MASUK / BUAT AKUN INSTAN) */
              <div className="space-y-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900">
                    {isEmployeeMode
                      ? 'Masuk Cepat Karyawan'
                      : 'Masuk Cepat Backoffice'}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {isEmployeeMode
                      ? 'Cukup ketik nama Anda untuk langsung masuk atau membuat akun karyawan baru.'
                      : 'Cukup ketik nama Anda untuk langsung masuk atau membuat akun Admin Backoffice.'}
                  </p>
                </div>

                <form onSubmit={handleQuickNameSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Nama Anda
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={quickName}
                        onChange={(e) => {
                          setQuickName(e.target.value);
                          if (authError) clearAuthError();
                        }}
                        placeholder={isEmployeeMode ? 'Ketik nama, misal: Hegar' : 'Ketik nama admin, misal: Arizo'}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-3.5 text-sm text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || quickName.trim().length < 2}
                    className={`w-full rounded-xl py-3.5 px-4 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors min-h-[48px] disabled:opacity-50 ${
                      isEmployeeMode
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-slate-900 hover:bg-slate-800'
                    }`}
                  >
                    <span>
                      {submitting
                        ? 'Memproses...'
                        : isEmployeeMode
                        ? 'Langsung Masuk ke Aplikasi HP'
                        : 'Langsung Masuk ke Backoffice'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                {/* Instant Demo Shortcuts */}
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div>
                      <p className="text-xs font-bold text-emerald-950">
                        {isEmployeeMode
                          ? 'Atau Coba Akun Demo: hegardemo'
                          : 'Atau Coba Akun Demo Admin: hegardemo'}
                      </p>
                      <p className="text-[11px] text-emerald-800 mt-0.5">
                        Sudah berisi contoh presensi, cuti, & payroll harian.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDemoQuickLogin()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap min-h-[40px] disabled:opacity-50"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>Masuk Demo (hegardemo)</span>
                    </button>
                  </div>

                  {isEmployeeMode && (
                    <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1 border-t border-emerald-200/60">
                      <span>Demo karyawan lain: Siti Rahmawati</span>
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

                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setUseEmailMode(true);
                      clearAuthError();
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Masuk menggunakan Email & Password ESS dari Backoffice</span>
                  </button>
                </div>
              </div>
            ) : (
              /* MODE FORM EMAIL & PASSWORD ESS (TERINTEGRASI PENGATURAN BACKOFFICE) */
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-display font-bold text-slate-900">
                      {isEmployeeMode ? 'Login Email & Password ESS' : 'Login Email & Password Admin'}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Gunakan email dan password yang diatur dari Backoffice Manajemen.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUseEmailMode(false);
                      clearAuthError();
                    }}
                    className="text-xs font-semibold text-emerald-700 hover:underline whitespace-nowrap"
                  >
                    ← Cukup Pakai Nama
                  </button>
                </div>

                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Email atau Nama Akun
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
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
