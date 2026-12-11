import React, { useEffect, useState } from 'react';
import { Camera, Clock, X } from 'lucide-react';
import { getAttendancePhoto } from '../services/hrmService';
import type { AttendancePhoto, AttendanceRecord } from '../types/hrm';
import { formatDateDDMMMYYYY } from '../utils/formatters';

interface SelfiePreviewModalProps {
  record: AttendanceRecord | null;
  onClose: () => void;
}

export const SelfiePreviewModal: React.FC<SelfiePreviewModalProps> = ({ record, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [inPhoto, setInPhoto] = useState<AttendancePhoto | null>(null);
  const [outPhoto, setOutPhoto] = useState<AttendancePhoto | null>(null);

  useEffect(() => {
    if (!record) return;
    let active = true;
    setLoading(true);
    setInPhoto(null);
    setOutPhoto(null);

    Promise.all([
      record.clockInPhotoId ? getAttendancePhoto(record.clockInPhotoId) : Promise.resolve(null),
      record.clockOutPhotoId ? getAttendancePhoto(record.clockOutPhotoId) : Promise.resolve(null),
    ])
      .then(([pIn, pOut]) => {
        if (!active) return;
        setInPhoto(pIn);
        setOutPhoto(pOut);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [record]);

  if (!record) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-display font-bold text-slate-900">
              Bukti Foto Selfie Presensi
            </h3>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {record.employeeName} · {formatDateDDMMMYYYY(record.dateKey)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Tutup pratinjau selfie"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="aspect-square rounded-2xl bg-slate-100 animate-pulse" />
              <div className="aspect-square rounded-2xl bg-slate-100 animate-pulse" />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Clock-In Photo */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden">
                <div className="aspect-square bg-slate-200 flex items-center justify-center relative overflow-hidden">
                  {inPhoto?.imageDataUrl ? (
                    <img
                      src={inPhoto.imageDataUrl}
                      alt={`Selfie Clock-In ${record.employeeName}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center p-4 text-slate-400">
                      <Camera className="w-7 h-7 mx-auto mb-1" />
                      <span className="text-xs">Foto tidak tersedia</span>
                    </div>
                  )}
                </div>
                <div className="p-3 bg-white border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-700">Clock-In (Masuk)</span>
                  <span className="font-mono tabular-nums text-slate-700 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {record.clockInTimeStr}
                  </span>
                </div>
              </div>

              {/* Clock-Out Photo */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden">
                <div className="aspect-square bg-slate-200 flex items-center justify-center relative overflow-hidden">
                  {outPhoto?.imageDataUrl ? (
                    <img
                      src={outPhoto.imageDataUrl}
                      alt={`Selfie Clock-Out ${record.employeeName}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center p-4 text-slate-400">
                      <Camera className="w-7 h-7 mx-auto mb-1" />
                      <span className="text-xs">
                        {record.clockOutTimeStr ? 'Foto tidak tersedia' : 'Belum Clock-Out'}
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-3 bg-white border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Clock-Out (Pulang)</span>
                  <span className="font-mono tabular-nums text-slate-700 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {record.clockOutTimeStr || '--:--'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
