'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import {
  AlarmClock,
  ChevronLeft,
  ChevronRight,
  Download,
  Droplets,
  LogOut,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  MacroSplitKey,
  MacroTargets,
  MonthSummary,
  StreakInfo,
  TrackerState,
  UserAccountInfo,
} from '@/lib/types';
import {
  CALORIE_PRESETS,
  MACRO_SPLITS,
  computeDayStats,
  formatLongDate,
  formatNumber,
  formatTime12h,
  getFirstName,
  getOrCreateDay,
  getRelativeLabel,
} from '@/lib/tracker';
import PWAInstallButton from './PWAInstallButton';

interface ProfileViewProps {
  user: UserAccountInfo;
  state: TrackerState;
  todayIso: string;
  streak: StreakInfo;
  monthSummary: MonthSummary;
  macroTargets: MacroTargets;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onSelectHistoryDate: (iso: string) => void;
  onEditDayInHome: (iso: string) => void;
  onUpdateTargetCalories: (kcal: number) => void;
  onUpdateMacroSplit: (split: MacroSplitKey) => void;
  onOpenAddMeal: () => void;
  onDeleteMeal: (mealId: string) => void;
  onOpenWeightGoal: () => void;
  onRerunSetup: () => void;
  onSignOut: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetDemo: () => void;
  onToggleCuteAlarm: (enabled: boolean) => void;
  onChangeCuteAlarmTime: (time24: string) => void;
  onTestCuteAlarm: () => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SPLIT_KEYS: MacroSplitKey[] = ['leanBulk', 'highProtein', 'balanced'];
const ALARM_PRESETS = ['06:00', '07:00', '08:00'] as const;

export default function ProfileView({
  user,
  state,
  todayIso,
  streak,
  monthSummary,
  macroTargets,
  onPrevMonth,
  onNextMonth,
  onSelectHistoryDate,
  onEditDayInHome,
  onUpdateTargetCalories,
  onUpdateMacroSplit,
  onOpenAddMeal,
  onDeleteMeal,
  onOpenWeightGoal,
  onRerunSetup,
  onSignOut,
  onExportBackup,
  onImportBackup,
  onResetDemo,
  onToggleCuteAlarm,
  onChangeCuteAlarmTime,
  onTestCuteAlarm,
}: ProfileViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const weights = state.weeklyWeights;
  const latestW = weights.length ? weights[weights.length - 1].kg : null;
  const initialLetter = getFirstName(state.displayName).charAt(0).toUpperCase() || 'U';

  // Selected day inside Month calendar report
  const selIso = state.selectedHistoryDate;
  const selDay = getOrCreateDay(state, selIso);
  const selStats = computeDayStats(selDay);
  const isSelFuture = selIso > todayIso;
  const sortedSelMeals = [...selDay.meals].sort((a, b) => a.time.localeCompare(b.time));

  // Active day meal schedule
  const activeDay = getOrCreateDay(state, state.activeDate);
  const activeMeals = [...activeDay.meals].sort((a, b) => a.time.localeCompare(b.time));
  const plannedSum = activeMeals.reduce((acc, m) => acc + Number(m.calories || 0), 0);

  return (
    <div className="space-y-4">
      {/* Minimalist Profile Header with Google Account Info */}
      <div className="min-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {user.photoURL && !avatarFailed ? (
              <Image
                src={user.photoURL}
                alt={state.displayName}
                width={56}
                height={56}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-14 h-14 rounded-full object-cover border border-[var(--border)] shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center text-[22px] font-extrabold shrink-0">
                {initialLetter}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-[20px] sm:text-[22px] font-extrabold tracking-tight leading-tight truncate">
                  {state.displayName}
                </h1>
                <span className="text-[11.5px] font-bold px-2 py-0.5 rounded-full bg-[var(--flame-soft)] text-[var(--flame-strong)] font-mono-num shrink-0">
                  {streak.count}d
                </span>
              </div>
              {user.email && (
                <p className="text-[12px] text-[var(--text-tertiary)] truncate">{user.email}</p>
              )}
              <p className="text-[12.5px] font-medium text-[var(--text-secondary)] font-mono-num mt-0.5 truncate">
                {latestW !== null ? latestW.toFixed(1) : '—'} → {state.goalWeight.toFixed(1)} kg ·{' '}
                {formatNumber(state.targetCalories)} kcal
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border)]">
          <button
            type="button"
            onClick={onOpenWeightGoal}
            className="apple-glass-btn min-h-[38px] px-3.5 py-1.5 rounded-full text-[12px] font-bold cursor-pointer"
          >
            Weight Goal
          </button>
          <button
            type="button"
            onClick={onRerunSetup}
            className="apple-glass-btn min-h-[38px] px-3.5 py-1.5 rounded-full text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Re-run Setup
          </button>
          <PWAInstallButton />
          <button
            type="button"
            onClick={onSignOut}
            className="apple-glass-btn min-h-[38px] px-3.5 py-1.5 rounded-full text-[12px] font-bold flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text)] ml-auto cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* CUTE ALARM CARD (Optional One-Time Morning Wake-Up + Water Glass Photo Lock) */}
      <div className="min-card p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-[var(--flame-soft)] text-[var(--flame-strong)] flex items-center justify-center shrink-0">
              <AlarmClock className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[17px] font-extrabold tracking-tight leading-tight">
                  Cute Alarm
                </h2>
                <span className="text-[10.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--surface-2)] text-[var(--text-secondary)]">
                  One-time
                </span>
              </div>
              <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                High-volume morning ring · Snap a glass of water photo to stop
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={state.cuteAlarm.enabled}
            aria-label={state.cuteAlarm.enabled ? 'Turn off Cute Alarm' : 'Turn on Cute Alarm'}
            onClick={() => onToggleCuteAlarm(!state.cuteAlarm.enabled)}
            className={`relative w-13 h-8 rounded-full transition-colors duration-200 shrink-0 cursor-pointer ${
              state.cuteAlarm.enabled ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-[var(--surface)] shadow-sm transition-transform duration-200 ${
                state.cuteAlarm.enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Time Picker + Quick Morning Presets */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-5 min-subcard px-3.5 py-2.5 flex items-center justify-between gap-2">
            <label
              htmlFor="cute-alarm-time"
              className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] shrink-0"
            >
              Wake Time
            </label>
            <input
              id="cute-alarm-time"
              type="time"
              value={state.cuteAlarm.time}
              onChange={(e) => {
                if (e.target.value) onChangeCuteAlarmTime(e.target.value);
              }}
              className="bg-transparent text-[19px] font-extrabold font-mono-num text-right outline-none cursor-pointer"
            />
          </div>

          <div className="sm:col-span-7 flex flex-wrap items-center gap-2">
            {ALARM_PRESETS.map((preset) => {
              const active = state.cuteAlarm.time === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChangeCuteAlarmTime(preset)}
                  className={`min-h-[38px] px-3 rounded-full text-[12px] font-bold font-mono-num transition-all cursor-pointer border ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                      : 'min-subcard border-transparent text-[var(--text-secondary)]'
                  }`}
                >
                  {formatTime12h(preset)}
                </button>
              );
            })}

            <button
              type="button"
              onClick={onTestCuteAlarm}
              className="apple-glass-btn min-h-[38px] px-3.5 rounded-full text-[12px] font-bold flex items-center gap-1.5 ml-auto cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              Test Ring
            </button>
          </div>
        </div>

        {/* Status + Accountability Rules */}
        <div className="min-subcard px-3.5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[12px]">
          <div className="flex items-center gap-2 min-w-0">
            <Droplets className="w-4 h-4 text-[var(--text)] shrink-0" />
            <span className="font-semibold text-[var(--text-secondary)]">
              {state.cuteAlarm.enabled && state.cuteAlarm.scheduledFor ? (
                <>
                  Armed for{' '}
                  <strong className="text-[var(--text)] font-mono-num">
                    {getRelativeLabel(state.cuteAlarm.scheduledFor.slice(0, 10), todayIso)} ·{' '}
                    {formatTime12h(state.cuteAlarm.time)}
                  </strong>{' '}
                  · Auto-stops after 3m
                </>
              ) : (
                'Optional · Off until you switch it on for your next morning'
              )}
            </span>
          </div>

          <span
            className={`text-[11px] font-bold font-mono-num shrink-0 ${
              state.cuteAlarm.consecutiveMisses >= 2
                ? 'text-[var(--danger)]'
                : state.cuteAlarm.consecutiveMisses === 1
                  ? 'text-[var(--flame-strong)]'
                  : 'text-[var(--text-tertiary)]'
            }`}
          >
            {state.cuteAlarm.consecutiveMisses >= 2
              ? 'Missed 2× · Streak reset'
              : state.cuteAlarm.consecutiveMisses === 1
                ? 'Missed 1× · Streak halved'
                : 'Miss 1× = ½ · Miss 2× = 0'}
          </span>
        </div>

        <p className="text-[11.5px] text-[var(--text-tertiary)]">
          No snooze or stop button while ringing — snap your glass of water before 3:00 runs out.
          Keep CalRing open or installed for loud wake-up sound.
        </p>
      </div>

      {/* MONTH REPORT SECTION (Transferred here in place of Rewards & Milestones) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 min-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                Monthly Report
              </p>
              <h2 className="text-[19px] font-extrabold tracking-tight">
                {monthSummary.monthTitle}
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onPrevMonth}
                aria-label="Previous Month"
                className="apple-glass-btn w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onNextMonth}
                aria-label="Next Month"
                className="apple-glass-btn w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Month KPI Strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="min-subcard p-3 text-center">
              <p className="text-[10px] font-bold uppercase text-[var(--text-tertiary)]">
                Avg kcal
              </p>
              <p className="text-[16px] font-extrabold mt-0.5 font-mono-num">
                {monthSummary.avgKcal !== null ? formatNumber(monthSummary.avgKcal) : '—'}
              </p>
            </div>
            <div className="min-subcard p-3 text-center">
              <p className="text-[10px] font-bold uppercase text-[var(--text-tertiary)]">
                Goal Hit
              </p>
              <p className="text-[16px] font-extrabold mt-0.5 text-[var(--green)] font-mono-num">
                {monthSummary.goalHitDays}d
              </p>
            </div>
            <div className="min-subcard p-3 text-center">
              <p className="text-[10px] font-bold uppercase text-[var(--text-tertiary)]">
                Plan %
              </p>
              <p className="text-[16px] font-extrabold mt-0.5 font-mono-num">
                {monthSummary.avgPlanPct !== null ? `${monthSummary.avgPlanPct}%` : '—'}
              </p>
            </div>
          </div>

          {/* Calendar Grid */}
          <div className="space-y-2">
            <div className="grid grid-cols-7 text-center text-[10.5px] font-bold text-[var(--text-tertiary)]">
              {WEEKDAYS.map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: monthSummary.startOffset }).map((_, idx) => (
                <div key={`blank-${idx}`} />
              ))}
              {monthSummary.cells.map((cell) => {
                const isSelected = cell.iso === selIso;
                const dotColor =
                  cell.status === 'hit'
                    ? 'bg-[var(--green)]'
                    : cell.status === 'partial'
                      ? 'bg-[var(--flame)]'
                      : cell.status === 'miss'
                        ? 'bg-[var(--border-strong)]'
                        : cell.status === 'future-planned'
                          ? 'border border-dashed border-[var(--text-tertiary)]'
                          : 'opacity-0';

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => onSelectHistoryDate(cell.iso)}
                    aria-label={`Inspect ${formatLongDate(cell.iso)}`}
                    className={`min-h-[42px] rounded-xl py-1.5 flex flex-col items-center justify-center gap-1 transition-all active:scale-90 cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : cell.isToday
                          ? 'bg-[var(--surface-2)] border border-[var(--text)]'
                          : cell.isFuture && cell.status === 'empty'
                            ? 'border border-dashed border-[var(--border)] text-[var(--text-tertiary)]'
                            : 'bg-[var(--surface-2)]'
                    }`}
                  >
                    <span className="text-[12px] font-bold leading-none font-mono-num">
                      {cell.dayNum}
                    </span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isSelected ? 'bg-[var(--accent-fg)]' : dotColor
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Selected Day Detailed Report */}
        <div className="lg:col-span-5 min-card p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                {getRelativeLabel(selIso, todayIso)}
              </p>
              <h3 className="text-[18px] font-extrabold">{formatLongDate(selIso)}</h3>
            </div>
            <button
              type="button"
              onClick={() => onEditDayInHome(selIso)}
              className="apple-glass-btn min-h-[36px] text-[12px] font-bold px-3 py-1.5 rounded-full flex items-center gap-0.5 cursor-pointer"
            >
              Edit Day
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="min-subcard p-2.5 text-center">
              <p className="text-[9.5px] font-bold uppercase text-[var(--text-tertiary)]">
                Eaten
              </p>
              <p className="text-[15px] font-extrabold mt-0.5 font-mono-num">
                {formatNumber(selStats.calories)}
              </p>
            </div>
            <div className="min-subcard p-2.5 text-center">
              <p className="text-[9.5px] font-bold uppercase text-[var(--text-tertiary)]">
                Target
              </p>
              <p className="text-[15px] font-extrabold mt-0.5 font-mono-num">
                {formatNumber(selDay.target)}
              </p>
            </div>
            <div className="min-subcard p-2.5 text-center">
              <p className="text-[9.5px] font-bold uppercase text-[var(--text-tertiary)]">
                Meals
              </p>
              <p className="text-[15px] font-extrabold mt-0.5 font-mono-num">
                {selStats.completedCount}/{selStats.totalPlanned}
              </p>
            </div>
          </div>

          {sortedSelMeals.length === 0 ? (
            <div className="min-subcard p-4 text-center text-[12.5px] text-[var(--text-secondary)]">
              No meals logged on this day yet.
            </div>
          ) : (
            <div className="space-y-1.5">
              {sortedSelMeals.map((m) => (
                <div
                  key={m.id}
                  className="min-subcard px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold truncate">{m.name}</p>
                    <p className="text-[11px] text-[var(--text-secondary)] font-mono-num">
                      {formatTime12h(m.time)} · {m.calories} kcal
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      m.eaten
                        ? 'bg-[var(--green-soft)] text-[var(--green)]'
                        : 'bg-[var(--surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {m.eaten ? 'Eaten' : isSelFuture ? 'Planned' : 'Pending'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Daily Calorie Target & Meal Plan Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-6 min-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-extrabold">Daily Calorie Target</h2>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Adjust surplus for clean weight gain
              </p>
            </div>
            <span className="text-[24px] font-extrabold font-mono-num">
              {formatNumber(state.targetCalories)}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                onUpdateTargetCalories(Math.max(1500, state.targetCalories - 50))
              }
              aria-label="Decrease target by 50"
              className="w-10 h-10 rounded-full min-subcard flex items-center justify-center active:scale-90 transition cursor-pointer shrink-0"
            >
              <Minus className="w-4 h-4" />
            </button>

            <input
              type="range"
              min={1500}
              max={4500}
              step={50}
              value={state.targetCalories}
              aria-label="Daily Calorie Target Slider"
              onChange={(e) => onUpdateTargetCalories(Number(e.target.value))}
              className="min-slider flex-1"
            />

            <button
              type="button"
              onClick={() =>
                onUpdateTargetCalories(Math.min(4500, state.targetCalories + 50))
              }
              aria-label="Increase target by 50"
              className="w-10 h-10 rounded-full min-subcard flex items-center justify-center active:scale-90 transition cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {CALORIE_PRESETS.map((preset) => {
              const isMatch = preset.kcal === state.targetCalories;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onUpdateTargetCalories(preset.kcal)}
                  className={`py-2.5 px-2 text-center rounded-2xl transition-all cursor-pointer border ${
                    isMatch
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                      : 'min-subcard border-transparent'
                  }`}
                >
                  <p
                    className={`text-[11px] font-semibold ${
                      isMatch ? 'opacity-80' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {preset.label}
                  </p>
                  <p className="text-[14.5px] font-extrabold font-mono-num mt-0.5">
                    {formatNumber(preset.kcal)}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[var(--border)] space-y-2">
            <div className="grid grid-cols-3 gap-1 min-subcard p-1">
              {SPLIT_KEYS.map((key) => {
                const isAct = key === state.macroSplit;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onUpdateMacroSplit(key)}
                    className={`min-h-[36px] rounded-xl text-[12px] font-bold transition-all cursor-pointer ${
                      isAct
                        ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {MACRO_SPLITS[key].label}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-between text-[12.5px] font-semibold text-[var(--text-secondary)] px-1 pt-0.5 font-mono-num">
              <span>Protein {macroTargets.protein}g</span>
              <span>Carbs {macroTargets.carbs}g</span>
              <span>Fat {macroTargets.fat}g</span>
            </div>
          </div>
        </div>

        {/* Daily Meal Schedule + Backup */}
        <div className="lg:col-span-6 space-y-4">
          <div className="min-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-extrabold">Meal Schedule</h2>
                <p className="text-[12px] text-[var(--text-secondary)] font-mono-num">
                  Planned:{' '}
                  <strong className="text-[var(--text)]">{formatNumber(plannedSum)} kcal</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenAddMeal}
                className="apple-glass-btn min-h-[36px] text-[12px] font-bold px-3 py-1.5 rounded-full flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New Slot
              </button>
            </div>

            {activeMeals.length === 0 ? (
              <div className="min-subcard p-4 text-center text-[12.5px] text-[var(--text-secondary)]">
                No meals added yet. Tap <strong>New Slot</strong> or scan your food to build your
                day.
              </div>
            ) : (
              <div className="space-y-2">
                {activeMeals.map((m) => (
                  <div
                    key={m.id}
                    className="min-subcard px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold truncate">{m.name}</p>
                      <p className="text-[11px] text-[var(--text-secondary)] font-mono-num">
                        {formatTime12h(m.time)} · {m.slot} · {m.calories} kcal
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteMeal(m.id)}
                      aria-label={`Remove ${m.name}`}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Personal History Backup & True Day-1 Reset */}
          <div className="min-card p-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="apple-glass-btn min-h-[38px] px-3.5 py-1.5 rounded-full text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="apple-glass-btn min-h-[38px] px-3.5 py-1.5 rounded-full text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Import
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportBackup(file);
                  e.target.value = '';
                }}
                className="hidden"
                aria-label="Import backup JSON"
              />
            </div>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="text-[12px] font-semibold text-[var(--text-tertiary)] hover:text-[var(--danger)] flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Day 1
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onResetDemo();
                    setConfirmReset(false);
                  }}
                  className="px-3 py-1 rounded-full text-[11.5px] font-bold bg-[var(--danger)] text-white cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1 rounded-full text-[11.5px] font-semibold min-subcard cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
