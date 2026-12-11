import React, { useMemo, useState } from 'react';
import { Banknote, CheckCircle2, FileText, Printer, X } from 'lucide-react';
import { savePayrollRecord } from '../../services/hrmService';
import type { AttendanceRecord, Employee, PayrollRecord } from '../../types/hrm';
import {
  formatCurrencyIDR,
  formatDateDDMMMYYYY,
  formatMonthMMMYYYY,
  getCurrentMonthKey,
  getMonthRange,
} from '../../utils/formatters';

interface DailyPayrollManagerProps {
  employees: Employee[];
  attendance: AttendanceRecord[];
  payrollRecords: PayrollRecord[];
}

export const DailyPayrollManager: React.FC<DailyPayrollManagerProps> = ({
  employees,
  attendance,
  payrollRecords,
}) => {
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentMonthKey());
  const { startDate, endDate } = useMemo(() => getMonthRange(selectedMonth), [selectedMonth]);
  const [processingUid, setProcessingUid] = useState<string | null>(null);
  const [slipModal, setSlipModal] = useState<{
    employee: Employee;
    validLogs: AttendanceRecord[];
    incompleteLogs: AttendanceRecord[];
    totalAmount: number;
    status: string;
  } | null>(null);

  const summaryRows = useMemo(() => {
    return employees.map((emp) => {
      const empLogs = attendance.filter(
        (a) => a.uid === emp.uid && a.dateKey >= startDate && a.dateKey <= endDate
      );
      const validLogs = empLogs.filter((a) => a.isEligibleForPay);
      const incompleteLogs = empLogs.filter((a) => !a.isEligibleForPay);
      const totalAmount = validLogs.reduce(
        (sum, log) => sum + (log.dailyRateSnapshot || emp.dailyRate),
        0
      );
      const existingRecord = payrollRecords.find(
        (p) => p.uid === emp.uid && p.periodKey === selectedMonth
      );
      return {
        employee: emp,
        validLogs,
        incompleteLogs,
        validDays: validLogs.length,
        incompleteDays: incompleteLogs.length,
        totalAmount,
        savedStatus: existingRecord?.status || 'Belum Disahkan',
      };
    });
  }, [employees, attendance, payrollRecords, selectedMonth, startDate, endDate]);

  const totals = useMemo(() => {
    return summaryRows.reduce(
      (acc, r) => ({
        validDays: acc.validDays + r.validDays,
        totalAmount: acc.totalAmount + r.totalAmount,
        paidCount: acc.paidCount + (r.savedStatus === 'Dibayar' ? 1 : 0),
      }),
      { validDays: 0, totalAmount: 0, paidCount: 0 }
    );
  }, [summaryRows]);

  const handleSaveStatus = async (
    row: (typeof summaryRows)[number],
    status: 'Diproses' | 'Dibayar'
  ) => {
    setProcessingUid(row.employee.uid);
    try {
      await savePayrollRecord({
        uid: row.employee.uid,
        employeeCode: row.employee.employeeCode,
        employeeName: row.employee.fullName,
        positionTitle: row.employee.positionTitle,
        periodKey: selectedMonth,
        periodStart: startDate,
        periodEnd: endDate,
        validDays: row.validDays,
        incompleteDays: row.incompleteDays,
        dailyRate: row.employee.dailyRate,
        totalAmount: row.totalAmount,
        status,
      });
    } finally {
      setProcessingUid(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Period Filter */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900">
            Payroll Harian Otomatis
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Periode {formatDateDDMMMYYYY(startDate)} s/d {formatDateDDMMMYYYY(endDate)} · Dihitung penuh per hari dengan Clock-In & Clock-Out tercatat.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Periode Bulan:</label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900"
          />
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Total Hari Kerja Sah ({formatMonthMMMYYYY(selectedMonth)})</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-1">
            {totals.validDays} hari
          </p>
        </div>
        <div className="rounded-2xl bg-slate-900 text-white p-4">
          <p className="text-xs text-slate-400">Total Kewajiban Payroll Harian</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-emerald-400 mt-1">
            {formatCurrencyIDR(totals.totalAmount)}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Status Pembayaran</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-emerald-700 mt-1">
            {totals.paidCount} / {summaryRows.length} Dibayar
          </p>
        </div>
      </div>

      {/* Payroll Table */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {summaryRows.length === 0 ? (
          <p className="text-sm text-slate-500 py-10 text-center">
            Belum ada data karyawan untuk dihitung payroll-nya.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Karyawan</th>
                  <th className="py-3 px-4 text-right">Tarif / Hari</th>
                  <th className="py-3 px-4 text-right">Hari Valid (In+Out)</th>
                  <th className="py-3 px-4 text-right">Belum Lengkap</th>
                  <th className="py-3 px-4 text-right">Total Gaji</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {summaryRows.map((row) => (
                  <tr key={row.employee.uid} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{row.employee.fullName}</p>
                      <p className="text-[11px] text-slate-500">
                        {row.employee.employeeCode} · {row.employee.positionTitle}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatCurrencyIDR(row.employee.dailyRate)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-700">
                      {row.validDays} hari
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-600">
                      {row.incompleteDays} hari
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatCurrencyIDR(row.totalAmount)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          row.savedStatus === 'Dibayar'
                            ? 'text-emerald-700'
                            : row.savedStatus === 'Diproses'
                            ? 'text-amber-600'
                            : 'text-slate-400'
                        }`}
                      >
                        {row.savedStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSlipModal({
                              employee: row.employee,
                              validLogs: row.validLogs,
                              incompleteLogs: row.incompleteLogs,
                              totalAmount: row.totalAmount,
                              status: row.savedStatus,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Slip</span>
                        </button>
                        <button
                          type="button"
                          disabled={processingUid === row.employee.uid}
                          onClick={() => handleSaveStatus(row, 'Dibayar')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>{row.savedStatus === 'Dibayar' ? 'Perbarui' : 'Tandai Dibayar'}</span>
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

      {/* Slip Gaji Modal */}
      {slipModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-display font-bold text-slate-900">
                  Slip Rincian Payroll Harian
                </h3>
                <p className="text-xs font-mono text-slate-500">
                  Periode {formatDateDDMMMYYYY(startDate)} – {formatDateDDMMMYYYY(endDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSlipModal(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-slate-900 text-sm">{slipModal.employee.fullName}</p>
                  <p className="text-slate-500 mt-0.5">
                    {slipModal.employee.employeeCode} · {slipModal.employee.positionTitle}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-slate-500">Tarif Harian</p>
                  <p className="font-mono font-bold text-slate-900">
                    {formatCurrencyIDR(slipModal.employee.dailyRate)}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-700 mb-2">
                  Hari Terhitung Sah ({slipModal.validLogs.length} hari)
                </p>
                {slipModal.validLogs.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3">Belum ada kehadiran lengkap pada periode ini.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
                    {slipModal.validLogs.map((l) => (
                      <div key={l.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-mono font-semibold text-slate-900">
                            {formatDateDDMMMYYYY(l.dateKey)}
                          </span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="font-mono text-slate-500">
                            {l.clockInTimeStr}–{l.clockOutTimeStr}
                          </span>
                        </div>
                        <span className="font-mono font-semibold text-emerald-700">
                          {formatCurrencyIDR(l.dailyRateSnapshot || slipModal.employee.dailyRate)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-slate-900 text-white p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-400">Total Diterima ({slipModal.status})</p>
                  <p className="text-xl font-mono font-bold tabular-nums text-emerald-400 mt-0.5">
                    {formatCurrencyIDR(slipModal.totalAmount)}
                  </p>
                </div>
                <CheckCircle2 className="w-6 h-6 text-emerald-400" />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Slip</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSlipModal(null)}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
