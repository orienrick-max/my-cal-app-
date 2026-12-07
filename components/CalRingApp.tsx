'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import confetti from 'canvas-confetti';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  BarChart3,
  Camera,
  Flame,
  Home,
  Loader2,
  Moon,
  Plus,
  Sun,
  User,
} from 'lucide-react';
import type {
  MacroSplitKey,
  OnboardingAnswers,
  TabId,
  TrackerState,
  UserAccountInfo,
  WeightEntry,
} from '@/lib/types';
import {
  CUTE_ALARM_RING_DURATION_SEC,
  addDaysISO,
  applyOnboardingToState,
  computeDayStats,
  computeFireStreak,
  computeMonthSummary,
  computeNextAlarmScheduledFor,
  evaluateAlarmTrigger,
  formatShortMonthDay,
  formatTime12h,
  getFreshState,
  getMacroTargets,
  getOrCreateDay,
  getTodayISO,
  normalizeLoadedState,
  parseISO,
  parseScheduledForLocal,
  recordCuteAlarmCompleted,
  recordCuteAlarmMissed,
} from '@/lib/tracker';
import { cuteAlarmAudio } from '@/lib/alarmAudio';
import {
  clearCachedUserState,
  loadCachedUserState,
  saveCachedUserState,
} from '@/lib/storage';
import { auth, googleProvider, testFirestoreConnection } from '@/lib/firebase';
import {
  importBackupToCloud,
  loadUserCloudState,
  resetUserCloudData,
  saveDayLogToCloud,
  saveWeightLogToCloud,
  updateUserProfileFields,
} from '@/lib/cloudSync';
import { AppErrorBoundary, AuthGate } from './AuthGate';
import OnboardingFlow from './OnboardingFlow';
import HomeView from './HomeView';
import ProgressView from './ProgressView';
import ProfileView from './ProfileView';
import ScanCameraModal from './ScanCameraModal';
import CuteAlarmRingingModal from './CuteAlarmRingingModal';
import PWAInstallButton from './PWAInstallButton';
import { usePWAInstall } from '@/hooks/usePWAInstall';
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

function mapSignInError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Sign-in was canceled. Tap Continue with Google to try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Pop-up was blocked by your browser. Please allow pop-ups for this site and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not yet authorized in Firebase Authentication. Add it under Authentication → Settings → Authorized domains.';
  }
  return 'Could not sign in with Google right now. Please try again.';
}

