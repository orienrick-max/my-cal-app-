'use client';

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  CuteAlarmConfig,
  DayLog,
  GoalFocusKey,
  MacroSplitKey,
  Meal,
  MealTemplateItem,
  RingMode,
  TrackerState,
  UserAccountInfo,
  WeightEntry,
} from './types';
import {
  STATE_VERSION,
  formatShortMonthDay,
  getDefaultCuteAlarm,
  getFreshState,
  normalizeCuteAlarm,
  parseISO,
} from './tracker';
import { OperationType, db, handleFirestoreError } from './firebase';

function clampNumber(val: number, min: number, max: number): number {
  const n = Number(val);
  if (Number.isNaN(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function sanitizeMealItem(m: Meal): Meal {
  return {
    id: String(m.id || `m-${Date.now()}`).slice(0, 64),
    time: String(m.time || '12:00').slice(0, 10),
    slot: String(m.slot || 'Meal').slice(0, 40),
    name: String(m.name || 'Meal').trim().slice(0, 120) || 'Meal',
    calories: Math.round(clampNumber(m.calories, 0, 5000)),
    protein: Math.round(clampNumber(m.protein, 0, 500)),
    carbs: Math.round(clampNumber(m.carbs, 0, 800)),
    fat: Math.round(clampNumber(m.fat, 0, 300)),
    eaten: Boolean(m.eaten),
    ...(m.scanned ? { scanned: true } : {}),
  };
}

function sanitizeTemplateItem(m: MealTemplateItem): MealTemplateItem {
  return {
    id: String(m.id || `tpl-${Date.now()}`).slice(0, 64),
    time: String(m.time || '12:00').slice(0, 10),
    slot: String(m.slot || 'Meal').slice(0, 40),
    name: String(m.name || 'Meal').trim().slice(0, 120) || 'Meal',
    calories: Math.round(clampNumber(m.calories, 0, 5000)),
    protein: Math.round(clampNumber(m.protein, 0, 500)),
    carbs: Math.round(clampNumber(m.carbs, 0, 800)),
    fat: Math.round(clampNumber(m.fat, 0, 300)),
  };
}

export interface CloudLoadResult {
  state: TrackerState;
  remoteDayIds: Set<string>;
  remoteWeightIds: Set<string>;
}

/**
 * Loads the signed-in user's profile, daily logs, and weight history from Firestore.
 * If this is a brand-new Google Sign-In user, creates a completely clean Day-1 profile
 * (onboardingCompleted: false, 0 streak, 0 meals, 0 history).
 */
export async function loadUserCloudState(
  user: UserAccountInfo,
  todayIso: string
): Promise<CloudLoadResult> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const fresh = getFreshState(todayIso, user.displayName);

  let profileSnap;
  try {
    profileSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!profileSnap.exists()) {
    const initialProfile = {
      uid: user.uid,
      displayName: (user.displayName || 'User').trim().slice(0, 80) || 'User',
      email: (user.email || 'user@example.com').trim().slice(0, 160),
      photoURL: (user.photoURL || '').slice(0, 500),
      onboardingCompleted: false,
      goalFocus: fresh.goalFocus,
      targetCalories: fresh.targetCalories,
      macroSplit: fresh.macroSplit,
      mealsPerDayTarget: fresh.mealsPerDayTarget,
      startWeight: fresh.startWeight,
      goalWeight: fresh.goalWeight,
      darkMode: fresh.darkMode,
      ringMode: fresh.ringMode,
      mealTemplate: [] as MealTemplateItem[],
      cuteAlarm: getDefaultCuteAlarm(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(userRef, initialProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }

    return {
      state: fresh,
      remoteDayIds: new Set<string>(),
      remoteWeightIds: new Set<string>(),
    };
  }

  const p = profileSnap.data();

  // Load owner's daily logs (bounded with limit)
  const daysPath = `users/${user.uid}/days`;
  const days: Record<string, DayLog> = {};
  const remoteDayIds = new Set<string>();
  try {
    const daysQ = query(
      collection(db, 'users', user.uid, 'days'),
      where('uid', '==', user.uid),
      limit(366)
    );
    const daysSnap = await getDocs(daysQ);
    daysSnap.forEach((docSnap) => {
      const data = docSnap.data();
      if (typeof data.isoDate === 'string' && Array.isArray(data.meals)) {
        days[data.isoDate] = {
          target: clampNumber(data.target, 1500, 4500),
          meals: (data.meals as Meal[]).slice(0, 30).map(sanitizeMealItem),
        };
        remoteDayIds.add(docSnap.id);
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, daysPath);
  }

  // Load owner's weight entries (bounded with limit)
  const weightsPath = `users/${user.uid}/weights`;
  const weeklyWeights: WeightEntry[] = [];
  const remoteWeightIds = new Set<string>();
  try {
    const weightsQ = query(
      collection(db, 'users', user.uid, 'weights'),
      where('uid', '==', user.uid),
      limit(366)
    );
    const weightsSnap = await getDocs(weightsQ);
    weightsSnap.forEach((docSnap) => {
      const data = docSnap.data();
      if (typeof data.iso === 'string' && typeof data.kg === 'number') {
        weeklyWeights.push({
          id: docSnap.id,
          iso: data.iso,
          label: String(data.label || formatShortMonthDay(data.iso)).slice(0, 24),
          date: String(data.date || formatShortMonthDay(data.iso)).slice(0, 24),
          kg: Math.round(clampNumber(data.kg, 30, 250) * 10) / 10,
        });
        remoteWeightIds.add(docSnap.id);
      }
    });
    weeklyWeights.sort((a, b) => a.iso.localeCompare(b.iso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, weightsPath);
  }

  const dt = parseISO(todayIso);
  const validFocuses: GoalFocusKey[] = ['leanGain', 'steadyGain', 'hardBulk', 'maintain'];
  const validSplits: MacroSplitKey[] = ['leanBulk', 'highProtein', 'balanced'];
  const goalFocus: GoalFocusKey = validFocuses.includes(p.goalFocus as GoalFocusKey)
    ? (p.goalFocus as GoalFocusKey)
    : 'leanGain';
  const macroSplit: MacroSplitKey = validSplits.includes(p.macroSplit as MacroSplitKey)
    ? (p.macroSplit as MacroSplitKey)
    : 'leanBulk';

  const loadedState: TrackerState = {
    version: STATE_VERSION,
    displayName:
      typeof p.displayName === 'string' && p.displayName.trim()
        ? p.displayName.trim().slice(0, 80)
        : user.displayName || 'User',
    onboardingCompleted: Boolean(p.onboardingCompleted),
    goalFocus,
    mealsPerDayTarget: Math.round(clampNumber(p.mealsPerDayTarget ?? 4, 2, 8)),
    darkMode: Boolean(p.darkMode),
    ringMode: p.ringMode === 'left' ? 'left' : 'eaten',
    targetCalories: Math.round(clampNumber(p.targetCalories ?? 2800, 1500, 4500) / 50) * 50,
    macroSplit,
    activeDate: todayIso,
    selectedHistoryDate: todayIso,
    calendarYear: dt.getFullYear(),
    calendarMonth: dt.getMonth(),
    startWeight: Math.round(clampNumber(p.startWeight ?? 65, 30, 250) * 10) / 10,
    goalWeight: Math.round(clampNumber(p.goalWeight ?? 72, 30, 250) * 10) / 10,
    weeklyWeights,
    mealTemplate: Array.isArray(p.mealTemplate)
      ? (p.mealTemplate as MealTemplateItem[]).slice(0, 12).map(sanitizeTemplateItem)
      : [],
    days,
    cuteAlarm: normalizeCuteAlarm(p.cuteAlarm),
  };

  return { state: loadedState, remoteDayIds, remoteWeightIds };
}

export async function updateUserProfileFields(
  uid: string,
  fields: Partial<{
    displayName: string;
    photoURL: string;
    onboardingCompleted: boolean;
    goalFocus: GoalFocusKey;
    targetCalories: number;
    macroSplit: MacroSplitKey;
    mealsPerDayTarget: number;
    startWeight: number;
    goalWeight: number;
    darkMode: boolean;
    ringMode: RingMode;
    mealTemplate: MealTemplateItem[];
    cuteAlarm: CuteAlarmConfig;
  }>
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (fields.displayName !== undefined) {
    payload.displayName = fields.displayName.trim().slice(0, 80) || 'User';
  }
  if (fields.photoURL !== undefined) {
    payload.photoURL = fields.photoURL.slice(0, 500);
  }
  if (fields.onboardingCompleted !== undefined) {
    payload.onboardingCompleted = Boolean(fields.onboardingCompleted);
  }
  if (fields.goalFocus !== undefined) {
    payload.goalFocus = fields.goalFocus;
  }
  if (fields.targetCalories !== undefined) {
    payload.targetCalories = Math.round(clampNumber(fields.targetCalories, 1500, 4500) / 50) * 50;
  }
  if (fields.macroSplit !== undefined) {
    payload.macroSplit = fields.macroSplit;
  }
  if (fields.mealsPerDayTarget !== undefined) {
    payload.mealsPerDayTarget = Math.round(clampNumber(fields.mealsPerDayTarget, 2, 8));
  }
  if (fields.startWeight !== undefined) {
    payload.startWeight = Math.round(clampNumber(fields.startWeight, 30, 250) * 10) / 10;
  }
  if (fields.goalWeight !== undefined) {
    payload.goalWeight = Math.round(clampNumber(fields.goalWeight, 30, 250) * 10) / 10;
  }
  if (fields.darkMode !== undefined) {
    payload.darkMode = Boolean(fields.darkMode);
  }
  if (fields.ringMode !== undefined) {
    payload.ringMode = fields.ringMode;
  }
  if (fields.mealTemplate !== undefined) {
    payload.mealTemplate = fields.mealTemplate.slice(0, 12).map(sanitizeTemplateItem);
  }
  if (fields.cuteAlarm !== undefined) {
    payload.cuteAlarm = normalizeCuteAlarm(fields.cuteAlarm);
  }

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveDayLogToCloud(
  uid: string,
  isoDate: string,
  dayLog: DayLog,
  remoteDayIds: Set<string>
): Promise<void> {
  const path = `users/${uid}/days/${isoDate}`;
  const dayRef = doc(db, 'users', uid, 'days', isoDate);
  const safeTarget = Math.round(clampNumber(dayLog.target, 1500, 4500) / 50) * 50;
  const safeMeals = dayLog.meals.slice(0, 30).map(sanitizeMealItem);

  if (remoteDayIds.has(isoDate)) {
    try {
      await updateDoc(dayRef, {
        target: safeTarget,
        meals: safeMeals,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  try {
    await setDoc(dayRef, {
      uid,
      isoDate,
      target: safeTarget,
      meals: safeMeals,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    remoteDayIds.add(isoDate);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveWeightLogToCloud(
  uid: string,
  entry: WeightEntry,
  remoteWeightIds: Set<string>
): Promise<void> {
  const weightId = entry.iso;
  const path = `users/${uid}/weights/${weightId}`;
  const weightRef = doc(db, 'users', uid, 'weights', weightId);
  const safeLabel = String(entry.label || formatShortMonthDay(weightId)).slice(0, 24);
  const safeDate = String(entry.date || formatShortMonthDay(weightId)).slice(0, 24);
  const safeKg = Math.round(clampNumber(entry.kg, 30, 250) * 10) / 10;

  if (remoteWeightIds.has(weightId)) {
    try {
      await updateDoc(weightRef, {
        label: safeLabel,
        date: safeDate,
        kg: safeKg,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  try {
    await setDoc(weightRef, {
      uid,
      iso: weightId,
      label: safeLabel,
      date: safeDate,
      kg: safeKg,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    remoteWeightIds.add(weightId);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Truly resets the user's cloud history back to a blank Day 1 (0 streak, 0 meals, 0 weights).
 */
export async function resetUserCloudData(
  uid: string,
  freshState: TrackerState,
  remoteDayIds: Set<string>,
  remoteWeightIds: Set<string>,
  rerunOnboarding = false
): Promise<void> {
  const daysPath = `users/${uid}/days`;
  try {
    const daysSnap = await getDocs(
      query(collection(db, 'users', uid, 'days'), where('uid', '==', uid), limit(366))
    );
    const batch = writeBatch(db);
    daysSnap.forEach((docSnap) => batch.delete(docSnap.ref));
    await batch.commit();
    remoteDayIds.clear();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, daysPath);
  }

  const weightsPath = `users/${uid}/weights`;
  try {
    const weightsSnap = await getDocs(
      query(collection(db, 'users', uid, 'weights'), where('uid', '==', uid), limit(366))
    );
    for (const docSnap of weightsSnap.docs) {
      await deleteDoc(docSnap.ref);
    }
    remoteWeightIds.clear();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, weightsPath);
  }

  await updateUserProfileFields(uid, {
    onboardingCompleted: !rerunOnboarding,
    goalFocus: freshState.goalFocus,
    targetCalories: freshState.targetCalories,
    macroSplit: freshState.macroSplit,
    mealsPerDayTarget: freshState.mealsPerDayTarget,
    startWeight: freshState.startWeight,
    goalWeight: freshState.goalWeight,
    mealTemplate: [],
    cuteAlarm: getDefaultCuteAlarm(),
  });
}

export async function importBackupToCloud(
  uid: string,
  imported: TrackerState,
  remoteDayIds: Set<string>,
  remoteWeightIds: Set<string>
): Promise<void> {
  await updateUserProfileFields(uid, {
    onboardingCompleted: true,
    goalFocus: imported.goalFocus,
    targetCalories: imported.targetCalories,
    macroSplit: imported.macroSplit,
    mealsPerDayTarget: imported.mealsPerDayTarget,
    startWeight: imported.startWeight,
    goalWeight: imported.goalWeight,
    darkMode: imported.darkMode,
    ringMode: imported.ringMode,
    mealTemplate: imported.mealTemplate,
    cuteAlarm: imported.cuteAlarm,
  });

  for (const [iso, dayLog] of Object.entries(imported.days)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && dayLog.meals.length > 0) {
      await saveDayLogToCloud(uid, iso, dayLog, remoteDayIds);
    }
  }

  for (const w of imported.weeklyWeights) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(w.iso)) {
      await saveWeightLogToCloud(uid, w, remoteWeightIds);
    }
  }
}
