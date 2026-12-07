'use client';

import React from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Moon,
  Plus,
  ScanLine,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  DayLog,
  DayStats,
  MacroTargets,
  RingMode,
  StreakInfo,
  TrackerState,
} from '@/lib/types';
import {
  formatHumanDate,
  formatNumber,
  formatTime12h,
  getFirstName,
  getWeekStrip,
} from '@/lib/tracker';

interface HomeViewProps {
  state: TrackerState;
  todayIso: string;
  activeDate: string;
  day: DayLog;
  stats: DayStats;
  prevIso: string;
  prevDay: DayLog;
  prevStats: DayStats;
  macroTargets: MacroTargets;
  streak: StreakInfo;
  ringMode: RingMode;
  darkMode: boolean;
  onSelectDate: (iso: string) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onJumpToday: () => void;
  onToggleTheme: () => void;
  onOpenTargetModal: () => void;
  onOpenYesterdayReport: () => void;
  onToggleRingMode: () => void;
  onOpenScan: () => void;
  onOpenAddMeal: () => void;
  onToggleMeal: (mealId: string) => void;
  onDeleteMeal: (mealId: string) => void;
  onOpenStreakInfo: () => void;
}

export default function HomeView({
  state,
  todayIso,
  activeDate,
  day,
  stats,
  prevDay,
  prevStats,
  macroTargets,
  streak,
  ringMode,
  darkMode,
  onSelectDate,
  onPrevWeek,
  onNextWeek,
  onJumpToday,
  onToggleTheme,
  onOpenTargetModal,
  onOpenYesterdayReport,
  onToggleRingMode,
  onOpenScan,
  onOpenAddMeal,
  onToggleMeal,
  onDeleteMeal,
  onOpenStreakInfo,
}: HomeViewProps) {
  const isToday = activeDate === todayIso;
  const isFuture = activeDate > todayIso;
  const firstName = getFirstName(state.displayName);
  const hasPrevHistory = prevStats.calories > 0 || prevStats.totalPlanned > 0;

  const weekDays = getWeekStrip(activeDate, todayIso, state.days);

  const circumference = 2 * Math.PI * 46;
  const ratio = day.target > 0 ? stats.calories / day.target : 0;
  const clampedRatio = Math.min(1, Math.max(0, ratio));
  const offset = circumference * (1 - clampedRatio);

  const diff = day.target - stats.calories;
  const isSurplusReached = diff <= 0;

  const sortedMeals = [...day.meals].sort((a, b) => a.time.localeCompare(b.time));

  const proteinPct = Math.min(100, (stats.protein / Math.max(1, macroTargets.protein)) * 100);
  const carbsPct = Math.min(100, (stats.carbs / Math.max(1, macroTargets.carbs)) * 100);
  const fatPct = Math.min(100, (stats.fat / Math.max(1, macroTargets.fat)) * 100);

  return (
    <div className="space-y-4">
      {/* Minimalist Top Bar: Personalized Welcome + Fire Streak Pill beside Light/Dark Toggle */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[26px] sm:text-[30px] font-extrabold tracking-tight leading-tight truncate">
            Welcome, {firstName}
          </h1>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-[12.5px] font-medium text-[var(--text-secondary)]">
              {isToday ? 'Today' : isFuture ? 'Planned' : 'Past Log'} ·{' '}
              {formatHumanDate(activeDate)}
            </span>
            {!isToday && (
              <button
                type="button"
                onClick={onJumpToday}
                className="text-[12px] font-bold text-[var(--text)] underline underline-offset-2 cursor-pointer"
              >
                Today
              </button>
            )}
          </div>
        </div>

        {/* Right Controls: Fire Streak Pill RIGHT BESIDE Dark/Light Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenStreakInfo}
            aria-label={`Fire streak ${streak.count} days (${streak.status})`}
            title={
              streak.status === 'halved'
                ? '1 day missed — fire streak halved! Complete today to restore.'
                : streak.status === 'zero'
                  ? '2+ days missed — complete today to ignite a new streak.'
                  : `${streak.count}-day consistent fire streak`
            }
            className="apple-glass-btn min-h-[42px] px-3.5 py-1.5 rounded-full flex items-center gap-1.5 cursor-pointer"
          >
            <span className="relative flex items-center justify-center">
              <Flame
                className={`w-[18px] h-[18px] transition-all ${
                  streak.status === 'zero'
                    ? 'text-[var(--text-tertiary)] opacity-55'
                    : streak.status === 'halved'
                      ? 'text-[var(--flame)] opacity-70'
                      : 'text-[var(--flame-strong)] fill-[var(--flame)]'
                }`}
              />
            </span>
            <span className="text-[14px] font-extrabold font-mono-num leading-none">
              {streak.count}
            </span>
            {streak.status === 'halved' && (
              <span className="text-[10px] font-bold text-[var(--flame-strong)] leading-none">
                ½
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="apple-glass-btn w-[42px] h-[42px] rounded-full flex items-center justify-center cursor-pointer"
          >
            {darkMode ? (
              <Sun className="w-[18px] h-[18px] text-[var(--text)]" />
            ) : (
              <Moon className="w-[18px] h-[18px] text-[var(--text)]" />
            )}
          </button>
        </div>
      </div>

      {/* Horizontal 7-Day Date Strip (Inspired by Reference Image 3 - Cal AI) */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onPrevWeek}
          aria-label="Previous week"
          className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-2)] active:scale-90 transition cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-7 gap-1 flex-1">
          {weekDays.map((d) => {
            const isSelected = d.iso === activeDate;
            const ringR = 16;
            const ringC = 2 * Math.PI * ringR;
            const ringOff = ringC * (1 - d.pct / 100);
            return (
              <button
                key={d.iso}
                type="button"
                onClick={() => onSelectDate(d.iso)}
                aria-label={`Select ${formatHumanDate(d.iso)}`}
                aria-pressed={isSelected}
                className={`py-2 rounded-2xl flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--surface)] shadow-sm border border-[var(--border)]'
                    : 'hover:bg-[var(--surface)]/60'
                }`}
              >
                <span
                  className={`text-[11px] font-semibold leading-none ${
                    isSelected ? 'text-[var(--text)]' : 'text-[var(--text-tertiary)]'
                  }`}
                >
                  {d.shortDay}
                </span>
                <div className="relative w-9 h-9 flex items-center justify-center">
                  <svg width="36" height="36" viewBox="0 0 38 38" className="-rotate-90">
                    <circle
                      cx="19"
                      cy="19"
                      r={ringR}
                      fill="none"
                      stroke="var(--border)"
                      strokeWidth="2.5"
                      strokeDasharray={d.isFuture ? '3 3' : undefined}
                    />
                    {d.hasData && (
                      <circle
                        cx="19"
                        cy="19"
                        r={ringR}
                        fill="none"
                        stroke={d.pct >= 85 ? 'var(--green)' : 'var(--accent)'}
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeDasharray={ringC.toFixed(1)}
                        strokeDashoffset={ringOff.toFixed(1)}
                      />
                    )}
                  </svg>
                  <span
                    className={`absolute text-[12.5px] font-bold font-mono-num ${
                      isSelected
                        ? 'text-[var(--text)]'
                        : d.isFuture
                          ? 'text-[var(--text-tertiary)]'
                          : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {d.dayNum}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onNextWeek}
          aria-label="Next week"
          className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-2)] active:scale-90 transition cursor-pointer shrink-0"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Main Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column: Minimalist Hero Calorie Ring + 3 Macro Cards + Yesterday Bar */}
        <div className="lg:col-span-6 space-y-3.5">
          {/* Hero Calorie Card (Matching Reference Image 3 - Cal AI) */}
          <div className="min-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="text-left">
                <button
                  type="button"
                  onClick={onToggleRingMode}
                  aria-label="Switch between calories eaten and calories remaining"
                  className="text-left focus:outline-none cursor-pointer group block"
                >
                  <div className="flex items-baseline gap-1 font-mono-num">
                    <span className="text-[38px] sm:text-[42px] font-extrabold tracking-tight leading-none">
                      {ringMode === 'eaten'
                        ? formatNumber(stats.calories)
                        : formatNumber(Math.abs(diff))}
                    </span>
                    <span className="text-[16px] font-semibold text-[var(--text-tertiary)]">
                      /{formatNumber(day.target)}
                    </span>
                  </div>
                  <p className="text-[13.5px] font-medium text-[var(--text-secondary)] mt-1.5">
                    {ringMode === 'eaten'
                      ? 'Calories eaten'
                      : isSurplusReached
                        ? 'Calories surplus'
                        : 'Calories left'}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={onOpenTargetModal}
                  className="mt-2.5 text-[11.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text)] underline underline-offset-2 cursor-pointer"
                >
                  Daily target: {formatNumber(day.target)} kcal
                </button>
              </div>

              {/* Crisp Monochrome Calorie Ring with Centered Flame */}
              <button
                type="button"
                onClick={onToggleRingMode}
                aria-label="Toggle calorie ring display"
                className="relative w-[112px] h-[112px] flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
              >
                <svg width="112" height="112" viewBox="0 0 112 112" className="-rotate-90">
                  <circle
                    cx="56"
                    cy="56"
                    r="46"
                    fill="none"
                    stroke="var(--surface-2)"
                    strokeWidth="9"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r="46"
                    fill="none"
                    stroke={ratio >= 0.95 ? 'var(--green)' : 'var(--accent)'}
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={circumference.toFixed(2)}
                    strokeDashoffset={offset.toFixed(2)}
                    className="ring-progress"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <Flame className="w-6 h-6 text-[var(--text)] fill-[var(--text)]" />
                </div>
              </button>
            </div>

            {/* Compact Yesterday Report Strip (or Day-1 Fresh Start Strip) */}
            {!hasPrevHistory && isToday ? (
              <button
                type="button"
                onClick={onOpenScan}
                className="w-full min-subcard px-3.5 py-2.5 flex items-center justify-between gap-2 text-left active:scale-[0.99] transition-transform cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--green)] shrink-0">
                    Fresh Start
                  </span>
                  <span className="text-[12.5px] font-semibold text-[var(--text-secondary)] truncate">
                    Scan or add your first meal to start your streak
                  </span>
                </div>
                <span className="text-[12px] font-bold text-[var(--text)] flex items-center gap-0.5 shrink-0">
                  Scan
                  <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenYesterdayReport}
                className="w-full min-subcard px-3.5 py-2.5 flex items-center justify-between gap-2 text-left active:scale-[0.99] transition-transform cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] shrink-0">
                    {isToday ? 'Yesterday' : 'Prev Day'}
                  </span>
                  <span className="text-[12.5px] font-bold font-mono-num truncate">
                    {formatNumber(prevStats.calories)} / {formatNumber(prevDay.target)} kcal
                  </span>
                  <span className="text-[11.5px] text-[var(--text-secondary)] font-mono-num hidden sm:inline">
                    · {prevStats.completedCount}/{prevStats.totalPlanned} meals
                  </span>
                </div>
                <span className="text-[12px] font-bold text-[var(--text-secondary)] flex items-center gap-0.5 shrink-0">
                  Report
                  <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </button>
            )}
          </div>

          {/* 3 Minimalist Macro Cards (Matching Reference Image 3) */}
          <div className="grid grid-cols-3 gap-2.5">
            {[
              {
                label: 'Protein',
                val: stats.protein,
                goal: macroTargets.protein,
                pct: proteinPct,
              },
              {
                label: 'Carbs',
                val: stats.carbs,
                goal: macroTargets.carbs,
                pct: carbsPct,
              },
              {
                label: 'Fat',
                val: stats.fat,
                goal: macroTargets.fat,
                pct: fatPct,
              },
            ].map((m) => (
              <div key={m.label} className="min-card p-3.5 space-y-2">
                <p className="text-[14px] sm:text-[15px] font-extrabold font-mono-num leading-none">
                  {m.val}
                  <span className="text-[11.5px] font-semibold text-[var(--text-tertiary)]">
                    /{m.goal}g
                  </span>
                </p>
                <p className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                  {m.label} eaten
                </p>
                <div className="h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
                    style={{ width: `${m.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Minimalist Daily Meal Plan Progress Bar */}
          <div className="min-card p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[14.5px] font-bold">Daily Meal Plan</h2>
                <p className="text-[12px] text-[var(--text-secondary)] font-mono-num">
                  {stats.totalPlanned === 0
                    ? `Goal: ~${state.mealsPerDayTarget} meals/day · Start logging`
                    : stats.completedCount === stats.totalPlanned
                      ? 'All planned meals completed'
                      : `${stats.completedCount} of ${stats.totalPlanned} meals ticked`}
                </p>
              </div>
              <span className="text-[13px] font-extrabold font-mono-num text-[var(--text)]">
                {stats.planPct}%
              </span>
            </div>

            <div
              className="grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, sortedMeals.length)}, minmax(0, 1fr))`,
              }}
            >
              {sortedMeals.length === 0 ? (
                <div className="h-1.5 rounded-full bg-[var(--surface-2)]" />
              ) : (
                sortedMeals.map((meal) => (
                  <div
                    key={meal.id}
                    className={`h-1.5 rounded-full transition-colors duration-300 ${
                      meal.eaten ? 'bg-[var(--green)]' : 'bg-[var(--surface-2)]'
                    }`}
                  />
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Timely Meals List */}
        <div className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 className="text-[16px] sm:text-[17px] font-extrabold tracking-tight truncate">
              {isToday
                ? "Today's Meals"
                : isFuture
                  ? `Planned (${formatHumanDate(activeDate)})`
                  : `Meals (${formatHumanDate(activeDate)})`}
            </h2>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenScan}
                className="apple-glass-btn min-h-[38px] px-3 py-1.5 rounded-full text-[12px] font-bold whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
              >
                <ScanLine className="w-3.5 h-3.5" />
                Scan
              </button>
              <button
                type="button"
                onClick={onOpenAddMeal}
                className="apple-glass-btn min-h-[38px] px-3 py-1.5 rounded-full text-[12px] font-bold whitespace-nowrap flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </div>

          {sortedMeals.length === 0 ? (
            <div className="min-card p-6 text-center space-y-4">
              <div className="space-y-1">
                <p className="text-[15.5px] font-extrabold">
                  {isToday ? 'Ready for your first meal' : 'No meals logged for this day'}
                </p>
                <p className="text-[13px] text-[var(--text-secondary)] max-w-xs mx-auto">
                  Scan your plate with the live camera or add a meal slot to start filling your{' '}
                  <span className="font-mono-num font-semibold text-[var(--text)]">
                    {formatNumber(day.target)} kcal
                  </span>{' '}
                  ring.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2.5 pt-0.5">
                <button
                  type="button"
                  onClick={onOpenScan}
                  className="min-h-[42px] px-4 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-[13px] font-bold flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer shadow-sm"
                >
                  <ScanLine className="w-4 h-4" />
                  Scan Food
                </button>
                <button
                  type="button"
                  onClick={onOpenAddMeal}
                  className="apple-glass-btn min-h-[42px] px-4 rounded-full text-[13px] font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Meal
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sortedMeals.map((meal) => (
                <div
                  key={meal.id}
                  className={`min-card px-4 py-3 flex items-center justify-between gap-3 transition-opacity ${
                    meal.eaten ? 'opacity-75' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-[var(--text-secondary)] font-mono-num">
                        {formatTime12h(meal.time)}
                      </span>
                      <span className="text-[11px] font-medium text-[var(--text-tertiary)] truncate">
                        · {meal.slot}
                      </span>
                      {meal.scanned && (
                        <span className="text-[10.5px] font-semibold text-[var(--green)]">
                          · Scanned
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-[14.5px] font-bold mt-0.5 leading-snug ${
                        meal.eaten ? 'line-through text-[var(--text-secondary)]' : ''
                      }`}
                    >
                      {meal.name}
                    </p>
                    <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 font-mono-num">
                      <strong className="text-[var(--text)]">{meal.calories} kcal</strong> · P{' '}
                      {meal.protein}g · C {meal.carbs}g · F {meal.fat}g
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onDeleteMeal(meal.id)}
                      aria-label={`Delete ${meal.name}`}
                      className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--danger)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleMeal(meal.id)}
                      aria-label={`Mark ${meal.name} as ${meal.eaten ? 'not eaten' : 'eaten'}`}
                      aria-pressed={meal.eaten}
                      className="w-11 h-11 rounded-full flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                    >
                      <span
                        className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-all ${
                          meal.eaten
                            ? 'bg-[var(--accent)] border-[var(--accent)]'
                            : 'border-[var(--border-strong)] bg-transparent'
                        }`}
                      >
                        <Check
                          className={`w-3.5 h-3.5 text-[var(--accent-fg)] stroke-[3] transition-all ${
                            meal.eaten ? 'opacity-100 scale-100' : 'opacity-0 scale-50'
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
