'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import confetti from 'canvas-confetti';
import {
  BarChart3,
  Camera,
  Flame,
  Home,
  Moon,
  Plus,
  Sun,
  User,
} from 'lucide-react';
import type { MacroSplitKey, TabId, TrackerState } from '@/lib/types';
import {
  addDaysISO,
  computeDayStats,
  computeFireStreak,
  computeMonthSummary,
  formatShortMonthDay,
  getDefaultState,
  getMacroTargets,
  getOrCreateDay,
  getTodayISO,
  normalizeLoadedState,
  parseISO,
} from '@/lib/tracker';
import { loadTrackerState, saveTrackerState } from '@/lib/storage';
import HomeView from './HomeView';
import ProgressView from './ProgressView';
import ProfileView from './ProfileView';
import ScanCameraModal from './ScanCameraModal';
import {
  AddMealModal,
  LogWeightModal,
  PlusActionMenu,
  QuickTargetModal,
  StreakInfoModal,
  WeightGoalModal,
} from './Modals';

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: React.ElementType }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
  { id: 'profile', label: 'Profile', icon: User },
];

export default function CalRingApp() {
  const [todayIso] = useState<string>(() => getTodayISO());
  const [state, setState] = useState<TrackerState>(() => getDefaultState(getTodayISO()));
  const [hydrated, setHydrated] = useState<boolean>(false);

  const [tab, setTab] = useState<TabId>('home');
  const [scanOpen, setScanOpen] = useState<boolean>(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState<boolean>(false);
  const [addMealOpen, setAddMealOpen] = useState<boolean>(false);
  const [logWeightOpen, setLogWeightOpen] = useState<boolean>(false);
  const [weightGoalOpen, setWeightGoalOpen] = useState<boolean>(false);
  const [targetModalOpen, setTargetModalOpen] = useState<boolean>(false);
  const [streakInfoOpen, setStreakInfoOpen] = useState<boolean>(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  // Hydrate persisted history from localStorage cleanly without synchronous setState in effect
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      const loaded = loadTrackerState(todayIso);
      setState(loaded);
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, [todayIso]);

  // Persist every change after hydration
  useEffect(() => {
    if (!hydrated) return;
    saveTrackerState(state);
  }, [state, hydrated]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.darkMode]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Derived data
  const activeDay = useMemo(
    () => getOrCreateDay(state, state.activeDate),
    [state]
  );
  const activeStats = useMemo(() => computeDayStats(activeDay), [activeDay]);

  const prevIso = useMemo(
    () => addDaysISO(state.activeDate, -1),
    [state.activeDate]
  );
  const prevDay = useMemo(
    () => getOrCreateDay(state, prevIso),
    [state, prevIso]
  );
  const prevStats = useMemo(() => computeDayStats(prevDay), [prevDay]);

  const macroTargets = useMemo(
    () => getMacroTargets(activeDay.target, state.macroSplit),
    [activeDay.target, state.macroSplit]
  );

  const streak = useMemo(
    () => computeFireStreak(state.days, todayIso),
    [state.days, todayIso]
  );

  const monthSummary = useMemo(
    () =>
      computeMonthSummary(state, state.calendarYear, state.calendarMonth, todayIso),
    [state, todayIso]
  );

  const latestWeight = state.weeklyWeights.length
    ? state.weeklyWeights[state.weeklyWeights.length - 1].kg
    : state.startWeight;

  // Handlers
  const handleSelectDate = useCallback((iso: string) => {
    setState((prev) => {
      const nextDays = prev.days[iso]
        ? prev.days
        : { ...prev.days, [iso]: getOrCreateDay(prev, iso) };
      return { ...prev, activeDate: iso, days: nextDays };
    });
  }, []);

  const handleShiftWeek = useCallback((deltaDays: number) => {
    setState((prev) => {
      const nextIso = addDaysISO(prev.activeDate, deltaDays);
      const nextDays = prev.days[nextIso]
        ? prev.days
        : { ...prev.days, [nextIso]: getOrCreateDay(prev, nextIso) };
      return { ...prev, activeDate: nextIso, days: nextDays };
    });
  }, []);

  const handleJumpToday = useCallback(() => {
    handleSelectDate(todayIso);
  }, [handleSelectDate, todayIso]);

  const handleToggleTheme = useCallback(() => {
    setState((prev) => ({ ...prev, darkMode: !prev.darkMode }));
  }, []);

  const handleToggleRingMode = useCallback(() => {
    setState((prev) => ({
      ...prev,
      ringMode: prev.ringMode === 'eaten' ? 'left' : 'eaten',
    }));
  }, []);

  const handleToggleMeal = useCallback(
    (mealId: string) => {
      let celebrate = false;
      setState((prev) => {
        const day = getOrCreateDay(prev, prev.activeDate);
        const beforeStats = computeDayStats(day);
        const updatedMeals = day.meals.map((m) =>
          m.id === mealId ? { ...m, eaten: !m.eaten } : m
        );
        const updatedDay = { ...day, meals: updatedMeals };
        const afterStats = computeDayStats(updatedDay);

        if (
          (afterStats.completedCount === afterStats.totalPlanned &&
            beforeStats.completedCount < beforeStats.totalPlanned) ||
          (afterStats.calories >= updatedDay.target &&
            beforeStats.calories < updatedDay.target)
        ) {
          celebrate = true;
        }

        return {
          ...prev,
          days: {
            ...prev.days,
            [prev.activeDate]: updatedDay,
          },
        };
      });

      if (celebrate) {
        confetti({
          particleCount: 45,
          spread: 58,
          origin: { y: 0.7 },
          colors: ['#111111', '#1F7A38', '#F59E0B', '#D4D4D8'],
        });
        showToast('Daily goal hit — fire streak locked in');
      }
    },
    [showToast]
  );

  const handleDeleteMeal = useCallback(
    (mealId: string) => {
      setState((prev) => {
        const day = getOrCreateDay(prev, prev.activeDate);
        const updatedMeals = day.meals.filter((m) => m.id !== mealId);
        return {
          ...prev,
          days: {
            ...prev.days,
            [prev.activeDate]: { ...day, meals: updatedMeals },
          },
        };
      });
      showToast('Meal removed');
    },
    [showToast]
  );

  const handleAddMeal = useCallback(
    (payload: {
      name: string;
      slot: string;
      time: string;
      calories: number;
      protein: number;
      carbs: number;
      fat: number;
      eaten: boolean;
      saveToTemplate: boolean;
    }) => {
      const id = `meal-${Date.now()}`;
      setState((prev) => {
        const day = getOrCreateDay(prev, prev.activeDate);
        const newMeal = {
          id,
          name: payload.name,
          slot: payload.slot,
          time: payload.time,
          calories: payload.calories,
          protein: payload.protein,
          carbs: payload.carbs,
          fat: payload.fat,
          eaten: payload.eaten,
        };
        const nextTemplate = payload.saveToTemplate
          ? [
              ...prev.mealTemplate,
              {
                id: `tpl-${Date.now()}`,
                name: payload.name,
                slot: payload.slot,
                time: payload.time,
                calories: payload.calories,
                protein: payload.protein,
                carbs: payload.carbs,
                fat: payload.fat,
              },
            ]
          : prev.mealTemplate;

        return {
          ...prev,
          mealTemplate: nextTemplate,
          days: {
            ...prev.days,
            [prev.activeDate]: {
              ...day,
              meals: [...day.meals, newMeal],
            },
          },
        };
      });
      showToast(`Added ${payload.name} (${payload.calories} kcal)`);
    },
    [showToast]
  );

  const handleLogScannedMeal = useCallback(
    (payload: {
      name: string;
      slot: string;
      time: string;
      calories: number;
      protein: number;
      carbs: number;
      fat: number;
    }) => {
      setState((prev) => {
        const day = getOrCreateDay(prev, prev.activeDate);
        const scannedMeal = {
          id: `scan-${Date.now()}`,
          name: payload.name,
          slot: payload.slot,
          time: payload.time,
          calories: payload.calories,
          protein: payload.protein,
          carbs: payload.carbs,
          fat: payload.fat,
          eaten: true,
          scanned: true,
        };
        return {
          ...prev,
          days: {
            ...prev.days,
            [prev.activeDate]: {
              ...day,
              meals: [...day.meals, scannedMeal],
            },
          },
        };
      });
      setTab('home');
      showToast(`Logged ${payload.name} (+${payload.calories} kcal)`);
    },
    [showToast]
  );

  const handleLogWeight = useCallback(
    (kg: number) => {
      setState((prev) => {
        const label = formatShortMonthDay(todayIso);
        const existingIdx = prev.weeklyWeights.findIndex((w) => w.iso === todayIso);
        const nextWeights = [...prev.weeklyWeights];
        if (existingIdx >= 0) {
          nextWeights[existingIdx] = { ...nextWeights[existingIdx], kg };
        } else {
          nextWeights.push({
            id: `w-${Date.now()}`,
            iso: todayIso,
            label,
            date: label,
            kg,
          });
        }
        nextWeights.sort((a, b) => a.iso.localeCompare(b.iso));
        return { ...prev, weeklyWeights: nextWeights };
      });
      showToast(`Weight logged: ${kg.toFixed(1)} kg`);
    },
    [todayIso, showToast]
  );

  const handleUpdateWeightGoal = useCallback(
    (startWeight: number, goalWeight: number) => {
      setState((prev) => ({ ...prev, startWeight, goalWeight }));
      showToast(`Goal updated to ${goalWeight.toFixed(1)} kg`);
    },
    [showToast]
  );

  const handleUpdateTargetCalories = useCallback(
    (kcal: number) => {
      const clamped = Math.max(1500, Math.min(4500, Math.round(kcal / 50) * 50));
      setState((prev) => {
        const nextDays = { ...prev.days };
        for (const [iso, d] of Object.entries(nextDays)) {
          if (iso >= todayIso || iso === prev.activeDate) {
            nextDays[iso] = { ...d, target: clamped };
          }
        }
        return { ...prev, targetCalories: clamped, days: nextDays };
      });
    },
    [todayIso]
  );

  const handleUpdateMacroSplit = useCallback((macroSplit: MacroSplitKey) => {
    setState((prev) => ({ ...prev, macroSplit }));
  }, []);

  const handleOpenYesterdayReport = useCallback(() => {
    const dt = parseISO(prevIso);
    setState((prev) => ({
      ...prev,
      selectedHistoryDate: prevIso,
      calendarYear: dt.getFullYear(),
      calendarMonth: dt.getMonth(),
    }));
    setTab('profile');
  }, [prevIso]);

  const handleShiftMonth = useCallback((delta: number) => {
    setState((prev) => {
      const dt = new Date(prev.calendarYear, prev.calendarMonth + delta, 1);
      return {
        ...prev,
        calendarYear: dt.getFullYear(),
        calendarMonth: dt.getMonth(),
      };
    });
  }, []);

  const handleSelectHistoryDate = useCallback((iso: string) => {
    setState((prev) => ({ ...prev, selectedHistoryDate: iso }));
  }, []);

  const handleEditDayInHome = useCallback(
    (iso: string) => {
      handleSelectDate(iso);
      setTab('home');
    },
    [handleSelectDate]
  );

  const handleExportBackup = useCallback(() => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `calring-rick-backup-${todayIso}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Backup exported');
  }, [state, todayIso, showToast]);

  const handleImportBackup = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed: unknown = JSON.parse(String(reader.result || '{}'));
          const normalized = normalizeLoadedState(parsed, todayIso);
          setState(normalized);
          showToast('Backup restored');
        } catch {
          showToast('Invalid backup file');
        }
      };
      reader.readAsText(file);
    },
    [todayIso, showToast]
  );

  const handleResetDemo = useCallback(() => {
    const fresh = getDefaultState(todayIso);
    setState(fresh);
    showToast('Tracker reset');
  }, [todayIso, showToast]);

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)] flex flex-col md:flex-row">
      {/* Desktop Minimalist Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-[236px] md:fixed md:inset-y-0 md:left-0 z-30 border-r border-[var(--border)] bg-[var(--surface)]/85 backdrop-blur-xl px-4 py-6 justify-between">
        <div className="space-y-6">
          {/* Brand */}
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center">
                <Flame className="w-4 h-4 fill-current" />
              </span>
              <span className="text-[17px] font-extrabold tracking-tight">CalRing</span>
            </div>
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={state.darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="apple-glass-btn w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
            >
              {state.darkMode ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Primary Actions */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setScanOpen(true)}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[13.5px] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer shadow-sm"
            >
              <Camera className="w-4 h-4" />
              Scan Food
            </button>
            <button
              type="button"
              onClick={() => setPlusMenuOpen(true)}
              className="w-full min-h-[42px] px-4 rounded-2xl apple-glass-btn font-bold text-[13px] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Quick Actions
            </button>
          </div>

          {/* 3-Tab Navigation */}
          <nav aria-label="Primary navigation" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-[44px] px-3.5 rounded-2xl flex items-center gap-3 text-[14px] font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--surface-2)] text-[var(--text)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-2)]/60 hover:text-[var(--text)]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Fire Streak Summary */}
        <button
          type="button"
          onClick={() => setStreakInfoOpen(true)}
          className="min-subcard p-3.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-90 transition-opacity"
        >
          <div className="flex items-center gap-2.5">
            <Flame
              className={`w-5 h-5 ${
                streak.status === 'zero'
                  ? 'text-[var(--text-tertiary)] opacity-55'
                  : streak.status === 'halved'
                    ? 'text-[var(--flame)] opacity-75'
                    : 'text-[var(--flame-strong)] fill-[var(--flame)]'
              }`}
            />
            <div>
              <p className="text-[13px] font-extrabold font-mono-num leading-tight">
                {streak.count}d Streak
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {streak.status === 'halved'
                  ? 'Half flame (1d miss)'
                  : streak.status === 'zero'
                    ? 'Complete today'
                    : 'Active fire'}
              </p>
            </div>
          </div>
        </button>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 md:pl-[236px] min-w-0">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-28 md:pb-12">
          <AnimatePresence mode="wait">
            {tab === 'home' && (
              <motion.div
                key="home"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
              >
                <HomeView
                  state={state}
                  todayIso={todayIso}
                  activeDate={state.activeDate}
                  day={activeDay}
                  stats={activeStats}
                  prevIso={prevIso}
                  prevDay={prevDay}
                  prevStats={prevStats}
                  macroTargets={macroTargets}
                  streak={streak}
                  ringMode={state.ringMode}
                  darkMode={state.darkMode}
                  onSelectDate={handleSelectDate}
                  onPrevWeek={() => handleShiftWeek(-7)}
                  onNextWeek={() => handleShiftWeek(7)}
                  onJumpToday={handleJumpToday}
                  onToggleTheme={handleToggleTheme}
                  onOpenTargetModal={() => setTargetModalOpen(true)}
                  onOpenYesterdayReport={handleOpenYesterdayReport}
                  onToggleRingMode={handleToggleRingMode}
                  onOpenScan={() => setScanOpen(true)}
                  onOpenAddMeal={() => setAddMealOpen(true)}
                  onToggleMeal={handleToggleMeal}
                  onDeleteMeal={handleDeleteMeal}
                  onOpenStreakInfo={() => setStreakInfoOpen(true)}
                />
              </motion.div>
            )}

            {tab === 'progress' && (
              <motion.div
                key="progress"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
              >
                <ProgressView
                  state={state}
                  todayIso={todayIso}
                  streak={streak}
                  onOpenLogWeight={() => setLogWeightOpen(true)}
                  onOpenWeightGoal={() => setWeightGoalOpen(true)}
                />
              </motion.div>
            )}

            {tab === 'profile' && (
              <motion.div
                key="profile"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
              >
                <ProfileView
                  state={state}
                  todayIso={todayIso}
                  streak={streak}
                  monthSummary={monthSummary}
                  macroTargets={macroTargets}
                  onPrevMonth={() => handleShiftMonth(-1)}
                  onNextMonth={() => handleShiftMonth(1)}
                  onSelectHistoryDate={handleSelectHistoryDate}
                  onEditDayInHome={handleEditDayInHome}
                  onUpdateTargetCalories={handleUpdateTargetCalories}
                  onUpdateMacroSplit={handleUpdateMacroSplit}
                  onOpenAddMeal={() => setAddMealOpen(true)}
                  onDeleteMeal={handleDeleteMeal}
                  onOpenWeightGoal={() => setWeightGoalOpen(true)}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                  onResetDemo={handleResetDemo}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Mobile Floating Apple Liquid Glass Pill Nav + Floating "+" Action Button (Matching Reference Image 2) */}
      <div className="md:hidden fixed bottom-4 left-4 right-4 z-[60] flex items-center justify-between gap-3 max-w-md mx-auto pb-[env(safe-area-inset-bottom)] pointer-events-none">
        <nav
          aria-label="Mobile navigation"
          className="apple-glass rounded-full p-1.5 flex-1 grid grid-cols-3 pointer-events-auto"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPlusMenuOpen(false);
                  setTab(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[46px] rounded-full flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--surface-2)] text-[var(--text)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className="text-[10.5px] font-bold leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setPlusMenuOpen((v) => !v)}
          aria-label={plusMenuOpen ? 'Close quick actions' : 'Open quick actions'}
          aria-expanded={plusMenuOpen}
          className="pointer-events-auto w-[58px] h-[58px] rounded-full bg-[var(--accent)] text-[var(--accent-fg)] shadow-xl border border-white/15 flex items-center justify-center active:scale-90 transition-transform shrink-0 cursor-pointer"
        >
          <Plus
            className={`w-6 h-6 stroke-[2.5] transition-transform duration-200 ${
              plusMenuOpen ? 'rotate-45' : ''
            }`}
          />
        </button>
      </div>

      {/* Full-Screen Live Camera Food Scanner Modal */}
      <ScanCameraModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onLogScannedMeal={handleLogScannedMeal}
      />

      {/* Apple Liquid Glass "+" Quick-Action Menu */}
      <PlusActionMenu
        open={plusMenuOpen}
        onClose={() => setPlusMenuOpen(false)}
        onScanFood={() => setScanOpen(true)}
        onAddMeal={() => setAddMealOpen(true)}
        onLogWeight={() => setLogWeightOpen(true)}
        onEditTarget={() => setTargetModalOpen(true)}
      />

      {/* Modals */}
      <AddMealModal
        open={addMealOpen}
        onClose={() => setAddMealOpen(false)}
        onSubmit={handleAddMeal}
      />

      <LogWeightModal
        open={logWeightOpen}
        latestWeight={latestWeight}
        goalWeight={state.goalWeight}
        onClose={() => setLogWeightOpen(false)}
        onSubmit={handleLogWeight}
      />

      <WeightGoalModal
        open={weightGoalOpen}
        startWeight={state.startWeight}
        goalWeight={state.goalWeight}
        onClose={() => setWeightGoalOpen(false)}
        onSubmit={handleUpdateWeightGoal}
      />

      <QuickTargetModal
        open={targetModalOpen}
        targetCalories={state.targetCalories}
        macroSplit={state.macroSplit}
        onClose={() => setTargetModalOpen(false)}
        onUpdateTargetCalories={handleUpdateTargetCalories}
        onUpdateMacroSplit={handleUpdateMacroSplit}
      />

      <StreakInfoModal
        open={streakInfoOpen}
        streak={streak}
        onClose={() => setStreakInfoOpen(false)}
      />

      {/* Minimalist Floating Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            role="status"
            aria-live="polite"
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[90] px-4 py-2.5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-[13px] font-bold shadow-xl pointer-events-none whitespace-nowrap"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
