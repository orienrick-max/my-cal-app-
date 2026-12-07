import type { TrackerState } from './types';
import { getFreshState, getTodayISO, normalizeLoadedState } from './tracker';

const STORAGE_PREFIX = 'calring_pro_cloud_cache_v4_';

export function loadCachedUserState(
  uid: string,
  todayIso: string = getTodayISO(),
  displayName = 'User'
): TrackerState | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const normalized = normalizeLoadedState(parsed, todayIso);
    if (!normalized.displayName && displayName) {
      normalized.displayName = displayName;
    }
    return normalized;
  } catch {
    return null;
  }
}

export function saveCachedUserState(uid: string, state: TrackerState): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${uid}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearCachedUserState(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${uid}`);
  } catch {
    // Ignore storage errors cleanly
  }
}

export function getInitialFreshState(
  todayIso: string = getTodayISO(),
  displayName = 'User'
): TrackerState {
  return getFreshState(todayIso, displayName);
}
