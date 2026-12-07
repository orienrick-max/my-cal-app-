'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Flame,
  Loader2,
  Minus,
  Plus,
} from 'lucide-react';
import type { GoalFocusKey, MacroSplitKey, OnboardingAnswers } from '@/lib/types';
import {
  CALORIE_PRESETS,
  GOAL_FOCUS_OPTIONS,
  MACRO_SPLITS,
  formatNumber,
  getFirstName,
  getMacroTargets,
} from '@/lib/tracker';

interface OnboardingFlowProps {
  displayName: string;
  initialGoalFocus: GoalFocusKey;
  initialStartWeight: number;
  initialGoalWeight: number;
  initialTargetCalories: number;
  initialMacroSplit: MacroSplitKey;
  initialMealsPerDay: number;
  saving: boolean;
  onComplete: (answers: OnboardingAnswers) => void;
}

const TOTAL_STEPS = 4;
const SPLIT_KEYS: MacroSplitKey[] = ['leanBulk', 'highProtein', 'balanced'];
const MEAL_COUNTS = [3, 4, 5, 6];

export default function OnboardingFlow({
  displayName,
  initialGoalFocus,
  initialStartWeight,
  initialGoalWeight,
  initialTargetCalories,
  initialMacroSplit,
  initialMealsPerDay,
  saving,
  onComplete,
}: OnboardingFlowProps) {
  const [step, setStep] = useState<number>(1);
  const [goalFocus, setGoalFocus] = useState<GoalFocusKey>(initialGoalFocus);
  const [startWeight, setStartWeight] = useState<string>(initialStartWeight.toFixed(1));
  const [goalWeight, setGoalWeight] = useState<string>(initialGoalWeight.toFixed(1));
  const [logInitialWeight, setLogInitialWeight] = useState<boolean>(true);
  const [targetCalories, setTargetCalories] = useState<number>(initialTargetCalories);
  const [macroSplit, setMacroSplit] = useState<MacroSplitKey>(initialMacroSplit);
  const [mealsPerDayTarget, setMealsPerDayTarget] = useState<number>(initialMealsPerDay);

  const firstName = getFirstName(displayName);
  const macros = getMacroTargets(targetCalories, macroSplit);

  const handleSelectFocus = (key: GoalFocusKey) => {
    setGoalFocus(key);
    const matched = GOAL_FOCUS_OPTIONS.find((opt) => opt.key === key);
    if (matched) {
      setTargetCalories(matched.recommendedKcal);
      setMacroSplit(matched.recommendedSplit);
    }
  };

  const adjustWeight = (
    current: string,
    setter: (v: string) => void,
    delta: number
  ) => {
    const parsed = parseFloat(current);
    const base = Number.isNaN(parsed) ? 65 : parsed;
    const next = Math.max(30, Math.min(250, Math.round((base + delta) * 10) / 10));
    setter(next.toFixed(1));
  };

  const buildFinalAnswers = (overrideLogWeight?: boolean): OnboardingAnswers => {
    const parsedStart = parseFloat(startWeight);
    const parsedGoal = parseFloat(goalWeight);
    return {
      goalFocus,
      startWeight:
        !Number.isNaN(parsedStart) && parsedStart >= 30 && parsedStart <= 250
          ? Math.round(parsedStart * 10) / 10
          : 65.0,
      goalWeight:
        !Number.isNaN(parsedGoal) && parsedGoal >= 30 && parsedGoal <= 250
          ? Math.round(parsedGoal * 10) / 10
          : 72.0,
      logInitialWeight:
        overrideLogWeight !== undefined ? overrideLogWeight : logInitialWeight,
      targetCalories,
      macroSplit,
      mealsPerDayTarget,
    };
  };

  const handleSkipCurrentStep = () => {
    if (saving) return;
    if (step === 2) {
      // Skipping weight question does not log a Day-1 weigh-in automatically
      setLogInitialWeight(false);
    }
    if (step < TOTAL_STEPS) {
      setStep((s) => s + 1);
    } else {
      onComplete(buildFinalAnswers());
    }
  };

  const handleSkipAll = () => {
    if (saving) return;
    onComplete(buildFinalAnswers(false));
  };

  const handleNext = () => {
    if (saving) return;
    if (step === 2) {
      setLogInitialWeight(true);
    }
    if (step < TOTAL_STEPS) {
      setStep((s) => s + 1);
    } else {
      onComplete(buildFinalAnswers());
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)] flex flex-col justify-between px-4 sm:px-6 py-5">
      {/* Top Bar: Step Indicator + Skip */}
      <header className="w-full max-w-lg mx-auto space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center">
              <Flame className="w-4 h-4 fill-current" />
            </span>
            <span className="text-[13px] font-bold text-[var(--text-secondary)] font-mono-num">
              Question {step} of {TOTAL_STEPS}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleSkipCurrentStep}
              className="apple-glass-btn min-h-[38px] px-3.5 rounded-full text-[12.5px] font-bold cursor-pointer"
            >
              Skip
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSkipAll}
              className="text-[12px] font-semibold text-[var(--text-tertiary)] hover:text-[var(--text)] px-1.5 py-2 cursor-pointer whitespace-nowrap"
            >
              Skip setup
            </button>
          </div>
        </div>

        {/* 4-Segment Progress Bar */}
        <div className="grid grid-cols-4 gap-1.5">
          {Array.from({ length: TOTAL_STEPS }, (_, idx) => {
            const active = idx + 1 <= step;
            return (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-colors duration-200 ${
                  active ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
                }`}
              />
            );
          })}
        </div>
      </header>

      {/* Main Step Card */}
      <main className="w-full max-w-lg mx-auto my-auto py-6">
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.18 }}
              className="min-card p-6 space-y-5"
            >
              <div className="space-y-1.5">
                <h1 className="text-[24px] sm:text-[26px] font-extrabold tracking-tight leading-tight">
                  Welcome, {firstName}. What&apos;s your focus?
                </h1>
                <p className="text-[13.5px] text-[var(--text-secondary)]">
                  We&apos;ll use this to suggest your starting calorie surplus and macro split.
                </p>
              </div>

              <div className="space-y-2.5">
                {GOAL_FOCUS_OPTIONS.map((opt) => {
                  const selected = goalFocus === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleSelectFocus(opt.key)}
                      aria-pressed={selected}
                      className={`w-full px-4 py-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                        selected
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] shadow-sm'
                          : 'min-subcard border-transparent hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[14.5px] font-bold leading-snug">{opt.title}</p>
                        <p
                          className={`text-[12px] mt-0.5 ${
                            selected ? 'opacity-75' : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {opt.subtitle}
                        </p>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[var(--accent-fg)] text-[var(--accent)] border-transparent'
                            : 'border-[var(--border-strong)] text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.18 }}
              className="min-card p-6 space-y-5"
            >
              <div className="space-y-1.5">
                <h1 className="text-[24px] sm:text-[26px] font-extrabold tracking-tight leading-tight">
                  Set your starting &amp; goal weight
                </h1>
                <p className="text-[13.5px] text-[var(--text-secondary)]">
                  Your starting weight becomes Day 1 on your Progress graph. You can skip and log it later.
                </p>
              </div>

              <div className="space-y-3">
                {/* Current Weight */}
                <div className="min-subcard p-4 space-y-2">
                  <label
                    htmlFor="onboard-start-weight"
                    className="text-[12px] font-bold text-[var(--text-secondary)] block text-center"
                  >
                    Current Weight (kg)
                  </label>
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => adjustWeight(startWeight, setStartWeight, -0.5)}
                      aria-label="Decrease current weight by 0.5 kg"
                      className="w-11 h-11 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center active:scale-90 transition cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <div className="flex items-baseline gap-1">
                      <input
                        id="onboard-start-weight"
                        type="number"
                        step="0.1"
                        min="30"
                        max="250"
                        value={startWeight}
                        onChange={(e) => setStartWeight(e.target.value)}
                        className="w-24 text-center text-[30px] font-extrabold font-mono-num bg-transparent outline-none"
                      />
                      <span className="text-[15px] font-bold text-[var(--text-secondary)]">kg</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => adjustWeight(startWeight, setStartWeight, 0.5)}
                      aria-label="Increase current weight by 0.5 kg"
                      className="w-11 h-11 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center active:scale-90 transition cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Goal Weight */}
                <div className="min-subcard p-4 space-y-2">
                  <label
                    htmlFor="onboard-goal-weight"
                    className="text-[12px] font-bold text-[var(--text-secondary)] block text-center"
                  >
                    Goal Weight (kg)
                  </label>
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => adjustWeight(goalWeight, setGoalWeight, -0.5)}
                      aria-label="Decrease goal weight by 0.5 kg"
                      className="w-11 h-11 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center active:scale-90 transition cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <div className="flex items-baseline gap-1">
                      <input
                        id="onboard-goal-weight"
                        type="number"
                        step="0.1"
                        min="30"
                        max="250"
                        value={goalWeight}
                        onChange={(e) => setGoalWeight(e.target.value)}
                        className="w-24 text-center text-[30px] font-extrabold font-mono-num bg-transparent outline-none"
                      />
                      <span className="text-[15px] font-bold text-[var(--text-secondary)]">kg</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => adjustWeight(goalWeight, setGoalWeight, 0.5)}
                      aria-label="Increase goal weight by 0.5 kg"
                      className="w-11 h-11 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center active:scale-90 transition cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step-3"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.18 }}
              className="min-card p-6 space-y-5"
            >
              <div className="space-y-1.5">
                <h1 className="text-[24px] sm:text-[26px] font-extrabold tracking-tight leading-tight">
                  Choose your daily calorie target
                </h1>
                <p className="text-[13.5px] text-[var(--text-secondary)]">
                  Dial in your daily calories and macro split. You can adjust this anytime.
                </p>
              </div>

              <div className="text-center py-1">
                <p className="text-[40px] font-extrabold font-mono-num leading-none">
                  {formatNumber(targetCalories)}{' '}
                  <span className="text-[16px] font-semibold text-[var(--text-secondary)]">
                    kcal
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setTargetCalories((v) => Math.max(1500, v - 50))}
                  aria-label="Decrease target by 50"
                  className="w-11 h-11 rounded-full min-subcard flex items-center justify-center active:scale-90 transition cursor-pointer shrink-0"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  min={1500}
                  max={4500}
                  step={50}
                  value={targetCalories}
                  aria-label="Daily calorie target"
                  onChange={(e) => setTargetCalories(Number(e.target.value))}
                  className="min-slider flex-1"
                />
                <button
                  type="button"
                  onClick={() => setTargetCalories((v) => Math.min(4500, v + 50))}
                  aria-label="Increase target by 50"
                  className="w-11 h-11 rounded-full min-subcard flex items-center justify-center active:scale-90 transition cursor-pointer shrink-0"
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
                      onClick={() => setTargetCalories(preset.kcal)}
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
                        onClick={() => setMacroSplit(key)}
                        className={`min-h-[38px] rounded-xl text-[12px] font-bold transition-all cursor-pointer ${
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
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="step-4"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.18 }}
              className="min-card p-6 space-y-5"
            >
              <div className="space-y-1.5">
                <h1 className="text-[24px] sm:text-[26px] font-extrabold tracking-tight leading-tight">
                  How many meals a day do you aim for?
                </h1>
                <p className="text-[13.5px] text-[var(--text-secondary)]">
                  Your Day 1 meal list starts completely empty so you can scan or add your own meals.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {MEAL_COUNTS.map((count) => {
                  const selected = mealsPerDayTarget === count;
                  const perMeal = Math.round(targetCalories / count);
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setMealsPerDayTarget(count)}
                      aria-pressed={selected}
                      className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                        selected
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] shadow-sm'
                          : 'min-subcard border-transparent hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <p className="text-[22px] font-extrabold font-mono-num leading-none">
                        {count} meals
                      </p>
                      <p
                        className={`text-[12px] mt-1.5 font-mono-num ${
                          selected ? 'opacity-80' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        ~{formatNumber(perMeal)} kcal each
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="min-subcard p-3.5 flex items-center justify-between gap-2 text-[12.5px] font-mono-num">
                <span className="text-[var(--text-secondary)]">Starting streak</span>
                <span className="font-bold text-[var(--text)]">0 days · Brand new Day 1</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom Thumb-Zone Navigation */}
      <footer className="w-full max-w-lg mx-auto pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center gap-2.5">
          {step > 1 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              aria-label="Previous question"
              className="apple-glass-btn w-[52px] h-[52px] rounded-2xl flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={handleNext}
            className="flex-1 min-h-[52px] px-5 rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[15px] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-65 cursor-pointer shadow-sm"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving setup...</span>
              </>
            ) : step < TOTAL_STEPS ? (
              <>
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" />
              </>
            ) : (
              <>
                <span>Start Day 1</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </footer>
    </div>
  );
}
