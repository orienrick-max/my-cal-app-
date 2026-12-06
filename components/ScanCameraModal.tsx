'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Camera,
  Flame,
  Image as ImageIcon,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import type { ScannedFoodResult, ScannedIngredient } from '@/lib/types';
import {
  SAMPLE_DISHES,
  formatNumber,
  formatTime12h,
  getCurrentTime24,
  inferMealSlotFromTime,
  scaleNutrition,
} from '@/lib/tracker';

interface ScanCameraModalProps {
  open: boolean;
  onClose: () => void;
  onLogScannedMeal: (payload: {
    name: string;
    slot: string;
    time: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }) => void;
}

const PORTIONS: Array<{ label: string; value: number }> = [
  { label: '½', value: 0.5 },
  { label: '1', value: 1 },
  { label: '1½', value: 1.5 },
  { label: '2', value: 2 },
];

async function imageUrlToBase64(
  url: string
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => reject(new Error('Could not load dish image.'));
    img.onload = () => {
      const maxDim = 512;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      resolve({ dataUrl, base64: dataUrl.split(',')[1] || '', mimeType: 'image/jpeg' });
    };
    img.src = url;
  });
}

async function fileToCompressedBase64(
  file: File
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      const img = new window.Image();
      img.onerror = () => {
        const base64 = rawUrl.includes(',') ? rawUrl.split(',')[1] : rawUrl;
        resolve({ dataUrl: rawUrl, base64, mimeType: file.type || 'image/jpeg' });
      };
      img.onload = () => {
        const maxDim = 512;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const base64 = rawUrl.includes(',') ? rawUrl.split(',')[1] : rawUrl;
          resolve({ dataUrl: rawUrl, base64, mimeType: file.type || 'image/jpeg' });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        resolve({ dataUrl, base64: dataUrl.split(',')[1] || '', mimeType: 'image/jpeg' });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function ScanCameraSession({
  onClose,
  onLogScannedMeal,
}: {
  onClose: () => void;
  onLogScannedMeal: ScanCameraModalProps['onLogScannedMeal'];
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCamInputRef = useRef<HTMLInputElement | null>(null);

  const initialTime = getCurrentTime24();
  const [cameraState, setCameraState] = useState<'starting' | 'live' | 'fallback'>('starting');
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [sampleIndex, setSampleIndex] = useState<number>(0);

  const [capturedImage, setCapturedImage] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScannedFoodResult | null>(null);
  const [portion, setPortion] = useState<number>(1);
  const [mealSlot, setMealSlot] = useState<string>(() => inferMealSlotFromTime(initialTime));
  const [mealTime, setMealTime] = useState<string>(initialTime);

  // Fix Results & Add Ingredient inline panels
  const [fixOpen, setFixOpen] = useState<boolean>(false);
  const [fixNote, setFixNote] = useState<string>('');
  const [addIngOpen, setAddIngOpen] = useState<boolean>(false);
  const [newIngName, setNewIngName] = useState<string>('');
  const [newIngCal, setNewIngCal] = useState<string>('');

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraState('fallback');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraState('live');
    } catch {
      setCameraState('fallback');
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) startCamera();
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKeyDown);
      stopCamera();
    };
  }, [startCamera, stopCamera, onClose]);

  const handleToggleTorch = async () => {
    const next = !torchOn;
    setTorchOn(next);
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (track && typeof track.applyConstraints === 'function') {
      try {
        await track.applyConstraints({
          advanced: [{ torch: next } as MediaTrackConstraintSet],
        });
      } catch {
        // Ignore on devices without torch hardware
      }
    }
  };

  const analyzeImage = useCallback(
    async (
      img: { dataUrl: string; base64: string; mimeType: string },
      note?: string
    ) => {
      setCapturedImage(img);
      setIsScanning(true);
      setScanError(null);
      setFixOpen(false);

      try {
        const res = await fetch('/api/scan-food', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: img.base64,
            mimeType: img.mimeType,
            note: note?.trim() || undefined,
          }),
        });

        const data = (await res.json()) as {
          result?: ScannedFoodResult;
          error?: string;
        };

        if (!res.ok || !data.result) {
          throw new Error(data.error || 'Could not detect food. Please try again.');
        }

        setScanResult(data.result);
        setPortion(1);
      } catch (err) {
        setScanError(
          err instanceof Error ? err.message : 'Unable to scan right now. Tap retry.'
        );
      } finally {
        setIsScanning(false);
      }
    },
    []
  );

  const handleShutterCapture = async () => {
    if (isScanning) return;

    // If live video is streaming, grab current frame directly from camera
    if (
      cameraState === 'live' &&
      videoRef.current &&
      videoRef.current.videoWidth > 0 &&
      videoRef.current.videoHeight > 0
    ) {
      const video = videoRef.current;
      const maxDim = 512;
      let width = video.videoWidth;
      let height = video.videoHeight;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        await analyzeImage({
          dataUrl,
          base64: dataUrl.split(',')[1] || '',
          mimeType: 'image/jpeg',
        });
        return;
      }
    }

    // Fallback: scan the active sample dish image cleanly
    try {
      const dish = SAMPLE_DISHES[sampleIndex];
      const img = await imageUrlToBase64(dish.imageUrl);
      await analyzeImage(img);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to capture image.');
    }
  };

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const compressed = await fileToCompressedBase64(file);
      await analyzeImage(compressed);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Could not read photo.');
    }
  };

  const handleRetake = () => {
    setCapturedImage(null);
    setScanResult(null);
    setScanError(null);
    setFixOpen(false);
    setAddIngOpen(false);
  };

  const handleFixSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capturedImage || !fixNote.trim()) return;
    await analyzeImage(capturedImage, fixNote.trim());
    setFixNote('');
  };

  const handleAddIngredient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanResult || !newIngName.trim()) return;
    const extraCal = Math.max(0, Math.round(Number(newIngCal) || 0));
    const added: ScannedIngredient = {
      name: newIngName.trim(),
      amount: 'Added',
      calories: extraCal,
    };
    setScanResult({
      ...scanResult,
      calories: scanResult.calories + extraCal,
      ingredients: [...scanResult.ingredients, added],
    });
    setNewIngName('');
    setNewIngCal('');
    setAddIngOpen(false);
  };

  const scaled = scanResult ? scaleNutrition(scanResult, portion) : null;
  const activeSample = SAMPLE_DISHES[sampleIndex];

  const handleConfirmAdd = () => {
    if (!scanResult || !scaled) return;
    onLogScannedMeal({
      name: scanResult.name,
      slot: mealSlot,
      time: mealTime,
      calories: scaled.calories,
      protein: scaled.protein,
      carbs: scaled.carbs,
      fat: scaled.fat,
    });
    onClose();
  };

  // Macro bar widths relative to meal total macros
  const totalMacroG = scaled
    ? Math.max(1, scaled.protein + scaled.carbs + scaled.fat)
    : 1;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label="Scan food camera"
      className="fixed inset-0 z-[80] bg-[#141414] text-white flex flex-col overflow-hidden"
    >
      {/* Hidden File Inputs for Gallery + Native Mobile Camera */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handlePickFile}
        className="hidden"
        aria-label="Choose food photo from gallery"
      />
      <input
        ref={nativeCamInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePickFile}
        className="hidden"
        aria-label="Capture food photo with device camera"
      />

      {/* Camera / Image Background Stage */}
      <div className="relative flex-1 min-h-0 flex flex-col justify-between overflow-hidden">
        {/* Live Video Element (kept mounted when live) */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover ${
            cameraState === 'live' && !capturedImage ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />

        {/* Captured Photo or Fallback Sample Dish */}
        {(capturedImage || cameraState === 'fallback') && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={capturedImage ? capturedImage.dataUrl : activeSample.imageUrl}
            alt="Food viewfinder"
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}

        {/* Subtle Dark Vignette */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/15 to-black/65 pointer-events-none" />

        {/* Torch Fill-Light Visual Boost */}
        {torchOn && (
          <div className="absolute inset-0 bg-white/10 pointer-events-none mix-blend-screen" />
        )}

        {/* Top Bar: Close | Title | Flash */}
        <div className="relative z-10 flex items-center justify-between px-4 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
          <button
            type="button"
            onClick={scanResult ? handleRetake : onClose}
            aria-label={scanResult ? 'Back to camera' : 'Close scanner'}
            className="w-11 h-11 rounded-full bg-white/15 backdrop-blur-xl border border-white/15 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
          >
            <X className="w-5 h-5 text-white" />
          </button>

          <h2 className="text-[17px] font-bold tracking-tight text-white">
            {scanResult ? 'Nutrition' : 'Scan food'}
          </h2>

          <button
            type="button"
            onClick={handleToggleTorch}
            aria-label={torchOn ? 'Turn off flash' : 'Turn on flash'}
            className={`w-11 h-11 rounded-full backdrop-blur-xl border flex items-center justify-center active:scale-90 transition-all cursor-pointer ${
              torchOn
                ? 'bg-white text-black border-white'
                : 'bg-white/15 text-white border-white/15'
            }`}
          >
            {torchOn ? <Zap className="w-5 h-5" /> : <ZapOff className="w-5 h-5" />}
          </button>
        </div>

        {/* Center Framing Brackets (visible while live or scanning or before breakdown sheet fills screen) */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-2 pointer-events-none">
          <div
            className={`relative w-full transition-all duration-300 ${
              scanResult
                ? 'max-w-[230px] aspect-[4/3]'
                : 'max-w-[300px] sm:max-w-[340px] aspect-square'
            }`}
          >
            <div className="absolute top-0 left-0 w-9 h-9 border-t-[3.5px] border-l-[3.5px] border-white rounded-tl-2xl" />
            <div className="absolute top-0 right-0 w-9 h-9 border-t-[3.5px] border-r-[3.5px] border-white rounded-tr-2xl" />
            <div className="absolute bottom-0 left-0 w-9 h-9 border-b-[3.5px] border-l-[3.5px] border-white rounded-bl-2xl" />
            <div className="absolute bottom-0 right-0 w-9 h-9 border-b-[3.5px] border-r-[3.5px] border-white rounded-br-2xl" />

            {isScanning && <div className="scan-beam" />}
          </div>

          {/* Floating Status Pill ("Food detected") */}
          <div className="mt-4 px-4 py-1.5 rounded-full bg-[#1C1C1E]/85 backdrop-blur-xl border border-white/10 flex items-center gap-2 text-[13px] font-semibold text-white shadow-lg">
            {isScanning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#34C759]" />
                <span>Analyzing food...</span>
              </>
            ) : scanResult ? (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-[#34C759]" />
                <span>Food detected</span>
              </>
            ) : scanError ? (
              <>
                <AlertCircle className="w-3.5 h-3.5 text-[#F87171]" />
                <span>Try again</span>
              </>
            ) : (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-[#34C759]" />
                <span>
                  {cameraState === 'live'
                    ? 'Point at food & tap scan'
                    : 'Ready to scan'}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Bottom Shutter Controls (hidden once Nutrition Breakdown Sheet is open) */}
        {!scanResult && (
          <div className="relative z-10 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 space-y-3">
            {/* Fallback sample switcher when live webcam isn't available */}
            {cameraState === 'fallback' && !capturedImage && (
              <div className="flex items-center justify-center gap-2">
                {SAMPLE_DISHES.map((dish, idx) => (
                  <button
                    key={dish.id}
                    type="button"
                    onClick={() => setSampleIndex(idx)}
                    className={`px-3.5 py-1.5 rounded-full text-[12px] font-semibold backdrop-blur-xl border transition-all cursor-pointer ${
                      sampleIndex === idx
                        ? 'bg-white text-black border-white'
                        : 'bg-black/45 text-white/85 border-white/20'
                    }`}
                  >
                    {dish.shortLabel}
                  </button>
                ))}
              </div>
            )}

            {/* Error Banner if scan failed */}
            {scanError && (
              <div
                role="alert"
                className="max-w-md mx-auto rounded-2xl bg-[#1C1C1E]/95 border border-red-400/40 px-4 py-3 flex items-center justify-between gap-3 text-[12.5px]"
              >
                <span className="text-red-200">{scanError}</span>
                <button
                  type="button"
                  onClick={() =>
                    capturedImage ? analyzeImage(capturedImage) : handleShutterCapture()
                  }
                  className="px-3 py-1 rounded-full bg-white text-black font-bold text-[12px] shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Camera Shutter Row */}
            <div className="max-w-sm mx-auto flex items-center justify-between px-4">
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                aria-label="Upload photo from gallery"
                className="w-12 h-12 rounded-full bg-white/15 backdrop-blur-xl border border-white/20 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
              >
                <ImageIcon className="w-5 h-5 text-white" />
              </button>

              <button
                type="button"
                disabled={isScanning}
                onClick={handleShutterCapture}
                aria-label="Scan food now"
                className="w-[74px] h-[74px] rounded-full p-1.5 border-[3.5px] border-white flex items-center justify-center active:scale-90 transition-transform disabled:opacity-60 cursor-pointer"
              >
                <span className="w-full h-full rounded-full bg-white flex items-center justify-center text-black">
                  {isScanning ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <Camera className="w-6 h-6" />
                  )}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  capturedImage
                    ? handleRetake()
                    : nativeCamInputRef.current?.click()
                }
                aria-label={capturedImage ? 'Retake photo' : 'Open phone camera'}
                className="w-12 h-12 rounded-full bg-white/15 backdrop-blur-xl border border-white/20 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
              >
                {capturedImage ? (
                  <RotateCcw className="w-5 h-5 text-white" />
                ) : (
                  <Camera className="w-5 h-5 text-white" />
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Instant After-Scan Nutrition Breakdown Sheet (Reference Images 1 & 4) */}
      <AnimatePresence>
        {scanResult && scaled && (
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="relative z-20 bg-[var(--surface)] text-[var(--text)] rounded-t-[28px] max-h-[70dvh] flex flex-col shadow-2xl overflow-hidden"
          >
            {/* Drag Handle */}
            <div className="pt-3 pb-2 shrink-0">
              <div className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto" />
            </div>

            {/* Scrollable Nutrition & Ingredients Content */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-3">
              <div className="max-w-lg mx-auto space-y-3.5">
                {/* Title + Match + Portion Description */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-[21px] font-extrabold tracking-tight leading-snug">
                      {scanResult.name}
                    </h3>
                    <p className="text-[13px] font-bold text-[var(--green)] mt-0.5">
                      {scanResult.confidence}% match
                    </p>
                  </div>
                  <span className="text-[12.5px] font-medium text-[var(--text-secondary)] shrink-0 mt-1">
                    {scanResult.servingDescription}
                  </span>
                </div>

                {/* Main Calories Display (Combining Image 1 bold kcal & Image 4 flame card) */}
                <div className="min-subcard px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center">
                      <Flame className="w-5 h-5 text-[var(--text)]" />
                    </div>
                    <div>
                      <p className="text-[11.5px] font-semibold text-[var(--text-secondary)]">
                        Calories
                      </p>
                      <p className="text-[30px] font-extrabold tracking-tight leading-none font-mono-num">
                        {formatNumber(scaled.calories)}{' '}
                        <span className="text-[14px] font-semibold text-[var(--text-secondary)]">
                          kcal
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Slot & Time Selector */}
                  <div className="flex flex-col items-end gap-1">
                    <select
                      aria-label="Meal slot"
                      value={mealSlot}
                      onChange={(e) => setMealSlot(e.target.value)}
                      className="text-[12px] font-bold bg-[var(--surface)] border border-[var(--border)] rounded-lg px-2 py-1 text-[var(--text)] outline-none"
                    >
                      <option value="Breakfast">Breakfast</option>
                      <option value="Mid-Morning">Mid-Morning</option>
                      <option value="Lunch">Lunch</option>
                      <option value="Evening Snack">Snack</option>
                      <option value="Dinner">Dinner</option>
                    </select>
                    <input
                      aria-label="Meal time"
                      type="time"
                      value={mealTime}
                      onChange={(e) => setMealTime(e.target.value)}
                      className="text-[11.5px] font-semibold bg-transparent text-[var(--text-secondary)] outline-none font-mono-num"
                    />
                  </div>
                </div>

                {/* 3 Macro Cards (Exact Reference Image 1 layout) */}
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { label: 'Protein', val: scaled.protein },
                    { label: 'Carbs', val: scaled.carbs },
                    { label: 'Fat', val: scaled.fat },
                  ].map((macro) => (
                    <div key={macro.label} className="min-subcard p-3 space-y-1.5">
                      <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                        {macro.label}
                      </p>
                      <p className="text-[18px] font-extrabold leading-none font-mono-num">
                        {macro.val} g
                      </p>
                      <div className="h-1 rounded-full bg-[var(--border-strong)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--green)] transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(12, Math.round((macro.val / totalMacroG) * 100)))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Serving Segmented Control (½ | 1 | 1½ | 2) */}
                <div className="space-y-1.5">
                  <p className="text-[12px] font-semibold text-[var(--text-secondary)]">
                    Serving
                  </p>
                  <div className="grid grid-cols-4 gap-1 min-subcard p-1">
                    {PORTIONS.map((opt) => {
                      const active = portion === opt.value;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setPortion(opt.value)}
                          className={`min-h-[38px] rounded-xl text-[14px] font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ingredients Breakdown List (Reference Image 4) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-[14px] font-bold">Ingredients</p>
                    <button
                      type="button"
                      onClick={() => setAddIngOpen((v) => !v)}
                      className="text-[12.5px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text)] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add more
                    </button>
                  </div>

                  {addIngOpen && (
                    <form onSubmit={handleAddIngredient} className="flex items-center gap-2">
                      <input
                        type="text"
                        required
                        value={newIngName}
                        onChange={(e) => setNewIngName(e.target.value)}
                        placeholder="e.g., Olive oil (1 tbsp)"
                        className="min-input flex-1 text-[13px] py-2"
                      />
                      <input
                        type="number"
                        min={0}
                        max={1500}
                        required
                        value={newIngCal}
                        onChange={(e) => setNewIngCal(e.target.value)}
                        placeholder="kcal"
                        className="min-input w-20 text-[13px] py-2 text-center font-mono-num"
                      />
                      <button
                        type="submit"
                        className="px-3 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-[12.5px] font-bold cursor-pointer"
                      >
                        Add
                      </button>
                    </form>
                  )}

                  <div className="space-y-1.5">
                    {scaled.ingredients.map((ing, idx) => (
                      <div
                        key={`${ing.name}-${idx}`}
                        className="min-subcard px-3.5 py-2.5 flex items-center justify-between gap-2 text-[13px]"
                      >
                        <span className="font-semibold truncate">
                          {ing.name}{' '}
                          <span className="font-normal text-[var(--text-secondary)] font-mono-num">
                            · {ing.calories} cal
                          </span>
                        </span>
                        <span className="text-[12px] text-[var(--text-secondary)] shrink-0">
                          {ing.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Fix Results Inline Refinement */}
                {fixOpen && (
                  <form onSubmit={handleFixSubmit} className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      required
                      value={fixNote}
                      onChange={(e) => setFixNote(e.target.value)}
                      placeholder="e.g., Double chicken, no dressing"
                      className="min-input flex-1 text-[13px] py-2"
                    />
                    <button
                      type="submit"
                      disabled={isScanning}
                      className="px-3.5 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-[12.5px] font-bold shrink-0 cursor-pointer"
                    >
                      {isScanning ? 'Updating...' : 'Update'}
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Pinned Bottom Dual Action Bar: Fix Results + Add to Slot · Time */}
            <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <div className="max-w-lg mx-auto grid grid-cols-12 gap-2.5">
                <button
                  type="button"
                  onClick={() => setFixOpen((v) => !v)}
                  className="col-span-5 min-h-[48px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] font-bold text-[13.5px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  Fix Results
                </button>

                <button
                  type="button"
                  onClick={handleConfirmAdd}
                  className="col-span-7 min-h-[48px] rounded-2xl bg-[var(--green)] text-white font-bold text-[13px] flex items-center justify-center px-2.5 active:scale-[0.98] transition-transform cursor-pointer shadow-sm whitespace-nowrap"
                >
                  Add to {mealSlot === 'Evening Snack' ? 'Snack' : mealSlot} ·{' '}
                  {formatTime12h(mealTime)}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function ScanCameraModal({
  open,
  onClose,
  onLogScannedMeal,
}: ScanCameraModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <ScanCameraSession
          onClose={onClose}
          onLogScannedMeal={onLogScannedMeal}
        />
      )}
    </AnimatePresence>
  );
}
