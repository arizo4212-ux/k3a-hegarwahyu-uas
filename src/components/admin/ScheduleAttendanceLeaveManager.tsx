import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Plus,
  Save,
  Trash2,
  X,
  XCircle,
  Edit3,
} from 'lucide-react';
import {
  adminUpdateAttendance,
  reviewLeaveRequest,
  saveWorkSchedule,
} from '../../services/hrmService';
import type { AttendanceRecord, LeaveRequest, WorkSchedule } from '../../types/hrm';
import {
  DAY_NAMES_ID,
  formatCurrencyIDR,
  formatDateDDMMMYYYY,
} from '../../utils/formatters';
import { SelfiePreviewModal } from '../SelfiePreviewModal';

interface ScheduleManagerProps {
  schedule: WorkSchedule;
}

export const WorkScheduleManager: React.FC<ScheduleManagerProps> = ({ schedule }) => {
  const [companyName, setCompanyName] = useState(schedule.companyName);
  const [workDays, setWorkDays] = useState<number[]>(schedule.workDays);
  const [clockInTime, setClockInTime] = useState(schedule.clockInTime);
  const [clockOutTime, setClockOutTime] = useState(schedule.clockOutTime);
  const [tolerance, setTolerance] = useState(String(schedule.lateToleranceMinutes));
  const [holidays, setHolidays] = useState<string[]>(schedule.holidays);
  const [newHoliday, setNewHoliday] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setCompanyName(schedule.companyName);
    setWorkDays(schedule.workDays);
    setClockInTime(schedule.clockInTime);
    setClockOutTime(schedule.clockOutTime);
    setTolerance(String(schedule.lateToleranceMinutes));
    setHolidays(schedule.holidays);
  }, [schedule]);

  const toggleDay = (day: number) => {
    setWorkDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const addHoliday = () => {
    if (!newHoliday || holidays.includes(newHoliday)) return;
    setHolidays((prev) => [...prev, newHoliday].sort());
    setNewHoliday('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await saveWorkSchedule({
        companyName,
        workDays,
        clockInTime,
        clockOutTime,
        lateToleranceMinutes: Number(tolerance) || 0,
        holidays,
      });
      setSavedMsg('Pengaturan hari dan jam kerja berhasil disimpan ke database.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 space-y-5">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900">
            Pengaturan Hari & Jam Kerja Perusahaan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Aturan ini otomatis menentukan status Tepat Waktu atau Terlambat saat karyawan Clock-In selfie.
          </p>
        </div>

        {savedMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nama Perusahaan</label>
          <input
            type="text"
            required
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">Hari Kerja Aktif</label>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
              const active = workDays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleDay(d)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {DAY_NAMES_ID[d]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Jam Masuk (Clock-In)</label>
            <input
              type="time"
              required
              value={clockInTime}
              onChange={(e) => setClockInTime(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono focus:bg-white focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Jam Pulang (Clock-Out)</label>
            <input
              type="time"
              required
              value={clockOutTime}
              onChange={(e) => setClockOutTime(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono focus:bg-white focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Toleransi Terlambat (Menit)</label>
            <input
              type="number"
              min={0}
              max={180}
              required
              value={tolerance}
              onChange={(e) => setTolerance(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono focus:bg-white focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-3 text-xs font-semibold text-white transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan Jam Kerja'}</span>
          </button>
        </div>
      </div>

      {/* Holidays Card */}
      <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
        <div>
          <h3 className="text-sm font-display font-bold text-slate-900">Daftar Hari Libur Nasional</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Tanggal libur ditampilkan dalam format DD-MMM-YYYY.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={newHoliday}
            onChange={(e) => setNewHoliday(e.target.value)}
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono focus:bg-white focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={addHoliday}
            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah</span>
          </button>
        </div>

        {holidays.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">Belum ada tanggal libur ditambahkan.</p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {holidays.map((h) => (
              <div key={h} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-slate-800">
                  {formatDateDDMMMYYYY(h)}
                </span>
                <button
                  type="button"
                  onClick={() => setHolidays((prev) => prev.filter((x) => x !== h))}
                  className="p-1.5 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </form>
  );
};

interface AttendanceLeaveManagerProps {
  adminUid: string;
  attendance: AttendanceRecord[];
  leaves: LeaveRequest[];
}

export const AttendanceLeaveManager: React.FC<AttendanceLeaveManagerProps> = ({
  adminUid,
  attendance,
  leaves,
}) => {
  const [subTab, setSubTab] = useState<'attendance' | 'leaves'>('attendance');
  const [dateFilter, setDateFilter] = useState('');
  const [leaveFilter, setLeaveFilter] = useState<'Semua' | 'Menunggu' | 'Disetujui' | 'Ditolak'>('Semua');
  const [previewRecord, setPreviewRecord] = useState<AttendanceRecord | null>(null);

  // Admin correction modal for incomplete attendance
  const [editAtt, setEditAtt] = useState<AttendanceRecord | null>(null);
  const [editOutTime, setEditOutTime] = useState('17:00');
  const [editEligible, setEditEligible] = useState(true);
  const [editNotes, setEditNotes] = useState('');
  const [savingAtt, setSavingAtt] = useState(false);

  // Leave approval modal
  const [reviewingLeave, setReviewingLeave] = useState<LeaveRequest | null>(null);
  const [reviewAction, setReviewAction] = useState<'Disetujui' | 'Ditolak'>('Disetujui');
  const [adminNote, setAdminNote] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  const filteredAtt = dateFilter
    ? attendance.filter((a) => a.dateKey === dateFilter)
    : attendance;

  const filteredLeaves =
    leaveFilter === 'Semua' ? leaves : leaves.filter((l) => l.status === leaveFilter);

  const openEditAttendance = (rec: AttendanceRecord) => {
    setEditAtt(rec);
    setEditOutTime(rec.clockOutTimeStr || '17:00');
    setEditEligible(rec.isEligibleForPay);
    setEditNotes(rec.notes || '');
  };

  const handleSaveAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAtt) return;
    setSavingAtt(true);
    try {
      await adminUpdateAttendance(editAtt.id, {
        clockOutTimeStr: editOutTime,
        isEligibleForPay: editEligible,
        notes: editNotes,
      });
      setEditAtt(null);
    } finally {
      setSavingAtt(false);
    }
  };

  const openReviewModal = (lv: LeaveRequest, status: 'Disetujui' | 'Ditolak') => {
    setReviewingLeave(lv);
    setReviewAction(status);
    setAdminNote(lv.adminNote || '');
  };

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingLeave) return;
    setSavingReview(true);
    try {
      await reviewLeaveRequest(reviewingLeave.id, reviewAction, adminNote, adminUid);
      setReviewingLeave(null);
    } finally {
      setSavingReview(false);
    }
  };

  const pendingLeavesCount = leaves.filter((l) => l.status === 'Menunggu').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setSubTab('attendance')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'attendance'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Data Kehadiran & Selfie ({attendance.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('leaves')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'leaves'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Approval Cuti ({pendingLeavesCount} menunggu)
          </button>
        </div>

        {subTab === 'attendance' ? (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-2"
              >
                Reset
              </button>
            )}
          </div>
        ) : (
          <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl">
            {(['Semua', 'Menunggu', 'Disetujui', 'Ditolak'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setLeaveFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  leaveFilter === st
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ATTENDANCE LOGS */}
      {subTab === 'attendance' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          {filteredAtt.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              Tidak ada data kehadiran untuk filter ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4">Karyawan</th>
                    <th className="py-3 px-4">Clock-In</th>
                    <th className="py-3 px-4">Clock-Out</th>
                    <th className="py-3 px-4">Status Shift</th>
                    <th className="py-3 px-4 text-right">Gaji Harian</th>
                    <th className="py-3 px-4 text-right">Bukti & Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredAtt.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {formatDateDDMMMYYYY(rec.dateKey)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{rec.employeeName}</p>
                        <p className="text-[11px] text-slate-500">
                          {rec.employeeCode} · {rec.positionTitle}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-800">
                        {rec.clockInTimeStr}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-800">
                        {rec.clockOutTimeStr || <span className="text-amber-600">Belum Out</span>}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            rec.shiftStatus === 'Tepat Waktu' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {rec.shiftStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        {rec.isEligibleForPay ? (
                          <span className="text-emerald-700">
                            {formatCurrencyIDR(rec.dailyRateSnapshot)}
                          </span>
                        ) : (
                          <span className="text-slate-400">Menunggu Out</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewRecord(rec)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Camera className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Selfie</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditAttendance(rec)}
                            title="Verifikasi / Koreksi Jam Pulang"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* LEAVE APPROVAL LIST */}
      {subTab === 'leaves' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          {filteredLeaves.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              Tidak ada pengajuan cuti pada kategori ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">Karyawan</th>
                    <th className="py-3 px-4">Jenis & Durasi</th>
                    <th className="py-3 px-4">Periode</th>
                    <th className="py-3 px-4">Alasan</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Approval</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredLeaves.map((lv) => (
                    <tr key={lv.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{lv.employeeName}</p>
                        <p className="text-[11px] text-slate-500">
                          {lv.employeeCode} · {lv.department}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{lv.leaveType}</p>
                        <p className="font-mono text-[11px] text-slate-500">{lv.totalDays} hari</p>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatDateDDMMMYYYY(lv.startDate)} – {formatDateDDMMMYYYY(lv.endDate)}
                      </td>
                      <td className="py-3 px-4 max-w-xs text-slate-600">{lv.reason}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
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
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openReviewModal(lv, 'Disetujui')}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white"
                          >
                            Setujui
                          </button>
                          <button
                            type="button"
                            onClick={() => openReviewModal(lv, 'Ditolak')}
                            className="rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 px-3 py-1.5 text-[11px] font-semibold text-red-700"
                          >
                            Tolak
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Selfie Inspection Modal */}
      <SelfiePreviewModal record={previewRecord} onClose={() => setPreviewRecord(null)} />

      {/* Admin Attendance Correction Modal */}
      {editAtt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-display font-bold text-slate-900">
                  Verifikasi Presensi Karyawan
                </h3>
                <p className="text-xs font-mono text-slate-500">
                  {editAtt.employeeName} · {formatDateDDMMMYYYY(editAtt.dateKey)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditAtt(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAttendance} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jam Pulang (Clock-Out)
                </label>
                <input
                  type="time"
                  value={editOutTime}
                  onChange={(e) => setEditOutTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editEligible}
                  onChange={(e) => setEditEligible(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                <span>Sah untuk dihitung gaji harian ({formatCurrencyIDR(editAtt.dailyRateSnapshot)})</span>
              </label>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan HR</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Contoh: Koreksi lupa Clock-Out"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditAtt(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingAtt}
                  className="rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white"
                >
                  {savingAtt ? 'Menyimpan...' : 'Simpan Verifikasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Leave Approval Confirmation Modal */}
      {reviewingLeave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-slate-900">
                {reviewAction === 'Disetujui' ? 'Setujui Pengajuan Cuti' : 'Tolak Pengajuan Cuti'}
              </h3>
              <button
                type="button"
                onClick={() => setReviewingLeave(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReview} className="p-6 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1">
                <p className="font-semibold text-slate-900">
                  {reviewingLeave.employeeName} · {reviewingLeave.leaveType}
                </p>
                <p className="font-mono text-slate-500">
                  {formatDateDDMMMYYYY(reviewingLeave.startDate)} – {formatDateDDMMMYYYY(reviewingLeave.endDate)} ({reviewingLeave.totalDays} hari)
                </p>
                <p className="text-slate-600 pt-1">{reviewingLeave.reason}</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Manajemen (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder="Tambahkan catatan persetujuan atau alasan penolakan..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewingLeave(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingReview}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold text-white ${
                    reviewAction === 'Disetujui'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {savingReview ? 'Memproses...' : `Konfirmasi ${reviewAction}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
