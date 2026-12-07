'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  Check,
  Flame,
  Minus,
  Plus,
  Scale,
  SlidersHorizontal,
  Utensils,
  X,
} from 'lucide-react';
import type { MacroSplitKey, StreakInfo } from '@/lib/types';
import {
  CALORIE_PRESETS,
  MACRO_SPLITS,
  formatNumber,
  getCurrentTime24,
  getMacroTargets,
  inferMealSlotFromTime,
} from '@/lib/tracker';

/* ============================================================================
 * 1. Apple Liquid Glass "+" Quick-Action Menu
 * ========================================================================== */

interface PlusActionMenuProps {
  open: boolean;
  onClose: () => void;
  onScanFood: () => void;
  onAddMeal: () => void;
  onLogWeight: () => void;
  onEditTarget: () => void;
}

export function PlusActionMenu({
  open,
  onClose,
  onScanFood,
  onAddMeal,
  onLogWeight,
  onEditTarget,
}: PlusActionMenuProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const actions = [
    {
      id: 'scan',
      title: 'Scan Food',
      subtitle: 'Instant camera & calorie breakdown',
      icon: Camera,
      primary: true,
      onClick: () => {
        onClose();
        onScanFood();
      },
    },
    {
      id: 'meal',
      title: 'Add Timely Meal',
      subtitle: 'Schedule or log a meal slot',
      icon: Utensils,
      primary: false,
      onClick: () => {
        onClose();
        onAddMeal();
      },
    },
    {
      id: 'weight',
      title: 'Log Weight',
      subtitle: 'Record today’s weigh-in',
      icon: Scale,
      primary: false,
      onClick: () => {
        onClose();
        onLogWeight();
      },
    },
    {
      id: 'target',
      title: 'Daily Calorie Target',
      subtitle: 'Adjust surplus & macro split',
      icon: SlidersHorizontal,
      primary: false,
      onClick: () => {
        onClose();
        onEditTarget();
      },
    },
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[55] bg-black/30 backdrop-blur-[4px] flex items-end justify-end md:items-center md:justify-center p-4 pb-24 md:pb-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: 'spring', damping: 28, stiffness: 360 }}
            role="dialog"
            aria-modal="true"
            aria-label="Quick actions"
            onClick={(e) => e.stopPropagation()}
            className="apple-glass w-full max-w-[330px] rounded-[28px] p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between px-3 pt-1.5 pb-1">
              <span className="text-[12px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                Quick Actions
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close quick actions"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {actions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={action.onClick}
                  className={`w-full px-3.5 py-3 rounded-[20px] flex items-center gap-3.5 text-left active:scale-[0.98] transition-all cursor-pointer ${
                    action.primary
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm'
                      : 'hover:bg-[var(--surface-2)]/90 text-[var(--text)]'
                  }`}
                >
                  <span
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                      action.primary
                        ? 'bg-white/15 text-[var(--accent-fg)]'
                        : 'bg-[var(--surface-2)] text-[var(--text)]'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-bold leading-snug">{action.title}</p>
                    <p
                      className={`text-[12px] leading-tight mt-0.5 truncate ${
                        action.primary ? 'opacity-75' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {action.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ============================================================================
 * 2. Add Timely Meal Modal
 * ========================================================================== */

interface AddMealModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    slot: string;
    time: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    eaten: boolean;
    saveToTemplate: boolean;
  }) => void;
}

function AddMealForm({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: AddMealModalProps['onSubmit'];
}) {
  const defaultTime = getCurrentTime24();
  const [name, setName] = useState('');
  const [slot, setSlot] = useState(() => inferMealSlotFromTime(defaultTime));
  const [time, setTime] = useState(defaultTime);
  const [calories, setCalories] = useState('520');
  const [protein, setProtein] = useState('38');
  const [carbs, setCarbs] = useState('56');
  const [fat, setFat] = useState('14');
  const [eaten, setEaten] = useState(false);
  const [saveToTemplate, setSaveToTemplate] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      name: name.trim(),
      slot,
      time,
      calories: Math.max(0, Math.round(Number(calories) || 0)),
      protein: Math.max(0, Math.round(Number(protein) || 0)),
      carbs: Math.max(0, Math.round(Number(carbs) || 0)),
      fat: Math.max(0, Math.round(Number(fat) || 0)),
      eaten,
      saveToTemplate,
    });
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <div>
        <label
          htmlFor="meal-name-input"
          className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] block mb-1"
        >
          Meal Name
        </label>
        <input
          id="meal-name-input"
          type="text"
          required
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Chicken Burrito Bowl"
          className="min-input font-semibold"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor="meal-slot-input"
            className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] block mb-1"
          >
            Meal Slot
          </label>
          <select
            id="meal-slot-input"
            value={slot}
            onChange={(e) => setSlot(e.target.value)}
            className="min-input font-semibold"
          >
            <option value="Breakfast">Breakfast</option>
            <option value="Mid-Morning">Mid-Morning</option>
            <option value="Lunch">Lunch</option>
            <option value="Evening Snack">Evening Snack</option>
            <option value="Dinner">Dinner</option>
            <option value="Post-Workout">Post-Workout</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="meal-time-input"
            className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] block mb-1"
          >
            Time
          </label>
          <input
            id="meal-time-input"
            type="time"
            required
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="min-input font-semibold font-mono-num"
          />
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2">
        <div>
          <label
            htmlFor="meal-cal-input"
            className="text-[10.5px] font-bold uppercase text-[var(--text-tertiary)] block mb-1"
          >
            kcal
          </label>
          <input
            id="meal-cal-input"
            type="number"
            min={0}
            max={4000}
            required
            value={calories}
            onChange={(e) => setCalories(e.target.value)}
            className="min-input font-bold text-center font-mono-num px-2"
          />
        </div>
        <div>
          <label
            htmlFor="meal-pro-input"
            className="text-[10.5px] font-bold uppercase text-[var(--text-tertiary)] block mb-1"
          >
            Pro (g)
          </label>
          <input
            id="meal-pro-input"
            type="number"
            min={0}
            max={400}
            value={protein}
            onChange={(e) => setProtein(e.target.value)}
            className="min-input font-bold text-center font-mono-num px-2"
          />
        </div>
        <div>
          <label
            htmlFor="meal-carb-input"
            className="text-[10.5px] font-bold uppercase text-[var(--text-tertiary)] block mb-1"
          >
            Carb (g)
          </label>
          <input
            id="meal-carb-input"
            type="number"
            min={0}
            max={600}
            value={carbs}
            onChange={(e) => setCarbs(e.target.value)}
            className="min-input font-bold text-center font-mono-num px-2"
          />
        </div>
        <div>
          <label
            htmlFor="meal-fat-input"
            className="text-[10.5px] font-bold uppercase text-[var(--text-tertiary)] block mb-1"
          >
            Fat (g)
          </label>
          <input
            id="meal-fat-input"
            type="number"
            min={0}
            max={250}
            value={fat}
            onChange={(e) => setFat(e.target.value)}
            className="min-input font-bold text-center font-mono-num px-2"
          />
        </div>
      </div>

      <div className="space-y-2 pt-0.5">
        <label className="min-subcard px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer">
          <span className="text-[13px] font-semibold">Mark as eaten right now</span>
          <input
            type="checkbox"
            checked={eaten}
            onChange={(e) => setEaten(e.target.checked)}
            className="w-4 h-4 accent-[var(--accent)]"
          />
        </label>
        <label className="min-subcard px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer">
          <span className="text-[13px] font-semibold">Repeat in daily meal plan</span>
          <input
            type="checkbox"
            checked={saveToTemplate}
            onChange={(e) => setSaveToTemplate(e.target.checked)}
            className="w-4 h-4 accent-[var(--accent)]"
          />
        </label>
      </div>

      <button
        type="submit"
        className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[14.5px] active:scale-[0.98] transition-transform cursor-pointer"
      >
        Save Meal
      </button>
    </form>
  );
}

export function AddMealModal({ open, onClose, onSubmit }: AddMealModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            role="dialog"
            aria-modal="true"
            aria-label="Add timely meal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[var(--surface)] border border-[var(--border)] rounded-t-[28px] sm:rounded-[28px] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[19px] font-extrabold tracking-tight">Add Timely Meal</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="w-9 h-9 rounded-full min-subcard flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <AddMealForm onClose={onClose} onSubmit={onSubmit} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ============================================================================
 * 3. Log Today's Weight Modal
 * ========================================================================== */

interface LogWeightModalProps {
  open: boolean;
  latestWeight: number;
  goalWeight: number;
  onClose: () => void;
  onSubmit: (kg: number) => void;
}

function LogWeightForm({
  latestWeight,
  goalWeight,
  onClose,
  onSubmit,
}: {
  latestWeight: number;
  goalWeight: number;
  onClose: () => void;
  onSubmit: (kg: number) => void;
}) {
  const [kg, setKg] = useState(latestWeight.toFixed(1));

  const adjust = (delta: number) => {
    const num = Number(kg) || latestWeight;
    const next = Math.max(30, Math.min(220, Math.round((num + delta) * 10) / 10));
    setKg(next.toFixed(1));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(kg);
    if (Number.isNaN(parsed) || parsed < 30 || parsed > 220) return;
    onSubmit(Math.round(parsed * 10) / 10);
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="min-subcard p-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => adjust(-0.1)}
          aria-label="Decrease weight by 0.1 kg"
          className="w-11 h-11 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center active:scale-90 transition cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>

        <div className="text-center">
          <div className="flex items-baseline justify-center gap-1.5">
            <input
              type="number"
              step="0.1"
              min="30"
              max="220"
              required
              aria-label="Weight in kilograms"
              value={kg}
              onChange={(e) => setKg(e.target.value)}
              className="w-24 text-center text-[32px] font-extrabold font-mono-num bg-transparent outline-none"
            />
            <span className="text-[16px] font-bold text-[var(--text-secondary)]">kg</span>
          </div>
          <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 font-mono-num">
            Goal {goalWeight.toFixed(1)} kg
          </p>
        </div>

        <button
          type="button"
          onClick={() => adjust(0.1)}
          aria-label="Increase weight by 0.1 kg"
          className="w-11 h-11 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center active:scale-90 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      <button
        type="submit"
        className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[14.5px] active:scale-[0.98] transition-transform cursor-pointer"
      >
        Save Today’s Weight
      </button>
    </form>
  );
}

export function LogWeightModal({
  open,
  latestWeight,
  goalWeight,
  onClose,
  onSubmit,
}: LogWeightModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            role="dialog"
            aria-modal="true"
            aria-label="Log weight"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[var(--surface)] border border-[var(--border)] rounded-t-[28px] sm:rounded-[28px] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[19px] font-extrabold tracking-tight">Log Weight</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="w-9 h-9 rounded-full min-subcard flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <LogWeightForm
              latestWeight={latestWeight}
              goalWeight={goalWeight}
              onClose={onClose}
              onSubmit={onSubmit}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ============================================================================
 * 4. Weight Goal Modal
 * ========================================================================== */

interface WeightGoalModalProps {
  open: boolean;
  startWeight: number;
  goalWeight: number;
  onClose: () => void;
  onSubmit: (startWeight: number, goalWeight: number) => void;
}

function WeightGoalForm({
  startWeight,
  goalWeight,
  onClose,
  onSubmit,
}: {
  startWeight: number;
  goalWeight: number;
  onClose: () => void;
  onSubmit: (s: number, g: number) => void;
}) {
  const [startVal, setStartVal] = useState(startWeight.toFixed(1));
  const [goalVal, setGoalVal] = useState(goalWeight.toFixed(1));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const s = parseFloat(startVal);
    const g = parseFloat(goalVal);
    if (Number.isNaN(s) || Number.isNaN(g) || s < 30 || g < 30) return;
    onSubmit(Math.round(s * 10) / 10, Math.round(g * 10) / 10);
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="start-weight-input"
            className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] block mb-1"
          >
            Start Weight (kg)
          </label>
          <input
            id="start-weight-input"
            type="number"
            step="0.1"
            min="30"
            max="200"
            required
            value={startVal}
            onChange={(e) => setStartVal(e.target.value)}
            className="min-input font-bold font-mono-num text-center"
          />
        </div>
        <div>
          <label
            htmlFor="goal-weight-input"
            className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] block mb-1"
          >
            Goal Weight (kg)
          </label>
          <input
            id="goal-weight-input"
            type="number"
            step="0.1"
            min="30"
            max="220"
            required
            value={goalVal}
            onChange={(e) => setGoalVal(e.target.value)}
            className="min-input font-bold font-mono-num text-center"
          />
        </div>
      </div>

      <button
        type="submit"
        className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[14.5px] active:scale-[0.98] transition-transform cursor-pointer"
      >
        Update Weight Goal
      </button>
    </form>
  );
}

export function WeightGoalModal({
  open,
  startWeight,
  goalWeight,
  onClose,
  onSubmit,
}: WeightGoalModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            role="dialog"
            aria-modal="true"
            aria-label="Edit weight goal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[var(--surface)] border border-[var(--border)] rounded-t-[28px] sm:rounded-[28px] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[19px] font-extrabold tracking-tight">Weight Goal</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="w-9 h-9 rounded-full min-subcard flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <WeightGoalForm
              startWeight={startWeight}
              goalWeight={goalWeight}
              onClose={onClose}
              onSubmit={onSubmit}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ============================================================================
 * 5. Quick Daily Target Modal
 * ========================================================================== */

interface QuickTargetModalProps {
  open: boolean;
  targetCalories: number;
  macroSplit: MacroSplitKey;
  onClose: () => void;
  onUpdateTargetCalories: (kcal: number) => void;
  onUpdateMacroSplit: (split: MacroSplitKey) => void;
}

const SPLIT_KEYS: MacroSplitKey[] = ['leanBulk', 'highProtein', 'balanced'];

export function QuickTargetModal({
  open,
  targetCalories,
  macroSplit,
  onClose,
  onUpdateTargetCalories,
  onUpdateMacroSplit,
}: QuickTargetModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const macros = getMacroTargets(targetCalories, macroSplit);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            role="dialog"
            aria-modal="true"
            aria-label="Daily calorie target"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[var(--surface)] border border-[var(--border)] rounded-t-[28px] sm:rounded-[28px] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[19px] font-extrabold tracking-tight">
                  Daily Calorie Target
                </h2>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Applies to today and future days
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="w-9 h-9 rounded-full min-subcard flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-center py-1">
              <p className="text-[36px] font-extrabold font-mono-num leading-none">
                {formatNumber(targetCalories)}{' '}
                <span className="text-[15px] font-semibold text-[var(--text-secondary)]">
                  kcal
                </span>
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  onUpdateTargetCalories(Math.max(1500, targetCalories - 50))
                }
                aria-label="Decrease target by 50"
                className="w-10 h-10 rounded-full min-subcard flex items-center justify-center active:scale-90 transition cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="range"
                min={1500}
                max={4500}
                step={50}
                value={targetCalories}
                aria-label="Daily Calorie Target"
                onChange={(e) => onUpdateTargetCalories(Number(e.target.value))}
                className="min-slider flex-1"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateTargetCalories(Math.min(4500, targetCalories + 50))
                }
                aria-label="Increase target by 50"
                className="w-10 h-10 rounded-full min-subcard flex items-center justify-center active:scale-90 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {CALORIE_PRESETS.map((preset) => {
                const match = preset.kcal === targetCalories;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onUpdateTargetCalories(preset.kcal)}
                    className={`py-2.5 px-2 text-center rounded-2xl transition-all cursor-pointer border ${
                      match
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                        : 'min-subcard border-transparent'
                    }`}
                  >
                    <p
                      className={`text-[11px] font-semibold ${
                        match ? 'opacity-80' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {preset.label}
                    </p>
                    <p className="text-[14px] font-extrabold font-mono-num mt-0.5">
                      {formatNumber(preset.kcal)}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 pt-1">
              <div className="grid grid-cols-3 gap-1 min-subcard p-1">
                {SPLIT_KEYS.map((key) => {
                  const active = key === macroSplit;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onUpdateMacroSplit(key)}
                      className={`min-h-[36px] rounded-xl text-[12px] font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {MACRO_SPLITS[key].label}
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-between text-[12.5px] font-semibold text-[var(--text-secondary)] px-1 font-mono-num">
                <span>Protein {macros.protein}g</span>
                <span>Carbs {macros.carbs}g</span>
                <span>Fat {macros.fat}g</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[14.5px] active:scale-[0.98] transition-transform cursor-pointer"
            >
              Done
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ============================================================================
 * 6. Fire Streak Details Modal
 * ========================================================================== */

interface StreakInfoModalProps {
  open: boolean;
  streak: StreakInfo;
  onClose: () => void;
}

export function StreakInfoModal({ open, streak, onClose }: StreakInfoModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            role="dialog"
            aria-modal="true"
            aria-label="Fire streak details"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[var(--surface)] border border-[var(--border)] rounded-t-[28px] sm:rounded-[28px] p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[19px] font-extrabold tracking-tight">Fire Streak</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="w-9 h-9 rounded-full min-subcard flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col items-center text-center py-2">
              <div className="relative flex items-center justify-center w-16 h-16 rounded-full bg-[var(--flame-soft)]">
                <Flame
                  className={`w-9 h-9 ${
                    streak.status === 'zero'
                      ? 'text-[var(--text-tertiary)] opacity-55'
                      : streak.status === 'halved'
                        ? 'text-[var(--flame)] opacity-75'
                        : 'text-[var(--flame-strong)] fill-[var(--flame)]'
                  }`}
                />
              </div>
              <p className="text-[30px] font-extrabold font-mono-num mt-2 leading-none">
                {streak.count}{' '}
                <span className="text-[16px] font-bold text-[var(--text-secondary)]">
                  {streak.count === 1 ? 'Day' : 'Days'}
                </span>
              </p>
              <p className="text-[12.5px] font-semibold text-[var(--text-secondary)] mt-1">
                {streak.alarmPenalty === 'zero'
                  ? 'Cute Alarm missed twice — fire streak reset to 0.'
                  : streak.alarmPenalty === 'halved'
                    ? 'Cute Alarm missed once — fire streak cut in half.'
                    : streak.status === 'halved'
                      ? 'Half flame — 1 day missed. Complete today to restore full fire.'
                      : streak.status === 'zero'
                        ? 'Fire reset after 2 missed days. Complete today to reignite.'
                        : 'Full flame — consistent every day.'}
              </p>
            </div>

            {/* Week Check Strip */}
            <div className="min-subcard p-3 grid grid-cols-7 gap-1">
              {streak.weekDays.map((wd) => (
                <div key={wd.iso} className="flex flex-col items-center gap-1.5">
                  <span className="text-[10.5px] font-bold text-[var(--text-tertiary)]">
                    {wd.letter}
                  </span>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      wd.completed
                        ? 'bg-[var(--flame-strong)] text-white'
                        : 'bg-[var(--surface)] text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                </div>
              ))}
            </div>

            {/* Exact Fire Rules */}
            <div className="space-y-2 text-[12.5px]">
              <div className="min-subcard px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="font-semibold">Consistent daily plan</span>
                <span className="font-bold text-[var(--green)] font-mono-num">+1 day</span>
              </div>
              <div className="min-subcard px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="font-semibold">Miss 1 day or 1 Cute Alarm</span>
                <span className="font-bold text-[var(--flame-strong)] font-mono-num">
                  Half fire (½)
                </span>
              </div>
              <div className="min-subcard px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="font-semibold">Miss 2 days or 2 Cute Alarms</span>
                <span className="font-bold text-[var(--danger)] font-mono-num">
                  Resets to 0
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[46px] rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[14px] cursor-pointer"
            >
              Got it
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