function CalRingAppInner() {
  usePWAInstall();
  const [todayIso] = useState<string>(() => getTodayISO());
  const [state, setState] = useState<TrackerState>(() => getFreshState(getTodayISO()));
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [user, setUser] = useState<UserAccountInfo | null>(null);
  const [cloudLoading, setCloudLoading] = useState<boolean>(false);
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [savingOnboarding, setSavingOnboarding] = useState<boolean>(false);

  const [tab, setTab] = useState<TabId>('home');
  const [scanOpen, setScanOpen] = useState<boolean>(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState<boolean>(false);
  const [addMealOpen, setAddMealOpen] = useState<boolean>(false);
  const [logWeightOpen, setLogWeightOpen] = useState<boolean>(false);
  const [weightGoalOpen, setWeightGoalOpen] = useState<boolean>(false);
  const [targetModalOpen, setTargetModalOpen] = useState<boolean>(false);
  const [streakInfoOpen, setStreakInfoOpen] = useState<boolean>(false);
  const [alarmRinging, setAlarmRinging] = useState<boolean>(false);
  const [alarmTestMode, setAlarmTestMode] = useState<boolean>(false);
  const [alarmRemainingSec, setAlarmRemainingSec] = useState<number>(
    CUTE_ALARM_RING_DURATION_SEC
  );

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const targetDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteDayIdsRef = useRef<Set<string>>(new Set());
  const remoteWeightIdsRef = useRef<Set<string>>(new Set());
  const userRef = useRef<UserAccountInfo | null>(null);
  const notifiedAlarmKeyRef = useRef<string>('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  // Firebase Auth listener + Firestore cloud hydration
  useEffect(() => {
    let active = true;
    void testFirestoreConnection();

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;

      if (!fbUser) {
        userRef.current = null;
        remoteDayIdsRef.current = new Set();
        remoteWeightIdsRef.current = new Set();
        setUser(null);
        setCloudLoading(false);
        setAuthReady(true);
        setState((prev) => ({
          ...getFreshState(todayIso),
          darkMode: prev.darkMode,
        }));
        return;
      }

      const account: UserAccountInfo = {
        uid: fbUser.uid,
        displayName: fbUser.displayName || 'Rick',
        email: fbUser.email || '',
        photoURL: fbUser.photoURL || '',
      };
      userRef.current = account;
      setUser(account);
      setAuthError(null);

      // Hydrate per-user local cache immediately for fast load, then sync authoritative Firestore
      const cached = loadCachedUserState(account.uid, todayIso, account.displayName);
      if (cached) {
        setState(cached);
        setAuthReady(true);
      } else {
        setCloudLoading(true);
      }

      try {
        const cloud = await loadUserCloudState(account, todayIso);
        if (!active) return;
        remoteDayIdsRef.current = cloud.remoteDayIds;
        remoteWeightIdsRef.current = cloud.remoteWeightIds;
        setState(cloud.state);
        saveCachedUserState(account.uid, cloud.state);
      } catch (err) {
        if (!active) return;
        console.error('Failed to sync cloud state:', err);
        showToast('Cloud sync issue — using local cache');
      } finally {
        if (active) {
          setCloudLoading(false);
          setAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [todayIso, showToast]);

  // Persist per-user local cache whenever signed-in state changes
  useEffect(() => {
    if (!user || !authReady || cloudLoading) return;
    saveCachedUserState(user.uid, state);
  }, [user, authReady, cloudLoading, state]);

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
      if (targetDebounceRef.current) clearTimeout(targetDebounceRef.current);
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
    () => computeFireStreak(state.days, todayIso, state.cuteAlarm),
    [state.days, todayIso, state.cuteAlarm]
  );

  const monthSummary = useMemo(
    () =>
      computeMonthSummary(state, state.calendarYear, state.calendarMonth, todayIso),
    [state, todayIso]
  );

  const latestWeight = state.weeklyWeights.length
    ? state.weeklyWeights[state.weeklyWeights.length - 1].kg
    : state.startWeight;

  // Auth & Onboarding handlers
  const handleSignInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(mapSignInError(err));
    } finally {
      setSigningIn(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
      setTab('home');
      setPlusMenuOpen(false);
      setScanOpen(false);
      showToast('Signed out');
    } catch {
      showToast('Could not sign out right now');
    }
  }, [showToast]);

  const handleCompleteOnboarding = useCallback(
    async (answers: OnboardingAnswers) => {
      const currentUid = userRef.current?.uid;
      if (!currentUid) return;

      setSavingOnboarding(true);
      const nextState = applyOnboardingToState(state, answers, todayIso);
      setState(nextState);
      saveCachedUserState(currentUid, nextState);

      try {
        await updateUserProfileFields(currentUid, {
          onboardingCompleted: true,
          goalFocus: nextState.goalFocus,
          targetCalories: nextState.targetCalories,
          macroSplit: nextState.macroSplit,
          mealsPerDayTarget: nextState.mealsPerDayTarget,
          startWeight: nextState.startWeight,
          goalWeight: nextState.goalWeight,
        });

        if (answers.logInitialWeight) {
          const todayEntry = nextState.weeklyWeights.find((w) => w.iso === todayIso);
          if (todayEntry) {
            await saveWeightLogToCloud(
              currentUid,
              todayEntry,
              remoteWeightIdsRef.current
            );
          }
        }
        showToast('Setup saved — welcome to Day 1!');
      } catch (err) {
        console.error('Failed to save onboarding:', err);
        showToast('Saved locally — cloud will retry');
      } finally {
        setSavingOnboarding(false);
      }
    },
    [state, todayIso, showToast]
  );

  const handleRerunSetup = useCallback(() => {
    const currentUid = userRef.current?.uid;
    setState((prev) => ({ ...prev, onboardingCompleted: false }));
    if (currentUid) {
      void updateUserProfileFields(currentUid, { onboardingCompleted: false }).catch(
        (err) => console.error('Failed to reopen onboarding:', err)
      );
    }
  }, []);

  // Navigation & View Handlers
  const handleSelectDate = useCallback((iso: string) => {
    setState((prev) => ({ ...prev, activeDate: iso }));
  }, []);

  const handleShiftWeek = useCallback((deltaDays: number) => {
    setState((prev) => ({
      ...prev,
      activeDate: addDaysISO(prev.activeDate, deltaDays),
    }));
  }, []);

  const handleJumpToday = useCallback(() => {
    handleSelectDate(todayIso);
  }, [handleSelectDate, todayIso]);

  const handleToggleTheme = useCallback(() => {
    const currentUid = userRef.current?.uid;
    setState((prev) => {
      const nextDark = !prev.darkMode;
      if (currentUid) {
        void updateUserProfileFields(currentUid, { darkMode: nextDark }).catch((err) =>
          console.error('Failed to sync dark mode:', err)
        );
      }
      return { ...prev, darkMode: nextDark };
    });
  }, []);

  const handleToggleRingMode = useCallback(() => {
    const currentUid = userRef.current?.uid;
    setState((prev) => {
      const nextMode = prev.ringMode === 'eaten' ? 'left' : 'eaten';
      if (currentUid) {
        void updateUserProfileFields(currentUid, { ringMode: nextMode }).catch((err) =>
          console.error('Failed to sync ring mode:', err)
        );
      }
      return { ...prev, ringMode: nextMode };
    });
  }, []);

  const handleToggleMeal = useCallback(
    (mealId: string) => {
      const currentUid = userRef.current?.uid;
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
          (afterStats.totalPlanned > 0 &&
            afterStats.completedCount === afterStats.totalPlanned &&
            beforeStats.completedCount < beforeStats.totalPlanned) ||
          (afterStats.calories >= updatedDay.target &&
            beforeStats.calories < updatedDay.target)
        ) {
          celebrate = true;
        }

        if (currentUid) {
          void saveDayLogToCloud(
            currentUid,
            prev.activeDate,
            updatedDay,
            remoteDayIdsRef.current
          ).catch((err) => console.error('Failed to sync meal toggle:', err));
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
      const currentUid = userRef.current?.uid;
      setState((prev) => {
        const day = getOrCreateDay(prev, prev.activeDate);
        const updatedDay = {
          ...day,
          meals: day.meals.filter((m) => m.id !== mealId),
        };
        if (currentUid) {
          void saveDayLogToCloud(
            currentUid,
            prev.activeDate,
            updatedDay,
            remoteDayIdsRef.current
          ).catch((err) => console.error('Failed to sync meal delete:', err));
        }
        return {
          ...prev,
          days: {
            ...prev.days,
            [prev.activeDate]: updatedDay,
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
      const currentUid = userRef.current?.uid;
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
            ].slice(0, 12)
          : prev.mealTemplate;

        const updatedDay = {
          ...day,
          meals: [...day.meals, newMeal],
        };

        if (currentUid) {
          void saveDayLogToCloud(
            currentUid,
            prev.activeDate,
            updatedDay,
            remoteDayIdsRef.current
          ).catch((err) => console.error('Failed to sync added meal:', err));

          if (payload.saveToTemplate) {
            void updateUserProfileFields(currentUid, {
              mealTemplate: nextTemplate,
            }).catch((err) => console.error('Failed to sync meal template:', err));
          }
        }

        return {
          ...prev,
          mealTemplate: nextTemplate,
          days: {
            ...prev.days,
            [prev.activeDate]: updatedDay,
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
      const currentUid = userRef.current?.uid;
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
        const updatedDay = {
          ...day,
          meals: [...day.meals, scannedMeal],
        };
        if (currentUid) {
          void saveDayLogToCloud(
            currentUid,
            prev.activeDate,
            updatedDay,
            remoteDayIdsRef.current
          ).catch((err) => console.error('Failed to sync scanned meal:', err));
        }
        return {
          ...prev,
          days: {
            ...prev.days,
            [prev.activeDate]: updatedDay,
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
      const currentUid = userRef.current?.uid;
      const roundedKg = Math.round(kg * 10) / 10;
      const label = formatShortMonthDay(todayIso);
      const entry: WeightEntry = {
        id: todayIso,
        iso: todayIso,
        label,
        date: label,
        kg: roundedKg,
      };

      setState((prev) => {
        const existingIdx = prev.weeklyWeights.findIndex((w) => w.iso === todayIso);
        const nextWeights = [...prev.weeklyWeights];
        if (existingIdx >= 0) {
          nextWeights[existingIdx] = entry;
        } else {
          nextWeights.push(entry);
        }
        nextWeights.sort((a, b) => a.iso.localeCompare(b.iso));

        // If this is the very first weigh-in ever logged, align startWeight with it
        const shouldSetStart = prev.weeklyWeights.length === 0;
        if (currentUid) {
          void saveWeightLogToCloud(
            currentUid,
            entry,
            remoteWeightIdsRef.current
          ).catch((err) => console.error('Failed to sync weight log:', err));

          if (shouldSetStart) {
            void updateUserProfileFields(currentUid, {
              startWeight: roundedKg,
            }).catch((err) => console.error('Failed to sync startWeight:', err));
          }
        }

        return {
          ...prev,
          startWeight: shouldSetStart ? roundedKg : prev.startWeight,
          weeklyWeights: nextWeights,
        };
      });
      showToast(`Weight logged: ${roundedKg.toFixed(1)} kg`);
    },
    [todayIso, showToast]
  );

  const handleUpdateWeightGoal = useCallback(
    (startWeight: number, goalWeight: number) => {
      const currentUid = userRef.current?.uid;
      setState((prev) => ({ ...prev, startWeight, goalWeight }));
      if (currentUid) {
        void updateUserProfileFields(currentUid, { startWeight, goalWeight }).catch(
          (err) => console.error('Failed to sync weight goal:', err)
        );
      }
      showToast(`Goal updated to ${goalWeight.toFixed(1)} kg`);
    },
    [showToast]
  );

  const handleUpdateTargetCalories = useCallback(
    (kcal: number) => {
      const currentUid = userRef.current?.uid;
      const clamped = Math.max(1500, Math.min(4500, Math.round(kcal / 50) * 50));
      let updatedActiveDay: { iso: string; day: ReturnType<typeof getOrCreateDay> } | null = null;

      setState((prev) => {
        const nextDays = { ...prev.days };
        for (const [iso, d] of Object.entries(nextDays)) {
          if (iso >= todayIso || iso === prev.activeDate) {
            nextDays[iso] = { ...d, target: clamped };
            if (iso === prev.activeDate) {
              updatedActiveDay = { iso, day: nextDays[iso] };
            }
          }
        }
        return { ...prev, targetCalories: clamped, days: nextDays };
      });

      if (currentUid) {
        if (targetDebounceRef.current) clearTimeout(targetDebounceRef.current);
        targetDebounceRef.current = setTimeout(() => {
          void updateUserProfileFields(currentUid, {
            targetCalories: clamped,
          }).catch((err) => console.error('Failed to sync target calories:', err));

          if (updatedActiveDay && remoteDayIdsRef.current.has(updatedActiveDay.iso)) {
            void saveDayLogToCloud(
              currentUid,
              updatedActiveDay.iso,
              updatedActiveDay.day,
              remoteDayIdsRef.current
            ).catch((err) => console.error('Failed to sync day target:', err));
          }
        }, 350);
      }
    },
    [todayIso]
  );

  const handleUpdateMacroSplit = useCallback((macroSplit: MacroSplitKey) => {
    const currentUid = userRef.current?.uid;
    setState((prev) => ({ ...prev, macroSplit }));
    if (currentUid) {
      void updateUserProfileFields(currentUid, { macroSplit }).catch((err) =>
        console.error('Failed to sync macro split:', err)
      );
    }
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
    a.download = `calring-backup-${todayIso}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Backup exported');
  }, [state, todayIso, showToast]);

  const handleImportBackup = useCallback(
    (file: File) => {
      const currentUid = userRef.current?.uid;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed: unknown = JSON.parse(String(reader.result || '{}'));
          const normalized = normalizeLoadedState(parsed, todayIso);
          normalized.onboardingCompleted = true;
          if (userRef.current?.displayName) {
            normalized.displayName = userRef.current.displayName;
          }
          setState(normalized);
          if (currentUid) {
            void importBackupToCloud(
              currentUid,
              normalized,
              remoteDayIdsRef.current,
              remoteWeightIdsRef.current
            ).catch((err) => console.error('Failed to sync imported backup:', err));
          }
          showToast('Backup restored to cloud');
        } catch {
          showToast('Invalid backup file');
        }
      };
      reader.readAsText(file);
    },
    [todayIso, showToast]
  );

  const handleResetDemo = useCallback(async () => {
    const currentUid = userRef.current?.uid;
    const displayName = userRef.current?.displayName || state.displayName;
    const fresh: TrackerState = {
      ...getFreshState(todayIso, displayName),
      onboardingCompleted: true,
      darkMode: state.darkMode,
      targetCalories: state.targetCalories,
      macroSplit: state.macroSplit,
      goalFocus: state.goalFocus,
      mealsPerDayTarget: state.mealsPerDayTarget,
      startWeight: state.startWeight,
      goalWeight: state.goalWeight,
    };

    setState(fresh);
    if (currentUid) {
      clearCachedUserState(currentUid);
      saveCachedUserState(currentUid, fresh);
      try {
        await resetUserCloudData(
          currentUid,
          fresh,
          remoteDayIdsRef.current,
          remoteWeightIdsRef.current,
          false
        );
      } catch (err) {
        console.error('Failed to reset cloud data:', err);
      }
    }
    setTab('home');
    showToast('Reset to Day 1 — fresh start!');
  }, [
    todayIso,
    state.displayName,
    state.darkMode,
    state.targetCalories,
    state.macroSplit,
    state.goalFocus,
    state.mealsPerDayTarget,
    state.startWeight,
    state.goalWeight,
    showToast,
  ]);

  // Cute Alarm Handlers
  const handleToggleCuteAlarm = useCallback(
    (enabled: boolean) => {
      cuteAlarmAudio.unlock();
      if (
        enabled &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'default'
      ) {
        void Notification.requestPermission().catch(() => undefined);
      }

      const currentUid = userRef.current?.uid;
      let nextTime = '07:00';
      setState((prev) => {
        nextTime = prev.cuteAlarm.time;
        const nextAlarm = {
          ...prev.cuteAlarm,
          enabled,
          scheduledFor: enabled ? computeNextAlarmScheduledFor(prev.cuteAlarm.time) : '',
        };
        if (currentUid) {
          void updateUserProfileFields(currentUid, { cuteAlarm: nextAlarm }).catch((err) =>
            console.error('Failed to sync Cute Alarm toggle:', err)
          );
        }
        return { ...prev, cuteAlarm: nextAlarm };
      });
      showToast(
        enabled
          ? `Cute Alarm set for ${formatTime12h(nextTime)}`
          : 'Cute Alarm turned off'
      );
    },
    [showToast]
  );

  const handleChangeCuteAlarmTime = useCallback(
    (time24: string) => {
      if (!/^[0-2][0-9]:[0-5][0-9]$/.test(time24)) return;
      cuteAlarmAudio.unlock();
      const currentUid = userRef.current?.uid;
      setState((prev) => {
        const nextAlarm = {
          ...prev.cuteAlarm,
          time: time24,
          scheduledFor: prev.cuteAlarm.enabled
            ? computeNextAlarmScheduledFor(time24)
            : '',
        };
        if (currentUid) {
          void updateUserProfileFields(currentUid, { cuteAlarm: nextAlarm }).catch((err) =>
            console.error('Failed to sync Cute Alarm time:', err)
          );
        }
        return { ...prev, cuteAlarm: nextAlarm };
      });
      showToast(`Alarm time set to ${formatTime12h(time24)}`);
    },
    [showToast]
  );

  const handleTestCuteAlarm = useCallback(() => {
    cuteAlarmAudio.unlock();
    setAlarmTestMode(true);
    setAlarmRemainingSec(CUTE_ALARM_RING_DURATION_SEC);
    setAlarmRinging(true);
  }, []);

  const handleAlarmVerifiedWaterGlass = useCallback(() => {
    cuteAlarmAudio.stop();
    const wasTest = alarmTestMode;
    setAlarmRinging(false);
    setAlarmTestMode(false);
    setAlarmRemainingSec(CUTE_ALARM_RING_DURATION_SEC);

    if (wasTest) {
      showToast('Water glass verified — Cute Alarm is ready!');
      return;
    }

    const currentUid = userRef.current?.uid;
    setState((prev) => {
      const updatedAlarm = recordCuteAlarmCompleted(prev.cuteAlarm, todayIso);
      if (currentUid) {
        void updateUserProfileFields(currentUid, { cuteAlarm: updatedAlarm }).catch((err) =>
          console.error('Failed to sync Cute Alarm completion:', err)
        );
      }
      return { ...prev, cuteAlarm: updatedAlarm };
    });

    confetti({
      particleCount: 45,
      spread: 58,
      origin: { y: 0.65 },
      colors: ['#111111', '#1F7A38', '#38BDF8', '#F59E0B'],
    });
    showToast('Good morning! Water glass verified — streak protected');
  }, [alarmTestMode, todayIso, showToast]);

  const handleCancelTestAlarm = useCallback(() => {
    cuteAlarmAudio.stop();
    setAlarmRinging(false);
    setAlarmTestMode(false);
    setAlarmRemainingSec(CUTE_ALARM_RING_DURATION_SEC);
  }, []);

  // 1-second Cute Alarm Scheduler & 3-Minute Auto-Stop Watcher
  useEffect(() => {
    if (!user || !state.onboardingCompleted) return;

    const tick = () => {
      if (alarmTestMode && alarmRinging) {
        setAlarmRemainingSec((sec) => {
          if (sec <= 1) {
            cuteAlarmAudio.stop();
            setAlarmRinging(false);
            setAlarmTestMode(false);
            return CUTE_ALARM_RING_DURATION_SEC;
          }
          return sec - 1;
        });
        return;
      }

      if (!state.cuteAlarm.enabled || !state.cuteAlarm.scheduledFor) {
        return;
      }

      const now = new Date();
      const trigger = evaluateAlarmTrigger(state.cuteAlarm, now);

      if (trigger === 'ringing') {
        const target = parseScheduledForLocal(state.cuteAlarm.scheduledFor);
        const rem = target
          ? Math.max(
              1,
              Math.ceil(
                (target.getTime() + CUTE_ALARM_RING_DURATION_SEC * 1000 - now.getTime()) /
                  1000
              )
            )
          : CUTE_ALARM_RING_DURATION_SEC;
        setAlarmTestMode(false);
        setAlarmRemainingSec(rem);
        setAlarmRinging(true);

        if (
          notifiedAlarmKeyRef.current !== state.cuteAlarm.scheduledFor &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          notifiedAlarmKeyRef.current = state.cuteAlarm.scheduledFor;
          try {
            new Notification('Cute Alarm — Wake up!', {
              body: 'Snap a photo of your glass of water to stop the alarm.',
              icon: '/pwa-192x192.png',
            });
          } catch {
            // Ignore notification errors
          }
        }
      } else if (trigger === 'missed') {
        cuteAlarmAudio.stop();
        setAlarmRinging(false);
        setAlarmTestMode(false);
        setAlarmRemainingSec(CUTE_ALARM_RING_DURATION_SEC);

        const missIso =
          /^\d{4}-\d{2}-\d{2}/.test(state.cuteAlarm.scheduledFor)
            ? state.cuteAlarm.scheduledFor.slice(0, 10)
            : todayIso;
        const updatedAlarm = recordCuteAlarmMissed(state.cuteAlarm, missIso);
        const currentUid = userRef.current?.uid;

        setState((prev) => ({ ...prev, cuteAlarm: updatedAlarm }));
        if (currentUid) {
          void updateUserProfileFields(currentUid, { cuteAlarm: updatedAlarm }).catch(
            (err) => console.error('Failed to sync missed Cute Alarm:', err)
          );
        }

        showToast(
          updatedAlarm.consecutiveMisses >= 2
            ? 'Cute Alarm missed twice — fire streak reset to 0'
            : 'Cute Alarm missed (3m elapsed) — fire streak cut in half'
        );
      }
    };

    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [user, state.onboardingCompleted, state.cuteAlarm, alarmTestMode, alarmRinging, todayIso, showToast]);

  // 1. Auth/Cloud loading splash
  if (!authReady || cloudLoading) {
    return (
      <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)] flex flex-col items-center justify-center gap-3 px-6">
        <span className="w-12 h-12 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center shadow-sm">
          <Flame className="w-6 h-6 fill-current" />
        </span>
        <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--text-secondary)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{cloudLoading ? 'Loading your tracker...' : 'Starting CalRing...'}</span>
        </div>
      </div>
    );
  }

  // 2. Signed-out Google Sign-In Gate
  if (!user) {
    return (
      <AuthGate
        darkMode={state.darkMode}
        signingIn={signingIn}
        authError={authError}
        onToggleTheme={handleToggleTheme}
        onSignInWithGoogle={handleSignInWithGoogle}
      />
    );
  }

  // 3. First-time 4-Question Skippable Onboarding Flow
  if (!state.onboardingCompleted) {
    return (
      <OnboardingFlow
        displayName={state.displayName}
        initialGoalFocus={state.goalFocus}
        initialStartWeight={state.startWeight}
        initialGoalWeight={state.goalWeight}
        initialTargetCalories={state.targetCalories}
        initialMacroSplit={state.macroSplit}
        initialMealsPerDay={state.mealsPerDayTarget}
        saving={savingOnboarding}
        onComplete={handleCompleteOnboarding}
      />
    );
  }

  // 4. Signed-in Main Tracker App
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

        {/* Bottom Install + Fire Streak Summary */}
        <div className="space-y-2.5">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => setStreakInfoOpen(true)}
            className="w-full min-subcard p-3.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-90 transition-opacity"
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
        </div>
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
                  user={user}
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
                  onRerunSetup={handleRerunSetup}
                  onSignOut={handleSignOut}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                  onResetDemo={handleResetDemo}
                  onToggleCuteAlarm={handleToggleCuteAlarm}
                  onChangeCuteAlarmTime={handleChangeCuteAlarmTime}
                  onTestCuteAlarm={handleTestCuteAlarm}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Mobile Floating Apple Liquid Glass Pill Nav + Floating "+" Action Button */}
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

      {/* Un-dismissable Morning Cute Alarm Ringing Modal (Water Glass Photo to Stop) */}
      <CuteAlarmRingingModal
        open={alarmRinging}
        alarmTime={state.cuteAlarm.time}
        volume={state.cuteAlarm.volume}
        remainingSeconds={alarmRemainingSec}
        isTestMode={alarmTestMode}
        onVerifiedWaterGlass={handleAlarmVerifiedWaterGlass}
        onCancelTest={alarmTestMode ? handleCancelTestAlarm : undefined}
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

export default function CalRingApp() {
  return (
    <AppErrorBoundary>
      <CalRingAppInner />
    </AppErrorBoundary>
  );
}
