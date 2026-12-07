'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlarmClock,
  AlertCircle,
  Camera,
  CheckCircle2,
  Droplets,
  Loader2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { cuteAlarmAudio } from '@/lib/alarmAudio';
import { formatTime12h } from '@/lib/tracker';

interface CuteAlarmRingingModalProps {
  open: boolean;
  alarmTime: string;
  volume: number;
  remainingSeconds: number;
  isTestMode: boolean;
  onVerifiedWaterGlass: () => void;
  onCancelTest?: () => void;
}

interface VerifyResponse {
  result?: {
    isWaterGlass: boolean;
    confidence: number;
    detectedItem: string;
    message: string;
  };
  error?: string;
}

function formatCountdown(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function CuteAlarmRingingModal({
  open,
  alarmTime,
  volume,
  remainingSeconds,
  isTestMode,
  onVerifiedWaterGlass,
  onCancelTest,
}: CuteAlarmRingingModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'rejected' | 'error';
    text: string;
  } | null>(null);
  const [verifiedInfo, setVerifiedInfo] = useState<{
    detectedItem: string;
    message: string;
  } | null>(null);

  const releaseCameraTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    releaseCameraTracks();
    setCameraReady(false);
  }, [releaseCameraTracks]);

  // Start loud alarm sound, screen wake lock, and live rear camera when ringing opens
  useEffect(() => {
    if (!open) {
      cuteAlarmAudio.stop();
      releaseCameraTracks();
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => undefined);
        wakeLockRef.current = null;
      }
      return;
    }

    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setCameraReady(false);
      setVerifiedInfo(null);
      setFeedback(null);
      setCameraError(null);
    });

    cuteAlarmAudio.start(volume);

    // Keep phone screen awake while alarm is ringing
    const navWithWake = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (navWithWake.wakeLock) {
      navWithWake.wakeLock
        .request('screen')
        .then((lock) => {
          if (cancelled) {
            void lock.release().catch(() => undefined);
          } else {
            wakeLockRef.current = lock;
          }
        })
        .catch(() => undefined);
    }

    // Open rear camera automatically
    const startCamera = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (!cancelled) {
          setCameraError('Live camera unavailable — use Take Photo below.');
        }
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1080 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
          setCameraReady(true);
        }
      } catch {
        if (!cancelled) {
          setCameraError('Camera permission needed — tap Take Photo below.');
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      cuteAlarmAudio.stop();
      releaseCameraTracks();
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => undefined);
        wakeLockRef.current = null;
      }
    };
  }, [open, volume, releaseCameraTracks]);

  const verifyBase64Photo = useCallback(
    async (imageBase64: string, mimeType: string) => {
      setVerifying(true);
      setFeedback(null);
      try {
        const res = await fetch('/api/verify-water-glass', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64, mimeType }),
        });
        const data = (await res.json()) as VerifyResponse;

        if (!res.ok || data.error || !data.result) {
          setFeedback({
            type: 'error',
            text: data.error || 'Could not verify photo. Please snap your water glass again.',
          });
          return;
        }

        if (data.result.isWaterGlass) {
          // SUCCESS! Stop loud alarm immediately!
          cuteAlarmAudio.stop();
          stopCamera();
          setVerifiedInfo({
            detectedItem: data.result.detectedItem,
            message: data.result.message,
          });
        } else {
          // REJECTED! Keep ringing until they actually show a glass of water
          cuteAlarmAudio.start(volume);
          setFeedback({
            type: 'rejected',
            text: `Saw "${data.result.detectedItem}". Snap a real glass of water to stop the alarm!`,
          });
        }
      } catch {
        setFeedback({
          type: 'error',
          text: 'Network hiccup while verifying. Please snap your glass of water again.',
        });
      } finally {
        setVerifying(false);
      }
    },
    [stopCamera, volume]
  );

  const handleCaptureFrame = useCallback(() => {
    // Re-ensure loud audio on user gesture
    cuteAlarmAudio.start(volume);

    const video = videoRef.current;
    if (!video || !cameraReady || video.videoWidth === 0) {
      fileInputRef.current?.click();
      return;
    }

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      fileInputRef.current?.click();
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    void verifyBase64Photo(dataUrl, 'image/jpeg');
  }, [cameraReady, verifyBase64Photo, volume]);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        if (result) {
          void verifyBase64Photo(result, file.type || 'image/jpeg');
        }
      };
      reader.readAsDataURL(file);
    },
    [verifyBase64Photo]
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label="Cute Alarm Ringing"
          className="fixed inset-0 z-[120] bg-[#09090B] text-white flex flex-col justify-between overflow-hidden"
        >
          {/* Top Alarm Header — NO Stop/Close button on real alarm */}
          <div className="relative z-20 px-4 pt-5 pb-3 flex items-center justify-between gap-3 bg-gradient-to-b from-black/85 via-black/55 to-transparent">
            <div className="flex items-center gap-2.5 min-w-0">
              <motion.span
                animate={verifiedInfo ? {} : { rotate: [-12, 12, -12] }}
                transition={{ repeat: Infinity, duration: 0.45 }}
                className="w-10 h-10 rounded-full bg-amber-500 text-black flex items-center justify-center shrink-0 shadow-lg"
              >
                <AlarmClock className="w-5 h-5 stroke-[2.5]" />
              </motion.span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  {isTestMode ? 'Cute Alarm · Test Ring' : 'Cute Alarm Ringing'}
                </p>
                <p className="text-[18px] font-extrabold font-mono-num leading-tight">
                  {formatTime12h(alarmTime)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!verifiedInfo && (
                <button
                  type="button"
                  onClick={() => cuteAlarmAudio.start(volume)}
                  aria-label="Boost alarm volume"
                  className="min-h-[38px] px-3 rounded-full bg-white/12 backdrop-blur-md border border-white/15 text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4 text-amber-400" />
                  <span className="font-mono-num">{formatCountdown(remainingSeconds)}</span>
                </button>
              )}

              {/* Only allow closing early in Test Mode; real alarm CANNOT be stopped without water glass photo */}
              {isTestMode && !verifiedInfo && onCancelTest && (
                <button
                  type="button"
                  onClick={() => {
                    cuteAlarmAudio.stop();
                    stopCamera();
                    onCancelTest();
                  }}
                  aria-label="Stop test ring"
                  className="w-10 h-10 rounded-full bg-white/12 backdrop-blur-md border border-white/15 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Center Camera Viewfinder or Verified Celebration */}
          {verifiedInfo ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 text-center space-y-5">
              <motion.div
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="w-20 h-20 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center"
              >
                <CheckCircle2 className="w-10 h-10 text-emerald-400" />
              </motion.div>
              <div className="space-y-2 max-w-sm">
                <p className="text-[12px] font-bold uppercase tracking-wider text-emerald-400">
                  {verifiedInfo.detectedItem} Verified
                </p>
                <h2 className="text-[26px] font-extrabold tracking-tight leading-tight">
                  Good morning! Alarm stopped.
                </h2>
                <p className="text-[14px] text-zinc-300 leading-relaxed">
                  {verifiedInfo.message}
                </p>
              </div>
              <button
                type="button"
                onClick={onVerifiedWaterGlass}
                className="w-full max-w-xs min-h-[52px] rounded-2xl bg-white text-black font-extrabold text-[15px] active:scale-[0.98] transition-transform cursor-pointer shadow-lg"
              >
                Start My Morning
              </button>
            </div>
          ) : (
            <>
              {/* Live Camera Feed */}
              <div className="relative flex-1 flex items-center justify-center overflow-hidden mx-4 my-2 rounded-[28px] bg-zinc-900 border border-white/10">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`w-full h-full object-cover ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
                />

                {!cameraReady && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center gap-3">
                    <span className="w-14 h-14 rounded-full bg-white/10 flex items-center justify-center">
                      <Droplets className="w-7 h-7 text-sky-400" />
                    </span>
                    <p className="text-[14px] font-semibold text-zinc-300 max-w-xs">
                      {cameraError || 'Opening camera for your morning glass of water...'}
                    </p>
                  </div>
                )}

                {/* Crisp Scanner Reticle */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
                  <div className="relative w-60 h-60 sm:w-68 sm:h-68">
                    <span className="absolute top-0 left-0 w-9 h-9 border-t-[3.5px] border-l-[3.5px] border-white rounded-tl-2xl" />
                    <span className="absolute top-0 right-0 w-9 h-9 border-t-[3.5px] border-r-[3.5px] border-white rounded-tr-2xl" />
                    <span className="absolute bottom-0 left-0 w-9 h-9 border-b-[3.5px] border-l-[3.5px] border-white rounded-bl-2xl" />
                    <span className="absolute bottom-0 right-0 w-9 h-9 border-b-[3.5px] border-r-[3.5px] border-white rounded-br-2xl" />
                    {verifying && <div className="scan-beam" />}
                  </div>
                </div>

                {/* Status Chip inside Viewfinder */}
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 flex items-center gap-2 whitespace-nowrap">
                  <Droplets className="w-3.5 h-3.5 text-sky-400" />
                  <span className="text-[12px] font-bold">
                    {verifying ? 'Verifying water glass...' : 'Point at your glass of water'}
                  </span>
                </div>
              </div>

              {/* Bottom Action Dock */}
              <div className="relative z-20 px-5 pt-2 pb-7 space-y-3 bg-gradient-to-t from-black via-black/95 to-transparent">
                {feedback && (
                  <div
                    role="alert"
                    className="rounded-2xl bg-red-500/18 border border-red-400/35 px-3.5 py-2.5 flex items-start gap-2 text-[12.5px] text-red-200 font-medium"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                    <span>{feedback.text}</span>
                  </div>
                )}

                <div className="text-center space-y-0.5">
                  <p className="text-[14.5px] font-extrabold">
                    Snap a photo of your water glass to stop
                  </p>
                  <p className="text-[12px] text-zinc-400">
                    No snooze · Auto-stops in{' '}
                    <span className="font-mono-num font-bold text-amber-400">
                      {formatCountdown(remainingSeconds)}
                    </span>{' '}
                    (miss 1× = ½ streak · 2× = 0)
                  </p>
                </div>

                <div className="flex items-center gap-2.5 max-w-md mx-auto">
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={handleCaptureFrame}
                    className="flex-1 min-h-[54px] px-5 rounded-2xl bg-white text-black font-extrabold text-[15px] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-65 cursor-pointer shadow-lg"
                  >
                    {verifying ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Checking Water Glass...</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-5 h-5" />
                        <span>Snap Glass of Water</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Take or upload water glass photo"
                    className="w-[54px] h-[54px] rounded-2xl bg-white/12 backdrop-blur-md border border-white/15 flex items-center justify-center shrink-0 active:scale-95 transition-transform disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="w-5 h-5 text-white" />
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileChange}
                  className="hidden"
                  aria-label="Capture water glass photo"
                />
              </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
