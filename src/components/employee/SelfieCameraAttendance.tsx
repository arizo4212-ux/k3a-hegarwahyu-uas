import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type { AttendanceRecord, Employee, WorkSchedule } from '../../types/hrm';
import {
  evaluateShiftStatus,
  formatDateDDMMMYYYY,
  formatTimeHHmm,
  isWorkingDayToday,
} from '../../utils/formatters';

interface SelfieCameraAttendanceProps {
  employee: Employee;
  schedule: WorkSchedule;
  todayRecord: AttendanceRecord | undefined;
  onClockIn: (imageDataUrl: string) => Promise<void>;
  onClockOut: (record: AttendanceRecord, imageDataUrl: string) => Promise<void>;
}

export const SelfieCameraAttendance: React.FC<SelfieCameraAttendanceProps> = ({
  employee,
  schedule,
  todayRecord,
  onClockIn,
  onClockOut,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [nowTime, setNowTime] = useState(() => new Date());

  const hasCompletedToday = Boolean(todayRecord && todayRecord.clockOutTimeStr);
  const isClockOutMode = Boolean(todayRecord && !todayRecord.clockOutTimeStr);

  useEffect(() => {
    mountedRef.current = true;
    const timer = setInterval(() => setNowTime(new Date()), 1000);
    return () => {
      mountedRef.current = false;
      clearInterval(timer);
    };
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (mountedRef.current) {
      setCameraReady(false);
    }
  }, []);

  const attachAndPlayStream = useCallback(async (stream: MediaStream) => {
    const video = videoRef.current;
    if (!video) return false;

    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }

    try {
      await video.play();
      if (mountedRef.current) {
        setCameraReady(true);
        setCameraError(null);
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  const startCamera = useCallback(async () => {
    if (!mountedRef.current) return;
    setCameraError(null);

    // If an active live stream already exists, just re-attach & resume it
    const existingStream = streamRef.current;
    const hasLiveTrack =
      existingStream &&
      existingStream.getVideoTracks().some((track) => track.readyState === 'live');

    if (hasLiveTrack && existingStream) {
      const ok = await attachAndPlayStream(existingStream);
      if (ok) return;
    }

    stopCamera();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (mountedRef.current) {
        setCameraError(
          'Browser tidak mendukung akses kamera langsung. Gunakan tombol ambil foto kamera di bawah.'
        );
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });

      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const played = await attachAndPlayStream(stream);
      if (!played && mountedRef.current) {
        setCameraError('Pratinjau kamera gagal diputar. Ketuk Aktifkan Kamera Lagi.');
      }
    } catch {
      if (mountedRef.current) {
        setCameraError(
          'Izin kamera ditolak atau kamera tidak terdeteksi. Izinkan akses kamera atau ambil foto lewat tombol kamera.'
        );
      }
    }
  }, [attachAndPlayStream, stopCamera]);

  // Keep camera active for both Clock-In AND Clock-Out (Pulang)
  useEffect(() => {
    if (!hasCompletedToday) {
      void startCamera();
    } else {
      stopCamera();
    }
  }, [hasCompletedToday, isClockOutMode, startCamera, stopCamera]);

  // Clean up hardware camera only when leaving the attendance screen
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Ensure stream stays attached when returning to tab / after preview clears
  useEffect(() => {
    if (!hasCompletedToday && !capturedPreview && streamRef.current && videoRef.current) {
      const hasLiveTrack = streamRef.current
        .getVideoTracks()
        .some((track) => track.readyState === 'live');
      if (hasLiveTrack) {
        void attachAndPlayStream(streamRef.current);
      } else {
        void startCamera();
      }
    }
  }, [hasCompletedToday, capturedPreview, attachAndPlayStream, startCamera]);

  const captureFromVideo = (): string | null => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return null;

    const targetSize = 360;
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const minDim = Math.min(video.videoWidth, video.videoHeight);
    const sx = (video.videoWidth - minDim) / 2;
    const sy = (video.videoHeight - minDim) / 2;

    // Mirror horizontally for natural front-selfie preview
    ctx.translate(targetSize, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, minDim, minDim, 0, 0, targetSize, targetSize);

    return canvas.toDataURL('image/jpeg', 0.68);
  };

  const compressFileImage = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Format gambar tidak valid.'));
        img.onload = () => {
          const targetSize = 360;
          const canvas = document.createElement('canvas');
          canvas.width = targetSize;
          canvas.height = targetSize;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('Canvas tidak tersedia.'));
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, targetSize, targetSize);
          resolve(canvas.toDataURL('image/jpeg', 0.68));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });

  const executeAttendanceSubmit = async (imageDataUrl: string) => {
    setActionMsg(null);
    setSubmitting(true);
    setCapturedPreview(imageDataUrl);
    try {
      if (!todayRecord) {
        await onClockIn(imageDataUrl);
        setActionMsg({
          type: 'success',
          text: `Clock-In selfie berhasil dicatat pada pukul ${formatTimeHHmm(new Date())}. Kamera siap untuk Clock-Out saat pulang.`,
        });
      } else if (!todayRecord.clockOutTimeStr) {
        await onClockOut(todayRecord, imageDataUrl);
        setActionMsg({
          type: 'success',
          text: `Clock-Out selfie berhasil dicatat pada pukul ${formatTimeHHmm(new Date())}. Gaji harian Anda sah untuk hari ini.`,
        });
      }
      setCapturedPreview(null);
    } catch (err) {
      setCapturedPreview(null);
      setActionMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan presensi selfie.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Single-tap: Take selfie AND submit Clock-In / Clock-Out simultaneously!
  const handleOneTapSelfieAttendance = async () => {
    if (submitting || hasCompletedToday) return;
    const frame = captureFromVideo();
    if (!frame) {
      setCameraError('Kamera belum siap. Ketuk Aktifkan Kamera Lagi atau unggah foto selfie.');
      void startCamera();
      return;
    }
    await executeAttendanceSubmit(frame);
  };

  const handleFallbackFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressFileImage(file);
      await executeAttendanceSubmit(compressed);
    } catch (err) {
      setActionMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memproses foto selfie.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const currentTimeStr = formatTimeHHmm(nowTime);
  const predictedShift = evaluateShiftStatus(currentTimeStr, schedule);
  const workDayInfo = isWorkingDayToday(nowTime, schedule);

  return (
    <div className="rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-xs">
      {/* Top Status Strip */}
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {formatDateDDMMMYYYY(nowTime)} · Shift {schedule.clockInTime} – {schedule.clockOutTime}
          </p>
          <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 mt-0.5">
            {nowTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </p>
        </div>

        <div className="text-right">
          {!todayRecord ? (
            <span
              className={`inline-block text-xs font-semibold ${
                predictedShift.shiftStatus === 'Tepat Waktu' ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {predictedShift.shiftStatus}
              {predictedShift.lateMinutes > 0 ? ` (+${predictedShift.lateMinutes} mnt)` : ''}
            </span>
          ) : !todayRecord.clockOutTimeStr ? (
            <span className="text-xs font-semibold text-emerald-700">
              Masuk: {todayRecord.clockInTimeStr}
            </span>
          ) : (
            <span className="text-xs font-semibold text-emerald-700">
              Lengkap · Valid Payroll
            </span>
          )}
          <p className="text-[11px] text-slate-400 mt-0.5">
            {workDayInfo.isWorkDay ? 'Hari Kerja Aktif' : workDayInfo.reason}
          </p>
        </div>
      </div>

      {/* Camera Viewport or Completed State */}
      <div className="p-5 space-y-4">
        {hasCompletedToday && todayRecord ? (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <h3 className="text-base font-display font-bold text-slate-900">
              Presensi Hari Ini Lengkap
            </h3>
            <p className="text-xs text-slate-600">
              Clock-In <span className="font-mono font-semibold">{todayRecord.clockInTimeStr}</span> · Clock-Out{' '}
              <span className="font-mono font-semibold">{todayRecord.clockOutTimeStr}</span>
            </p>
            <p className="text-xs font-semibold text-emerald-700">
              Status: {todayRecord.shiftStatus} · Gaji harian telah tercatat sah
            </p>
          </div>
        ) : (
          <>
            {/* Live Camera Frame (video always mounted so stream survives Clock-In -> Clock-Out transition) */}
            <div className="relative aspect-square max-w-[320px] mx-auto rounded-3xl overflow-hidden bg-slate-900 border border-slate-200">
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted
                className="w-full h-full object-cover -scale-x-100"
              />

              {capturedPreview && (
                <img
                  src={capturedPreview}
                  alt="Pratinjau selfie"
                  className="absolute inset-0 w-full h-full object-cover z-10"
                />
              )}

              {!cameraReady && !capturedPreview && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-5 text-center bg-slate-900/90 text-white">
                  <Camera className="w-8 h-8 text-emerald-400 mb-2" />
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {cameraError ||
                      (isClockOutMode
                        ? 'Mengaktifkan kamera depan untuk Clock-Out...'
                        : 'Mengaktifkan kamera depan...')}
                  </p>
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-2 text-xs font-semibold text-white transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Aktifkan Kamera Lagi</span>
                  </button>
                </div>
              )}

              {/* Subtle Face Framing Guide & Active Mode Indicator */}
              {cameraReady && !capturedPreview && (
                <>
                  <div className="pointer-events-none absolute inset-4 rounded-full border-2 border-dashed border-white/40" />
                  <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950/70 backdrop-blur-xs px-2.5 py-1 text-[10px] font-semibold text-white">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>
                        {isClockOutMode ? 'Kamera Siap · Clock-Out (Pulang)' : 'Kamera Siap · Clock-In (Masuk)'}
                      </span>
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Action Message */}
            {actionMsg && (
              <div
                className={`rounded-2xl p-3.5 text-xs flex items-start gap-2.5 ${
                  actionMsg.type === 'success'
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border border-red-200 text-red-800'
                }`}
              >
                {actionMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <span>{actionMsg.text}</span>
              </div>
            )}

            {/* Simultaneous Selfie + Clock-In / Clock-Out Button */}
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={submitting || !cameraReady}
                onClick={handleOneTapSelfieAttendance}
                className={`w-full rounded-2xl py-4 px-5 text-sm font-display font-bold text-white flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] min-h-[52px] disabled:opacity-50 ${
                  isClockOutMode
                    ? 'bg-slate-900 hover:bg-slate-800'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {isClockOutMode ? <LogOut className="w-5 h-5" /> : <LogIn className="w-5 h-5" />}
                <span>
                  {submitting
                    ? 'Menyimpan Selfie & Presensi...'
                    : isClockOutMode
                    ? 'Foto Selfie & Pulang (Clock-Out)'
                    : 'Foto Selfie & Masuk (Clock-In)'}
                </span>
              </button>

              {/* Fallback native camera capture for restricted browsers */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="user"
                onChange={handleFallbackFileChange}
                className="hidden"
              />
              {cameraError && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-2 min-h-[44px]"
                >
                  <Upload className="w-4 h-4 text-emerald-600" />
                  <span>
                    {isClockOutMode
                      ? 'Ambil Foto Kamera & Clock-Out'
                      : 'Ambil Foto Kamera & Clock-In'}
                  </span>
                </button>
              )}

              <p className="text-[11px] text-center text-slate-400 flex items-center justify-center gap-1.5">
                <Clock className="w-3 h-3" />
                <span>
                  {employee.fullName} · Foto selfie otomatis diambil saat tombol ditekan
                </span>
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
