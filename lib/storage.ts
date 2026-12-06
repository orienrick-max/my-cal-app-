import type { TrackerState } from './types';
import { getDefaultState, getTodayISO, normalizeLoadedState } from './tracker';

export const STORAGE_KEY = 'calring_pro_rick_personal_v2';

export function loadTrackerState(todayIso: string = getTodayISO()): TrackerState {
  if (typeof window === 'undefined') {
    return getDefaultState(todayIso);
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = getDefaultState(todayIso);
      saveTrackerState(initial);
      return initial;
    }
    const parsed: unknown = JSON.parse(raw);
    return normalizeLoadedState(parsed, todayIso);
  } catch {
    return getDefaultState(todayIso);
  }
}

export function saveTrackerState(state: TrackerState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}
