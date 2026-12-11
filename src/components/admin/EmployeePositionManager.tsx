import React, { useState } from 'react';
import {
  Briefcase,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  createEmployeeWithESS,
  deleteEmployee,
  deletePosition,
  savePosition,
  seedDefaultPositions,
  updateEmployeeAdmin,
  updateEmployeePasswordAdmin,
} from '../../services/hrmService';
import type { Employee, Position } from '../../types/hrm';
import { formatCurrencyIDR, formatDateDDMMMYYYY, getTodayDateKey } from '../../utils/formatters';

interface EmployeePositionManagerProps {
  employees: Employee[];
  positions: Position[];
}

export const EmployeePositionManager: React.FC<EmployeePositionManagerProps> = ({
  employees,
  positions,
}) => {
  const [subTab, setSubTab] = useState<'employees' | 'positions'>('employees');
  const [searchTerm, setSearchTerm] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Employee Modal State
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [empCode, setEmpCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [positionId, setPositionId] = useState('');
  const [dailyRate, setDailyRate] = useState('');
  const [joinDate, setJoinDate] = useState(() => getTodayDateKey());
  const [annualLeaveQuota, setAnnualLeaveQuota] = useState('12');
  const [essEnabled, setEssEnabled] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [savingEmp, setSavingEmp] = useState(false);

  // Position Modal State
  const [posModalOpen, setPosModalOpen] = useState(false);
  const [editingPos, setEditingPos] = useState<Position | null>(null);
  const [posTitle, setPosTitle] = useState('');
  const [posDept, setPosDept] = useState('');
  const [posRate, setPosRate] = useState('');
  const [posDesc, setPosDesc] = useState('');
  const [savingPos, setSavingPos] = useState(false);

  const filteredEmployees = employees.filter((e) => {
    const q = searchTerm.toLowerCase();
    return (
      e.fullName.toLowerCase().includes(q) ||
      e.employeeCode.toLowerCase().includes(q) ||
      e.email.toLowerCase().includes(q) ||
      e.positionTitle.toLowerCase().includes(q)
    );
  });

  const openCreateEmployee = () => {
    setFeedback(null);
    setEditingEmp(null);
    setEmpCode(`EMP-${String(employees.length + 1).padStart(3, '0')}`);
    setFullName('');
    setEmail('');
    setPassword('');
    setPhone('');
    setAddress('');
    const firstPos = positions[0];
    setPositionId(firstPos?.id || '');
    setDailyRate(firstPos ? String(firstPos.dailyRate) : '150000');
    setJoinDate(getTodayDateKey());
    setAnnualLeaveQuota('12');
    setEssEnabled(true);
    setIsActive(true);
    setEmpModalOpen(true);
  };

  const openEditEmployee = (emp: Employee) => {
    setFeedback(null);
    setEditingEmp(emp);
    setEmpCode(emp.employeeCode);
    setFullName(emp.fullName);
    setEmail(emp.email);
    setPassword('');
    setPhone(emp.phone);
    setAddress(emp.address);
    setPositionId(emp.positionId);
    setDailyRate(String(emp.dailyRate));
    setJoinDate(emp.joinDate);
    setAnnualLeaveQuota(String(emp.annualLeaveQuota));
    setEssEnabled(emp.essEnabled);
    setIsActive(emp.isActive);
    setEmpModalOpen(true);
  };

  const handlePositionSelect = (id: string) => {
    setPositionId(id);
    const matched = positions.find((p) => p.id === id);
    if (matched) {
      setDailyRate(String(matched.dailyRate));
    }
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const selectedPos = positions.find((p) => p.id === positionId);
    if (!selectedPos) {
      setFeedback({ type: 'error', text: 'Pilih jabatan terlebih dahulu (tambahkan jabatan jika kosong).' });
      return;
    }

    setSavingEmp(true);
    try {
      if (editingEmp) {
        await updateEmployeeAdmin(editingEmp.uid, {
          employeeCode: empCode,
          fullName,
          email,
          phone,
          address,
          position: selectedPos,
          dailyRate: Number(dailyRate) || 0,
          joinDate,
          isActive,
          essEnabled,
          annualLeaveQuota: Number(annualLeaveQuota) || 12,
        });
        if (password.trim()) {
          if (password.trim().length < 6) {
            setFeedback({ type: 'error', text: 'Password baru ESS minimal 6 karakter.' });
            setSavingEmp(false);
            return;
          }
          await updateEmployeePasswordAdmin(editingEmp.uid, password.trim());
        }
        setFeedback({
          type: 'success',
          text: password.trim()
            ? `Data karyawan & password ESS ${fullName} berhasil diperbarui.`
            : `Data karyawan ${fullName} berhasil diperbarui.`,
        });
      } else {
        if (password.length < 6) {
          setFeedback({ type: 'error', text: 'Password akun ESS minimal 6 karakter.' });
          setSavingEmp(false);
          return;
        }
        await createEmployeeWithESS({
          employeeCode: empCode,
          fullName,
          email,
          password,
          phone,
          address,
          position: selectedPos,
          dailyRate: Number(dailyRate) || 0,
          joinDate,
          annualLeaveQuota: Number(annualLeaveQuota) || 12,
          essEnabled,
        });
        setFeedback({
          type: 'success',
          text: `Karyawan ${fullName} dan akun login ESS (${email}) berhasil dibuat.`,
        });
      }
      setEmpModalOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan data karyawan.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setSavingEmp(false);
    }
  };

  const handleDeleteEmployee = async (emp: Employee) => {
    setFeedback(null);
    try {
      await deleteEmployee(emp.uid);
      setFeedback({ type: 'success', text: `Data karyawan ${emp.fullName} dihapus.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus karyawan.',
      });
    }
  };

  // Position Handlers
  const openCreatePosition = () => {
    setEditingPos(null);
    setPosTitle('');
    setPosDept('');
    setPosRate('175000');
    setPosDesc('');
    setPosModalOpen(true);
  };

  const openEditPosition = (pos: Position) => {
    setEditingPos(pos);
    setPosTitle(pos.title);
    setPosDept(pos.department);
    setPosRate(String(pos.dailyRate));
    setPosDesc(pos.description);
    setPosModalOpen(true);
  };

  const handleSavePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPos(true);
    setFeedback(null);
    try {
      await savePosition({
        id: editingPos?.id,
        title: posTitle,
        department: posDept,
        dailyRate: Number(posRate) || 0,
        description: posDesc,
      });
      setPosModalOpen(false);
      setFeedback({ type: 'success', text: `Jabatan ${posTitle} berhasil disimpan.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan jabatan.',
      });
    } finally {
      setSavingPos(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setSubTab('employees')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'employees'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Karyawan & Akun ESS ({employees.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('positions')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'positions'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Master Jabatan ({positions.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {positions.length === 0 && (
            <button
              type="button"
              onClick={seedDefaultPositions}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Muat Contoh Jabatan
            </button>
          )}
          {subTab === 'employees' ? (
            <button
              type="button"
              disabled={positions.length === 0}
              onClick={openCreateEmployee}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tambah Karyawan & Akun ESS</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={openCreatePosition}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Jabatan</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl p-4 text-xs flex items-start gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
              : 'bg-red-50 border border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* EMPLOYEES TABLE */}
      {subTab === 'employees' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative max-w-xs w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari nama, NIP, email, jabatan..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <p className="text-xs text-slate-500">
              {positions.length === 0
                ? 'Tambahkan minimal 1 Master Jabatan sebelum mendaftarkan karyawan.'
                : `${filteredEmployees.length} karyawan terdaftar`}
            </p>
          </div>

          {filteredEmployees.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">Belum ada data karyawan</p>
              <p className="text-xs text-slate-500">
                Buat jabatan terlebih dahulu lalu tambahkan karyawan beserta email & password login PWA ESS-nya.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">NIP</th>
                    <th className="py-3 px-4">Nama & Email Login ESS</th>
                    <th className="py-3 px-4">Jabatan</th>
                    <th className="py-3 px-4 text-right">Gaji Harian</th>
                    <th className="py-3 px-4">Tgl Masuk</th>
                    <th className="py-3 px-4">Akses ESS</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredEmployees.map((emp) => (
                    <tr key={emp.uid} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        {emp.employeeCode}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{emp.fullName}</p>
                        <p className="font-mono text-[11px] text-slate-500">{emp.email}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-slate-900 font-medium">{emp.positionTitle}</p>
                        <p className="text-[11px] text-slate-500">{emp.department}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700 whitespace-nowrap">
                        {formatCurrencyIDR(emp.dailyRate)}/hari
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateDDMMMYYYY(emp.joinDate)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            emp.isActive && emp.essEnabled ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {emp.isActive && emp.essEnabled ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditEmployee(emp)}
                            title="Edit Karyawan & Pengaturan ESS"
                            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditEmployee(emp)}
                            title="Atur Email & Password ESS"
                            className="p-2 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEmployee(emp)}
                            title="Hapus Karyawan"
                            className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

      {/* POSITIONS TABLE */}
      {subTab === 'positions' && (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          {positions.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">Belum ada Master Jabatan</p>
              <p className="text-xs text-slate-500">
                Tambahkan jabatan dan tarif gaji harian default atau klik Muat Contoh Jabatan.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">Nama Jabatan</th>
                    <th className="py-3 px-4">Departemen</th>
                    <th className="py-3 px-4 text-right">Tarif Gaji Harian</th>
                    <th className="py-3 px-4">Deskripsi</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {positions.map((pos) => (
                    <tr key={pos.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-semibold text-slate-900">{pos.title}</td>
                      <td className="py-3 px-4 text-slate-600">{pos.department}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700 whitespace-nowrap">
                        {formatCurrencyIDR(pos.dailyRate)}/hari
                      </td>
                      <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                        {pos.description || '-'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditPosition(pos)}
                            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePosition(pos.id)}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

      {/* MODAL: CREATE / EDIT EMPLOYEE & ESS ACCOUNT */}
      {empModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-3xl bg-white border border-slate-200 shadow-2xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-display font-bold text-slate-900">
                  {editingEmp ? 'Edit Karyawan & Pengaturan ESS' : 'Tambah Karyawan & Akun Login ESS'}
                </h3>
                <p className="text-xs text-slate-500">
                  Karyawan menggunakan email & password ini untuk login di Mobile PWA.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmpModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEmployee} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">NIP / Kode Karyawan</label>
                  <input
                    type="text"
                    required
                    value={empCode}
                    onChange={(e) => setEmpCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* ESS Login Credentials Section */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                <p className="text-xs font-bold text-emerald-900">
                  Pengaturan Login Karyawan (ESS Mobile PWA)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Email Login ESS</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="hegardemo@perusahaan.co.id"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-mono focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {editingEmp ? 'Ubah Password ESS (Opsional)' : 'Password Awal ESS'}
                    </label>
                    <div className="relative">
                      <input
                        type={showPass ? 'text' : 'password'}
                        required={!editingEmp}
                        minLength={editingEmp ? undefined : 6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={editingEmp ? 'Kosongkan jika tetap' : 'Min. 6 karakter'}
                        className="w-full rounded-xl border border-slate-200 bg-white pl-3 pr-9 py-2.5 text-xs font-mono focus:border-emerald-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((p) => !p)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={essEnabled}
                      onChange={(e) => setEssEnabled(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                    />
                    <span>Izinkan Login Mobile PWA (ESS)</span>
                  </label>

                  {editingEmp && (
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isActive}
                        onChange={(e) => setIsActive(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                      />
                      <span>Status Karyawan Aktif</span>
                    </label>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jabatan</label>
                  <select
                    required
                    value={positionId}
                    onChange={(e) => handlePositionSelect(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none"
                  >
                    <option value="">-- Pilih Jabatan --</option>
                    {positions.map((pos) => (
                      <option key={pos.id} value={pos.id}>
                        {pos.title} ({pos.department})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Gaji Harian (Rp / hari)</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={dailyRate}
                    onChange={(e) => setDailyRate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Masuk</label>
                  <input
                    type="date"
                    required
                    value={joinDate}
                    onChange={(e) => setJoinDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                  <p className="text-[11px] font-mono text-slate-500 mt-1">
                    {formatDateDDMMMYYYY(joinDate)}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jatah Cuti/Thn</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={annualLeaveQuota}
                    onChange={(e) => setAnnualLeaveQuota(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">No. Telepon</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono focus:bg-white focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Alamat domisili karyawan"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEmpModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEmp}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {savingEmp ? 'Menyimpan...' : editingEmp ? 'Simpan Perubahan' : 'Daftarkan Karyawan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT POSITION */}
      {posModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-slate-900">
                {editingPos ? 'Edit Jabatan' : 'Tambah Jabatan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setPosModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePosition} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Jabatan</label>
                <input
                  type="text"
                  required
                  value={posTitle}
                  onChange={(e) => setPosTitle(e.target.value)}
                  placeholder="Contoh: Analis Keuangan"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Departemen</label>
                <input
                  type="text"
                  required
                  value={posDept}
                  onChange={(e) => setPosDept(e.target.value)}
                  placeholder="Contoh: Keuangan"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tarif Gaji Harian Default (Rp)</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={posRate}
                  onChange={(e) => setPosRate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono focus:bg-white focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deskripsi</label>
                <textarea
                  rows={2}
                  value={posDesc}
                  onChange={(e) => setPosDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPosModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingPos}
                  className="rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-2.5 text-xs font-semibold text-white"
                >
                  {savingPos ? 'Menyimpan...' : 'Simpan Jabatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
