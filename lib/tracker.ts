import type {
  CuteAlarmConfig,
  DayLog,
  DayStats,
  GoalFocusKey,
  MacroSplitKey,
  MacroTargets,
  MealTemplateItem,
  MonthCalendarCell,
  MonthSummary,
  OnboardingAnswers,
  SampleDish,
  ScannedFoodResult,
  StreakInfo,
  StreakStatus,
  TrackerState,
  WeightEntry,
  WeightRangeKey,
  WeekStreakDay,
} from './types';

export const CUTE_ALARM_RING_DURATION_SEC = 180; // 3 minutes auto-stop

export function getDefaultCuteAlarm(): CuteAlarmConfig {
  return {
    enabled: false,
    time: '07:00',
    scheduledFor: '',
    volume: 1.0,
    consecutiveMisses: 0,
    missDates: [],
    completedDates: [],
  };
}

export function normalizeCuteAlarm(raw: unknown): CuteAlarmConfig {
  const base = getDefaultCuteAlarm();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<CuteAlarmConfig>;
  const time =
    typeof r.time === 'string' && /^[0-2][0-9]:[0-5][0-9]$/.test(r.time)
      ? r.time
      : base.time;
  const scheduledFor =
    typeof r.scheduledFor === 'string' && r.scheduledFor.length <= 40
      ? r.scheduledFor
      : '';
  const volume =
    typeof r.volume === 'number' && !Number.isNaN(r.volume)
      ? Math.max(0.5, Math.min(1.0, Math.round(r.volume * 100) / 100))
      : 1.0;
  const consecutiveMisses =
    typeof r.consecutiveMisses === 'number' && !Number.isNaN(r.consecutiveMisses)
      ? Math.max(0, Math.min(100, Math.round(r.consecutiveMisses)))
      : 0;
  const isoRegex = /^\d{4}-\d{2}-\d{2}$/;
  const missDates = Array.isArray(r.missDates)
    ? Array.from(
        new Set(r.missDates.filter((d): d is string => typeof d === 'string' && isoRegex.test(d)))
      )
        .sort()
        .slice(-60)
    : [];
  const completedDates = Array.isArray(r.completedDates)
    ? Array.from(
        new Set(
          r.completedDates.filter((d): d is string => typeof d === 'string' && isoRegex.test(d))
        )
      )
        .sort()
        .slice(-60)
    : [];

  return {
    enabled: Boolean(r.enabled) && Boolean(scheduledFor),
    time,
    scheduledFor: Boolean(r.enabled) ? scheduledFor : '',
    volume,
    consecutiveMisses,
    missDates,
    completedDates,
  };
}

/**
 * Computes the next one-time local alarm timestamp ("YYYY-MM-DDTHH:MM") for HH:MM.
 * If HH:MM is still in the future today, schedules today; otherwise schedules tomorrow.
 */
export function computeNextAlarmScheduledFor(
  time24: string,
  now: Date = new Date()
): string {
  const [hStr, mStr] = time24.split(':');
  const hour = Math.max(0, Math.min(23, parseInt(hStr || '7', 10) || 0));
  const minute = Math.max(0, Math.min(59, parseInt(mStr || '0', 10) || 0));

  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hour,
    minute,
    0,
    0
  );
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }

  return `${toISO(target)}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function parseScheduledForLocal(scheduledFor: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(scheduledFor);
  if (!match) return null;
  const [, y, m, d, hh, mm] = match;
  return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0, 0);
}

export function evaluateAlarmTrigger(
  alarm: CuteAlarmConfig,
  now: Date = new Date()
): 'idle' | 'ringing' | 'missed' {
  if (!alarm.enabled || !alarm.scheduledFor) return 'idle';
  const target = parseScheduledForLocal(alarm.scheduledFor);
  if (!target) return 'idle';
  const elapsedMs = now.getTime() - target.getTime();
  if (elapsedMs < 0) return 'idle';
  if (elapsedMs < CUTE_ALARM_RING_DURATION_SEC * 1000) return 'ringing';
  return 'missed';
}

export function recordCuteAlarmCompleted(
  alarm: CuteAlarmConfig,
  todayIso: string
): CuteAlarmConfig {
  const completedDates = Array.from(new Set([...alarm.completedDates, todayIso]))
    .sort()
    .slice(-60);
  // If previously marked missed today in edge case, remove today from missDates
  const missDates = alarm.missDates.filter((d) => d !== todayIso);
  return {
    ...alarm,
    enabled: false,
    scheduledFor: '',
    consecutiveMisses: 0,
    missDates,
    completedDates,
  };
}

export function recordCuteAlarmMissed(
  alarm: CuteAlarmConfig,
  missIso: string
): CuteAlarmConfig {
  const missDates = Array.from(new Set([...alarm.missDates, missIso]))
    .sort()
    .slice(-60);
  const completedDates = alarm.completedDates.filter((d) => d !== missIso);
  return {
    ...alarm,
    enabled: false,
    scheduledFor: '',
    consecutiveMisses: Math.min(100, alarm.consecutiveMisses + 1),
    missDates,
    completedDates,
  };
}

export const STATE_VERSION = 4;

export const MACRO_SPLITS: Record<
  MacroSplitKey,
  { label: string; p: number; c: number; f: number }
> = {
  leanBulk: { label: 'Muscle Gain', p: 0.3, c: 0.45, f: 0.25 },
  highProtein: { label: 'High Protein', p: 0.4, c: 0.35, f: 0.25 },
  balanced: { label: 'Balanced', p: 0.3, c: 0.4, f: 0.3 },
};

export const GOAL_FOCUS_OPTIONS: Array<{
  key: GoalFocusKey;
  title: string;
  subtitle: string;
  recommendedKcal: number;
  recommendedSplit: MacroSplitKey;
}> = [
  {
    key: 'leanGain',
    title: 'Lean Muscle Gain',
    subtitle: 'Clean daily surplus with high protein',
    recommendedKcal: 2800,
    recommendedSplit: 'leanBulk',
  },
  {
    key: 'steadyGain',
    title: 'Steady Weight Gain',
    subtitle: 'Comfortable everyday surplus for steady progress',
    recommendedKcal: 2600,
    recommendedSplit: 'balanced',
  },
  {
    key: 'hardBulk',
    title: 'Hard Bulk',
    subtitle: 'Higher calorie target for faster weight gain',
    recommendedKcal: 3200,
    recommendedSplit: 'leanBulk',
  },
  {
    key: 'maintain',
    title: 'Maintain & Recomp',
    subtitle: 'Hold weight steady while staying consistent',
    recommendedKcal: 2400,
    recommendedSplit: 'highProtein',
  },
];

export const CALORIE_PRESETS = [
  { label: 'Maintain', kcal: 2400 },
  { label: 'Lean Gain', kcal: 2800 },
  { label: 'Hard Bulk', kcal: 3200 },
] as const;

export const SAMPLE_DISHES: SampleDish[] = [
  {
    id: 'chicken-bowl',
    name: 'Grilled Chicken Power Bowl',
    shortLabel: 'Chicken Bowl',
    imageUrl: '/images/chicken-bowl.jpg',
    slot: 'Lunch',
    time: '13:30',
  },
  {
    id: 'salmon-quinoa',
    name: 'Pan-Seared Salmon & Quinoa',
    shortLabel: 'Salmon Plate',
    imageUrl: '/images/salmon-quinoa.jpg',
    slot: 'Dinner',
    time: '20:30',
  },
];

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const LONG_DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const LONG_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function toISO(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(now: Date = new Date()): string {
  return toISO(now);
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysISO(iso: string, delta: number): string {
  const dt = parseISO(iso);
  dt.setDate(dt.getDate() + delta);
  return toISO(dt);
}

export function formatHumanDate(iso: string): string {
  const dt = parseISO(iso);
  return `${SHORT_DAYS[dt.getDay()]}, ${SHORT_MONTHS[dt.getMonth()]} ${dt.getDate()}`;
}

export function formatShortMonthDay(iso: string): string {
  const dt = parseISO(iso);
  return `${SHORT_MONTHS[dt.getMonth()]} ${dt.getDate()}`;
}

export function formatLongDate(iso: string): string {
  const dt = parseISO(iso);
  return `${LONG_DAYS[dt.getDay()]}, ${SHORT_MONTHS[dt.getMonth()]} ${dt.getDate()}`;
}

export function getRelativeLabel(iso: string, todayIso: string): string {
  if (iso === todayIso) return 'Today';
  const diff = Math.round(
    (parseISO(iso).getTime() - parseISO(todayIso).getTime()) / 86400000
  );
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  if (diff < 0) return `${Math.abs(diff)}d ago`;
  return `In ${diff}d`;
}

export function formatTime12h(time24: string): string {
  if (!time24 || !time24.includes(':')) return time24 || '';
  const [hStr, mStr] = time24.split(':');
  const rawHour = parseInt(hStr, 10);
  if (Number.isNaN(rawHour)) return time24;
  const ampm = rawHour >= 12 ? 'PM' : 'AM';
  const h = rawHour % 12 || 12;
  return `${h}:${mStr} ${ampm}`;
}

export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function getFirstName(displayName: string | null | undefined): string {
  const cleaned = (displayName || '').trim();
  if (!cleaned) return 'there';
  const first = cleaned.split(/\s+/)[0];
  return first.slice(0, 28) || 'there';
}

export function getCurrentTime24(now: Date = new Date()): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function inferMealSlotFromTime(time24: string): string {
  const hour = parseInt(time24.split(':')[0] || '12', 10);
  if (hour < 10) return 'Breakfast';
  if (hour < 12) return 'Mid-Morning';
  if (hour < 15) return 'Lunch';
  if (hour < 19) return 'Evening Snack';
  return 'Dinner';
}

export function createDayFromTemplate(
  iso: string,
  target: number,
  template: MealTemplateItem[] = [],
  eatenCount = 0
): DayLog {
  return {
    target,
    meals: template.map((m, idx) => ({
      ...m,
      id: `${iso}-m${idx + 1}`,
      eaten: idx < eatenCount,
    })),
  };
}

/**
 * Brand-new Day 1 clean state: zero streak, zero calories, zero past history,
 * empty daily meal plan ready for the user to add or scan their own meals.
 */
export function getFreshState(
  todayIso: string = getTodayISO(),
  displayName = 'Rick'
): TrackerState {
  const dt = parseISO(todayIso);
  return {
    version: STATE_VERSION,
    displayName: displayName.trim() || 'Rick',
    onboardingCompleted: false,
    goalFocus: 'leanGain',
    mealsPerDayTarget: 4,
    darkMode: false,
    ringMode: 'eaten',
    targetCalories: 2800,
    macroSplit: 'leanBulk',
    activeDate: todayIso,
    selectedHistoryDate: todayIso,
    calendarYear: dt.getFullYear(),
    calendarMonth: dt.getMonth(),
    startWeight: 65.0,
    goalWeight: 72.0,
    weeklyWeights: [],
    mealTemplate: [],
    days: {},
    cuteAlarm: getDefaultCuteAlarm(),
  };
}

export function getDefaultState(todayIso: string = getTodayISO()): TrackerState {
  return getFreshState(todayIso);
}

/**
 * Applies the 4-question onboarding answers (or skipped defaults) to a fresh state.
 * Always leaves meal lists empty so Day 1 begins cleanly with user-logged meals.
 */
export function applyOnboardingToState(
  base: TrackerState,
  answers: OnboardingAnswers,
  todayIso: string
): TrackerState {
  const safeTarget = Math.max(
    1500,
    Math.min(4500, Math.round(answers.targetCalories / 50) * 50)
  );
  const safeStart = Math.max(30, Math.min(250, Math.round(answers.startWeight * 10) / 10));
  const safeGoal = Math.max(30, Math.min(250, Math.round(answers.goalWeight * 10) / 10));
  const safeMealsPerDay = Math.max(2, Math.min(8, Math.round(answers.mealsPerDayTarget)));

  let nextWeights = [...base.weeklyWeights];
  if (answers.logInitialWeight) {
    const label = formatShortMonthDay(todayIso);
    const existingIdx = nextWeights.findIndex((w) => w.iso === todayIso);
    const entry: WeightEntry = {
      id: todayIso,
      iso: todayIso,
      label,
      date: label,
      kg: safeStart,
    };
    if (existingIdx >= 0) {
      nextWeights[existingIdx] = entry;
    } else {
      nextWeights = [...nextWeights, entry].sort((a, b) => a.iso.localeCompare(b.iso));
    }
  }

  // Update target on today & future days if already present, without seeding fake meals
  const nextDays: Record<string, DayLog> = { ...base.days };
  for (const [iso, d] of Object.entries(nextDays)) {
    if (iso >= todayIso) {
      nextDays[iso] = { ...d, target: safeTarget };
    }
  }

  return {
    ...base,
    onboardingCompleted: true,
    goalFocus: answers.goalFocus,
    targetCalories: safeTarget,
    macroSplit: answers.macroSplit,
    mealsPerDayTarget: safeMealsPerDay,
    startWeight: safeStart,
    goalWeight: safeGoal,
    weeklyWeights: nextWeights,
    days: nextDays,
  };
}

/**
 * Rollover-safe hydration: preserves all real past days/months cleanly without
 * injecting fake seeded history or default meals.
 */
export function normalizeLoadedState(
  raw: unknown,
  todayIso: string = getTodayISO()
): TrackerState {
  const fallback = getFreshState(todayIso);
  if (!raw || typeof raw !== 'object') return fallback;

  const parsed = raw as Partial<TrackerState>;
  const targetCalories =
    typeof parsed.targetCalories === 'number' &&
    parsed.targetCalories >= 1500 &&
    parsed.targetCalories <= 4500
      ? Math.round(parsed.targetCalories / 50) * 50
      : fallback.targetCalories;

  const mealTemplate: MealTemplateItem[] = Array.isArray(parsed.mealTemplate)
    ? parsed.mealTemplate.slice(0, 12)
    : [];

  const days: Record<string, DayLog> = {};
  if (parsed.days && typeof parsed.days === 'object') {
    for (const [iso, val] of Object.entries(parsed.days)) {
      if (
        /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
        val &&
        typeof val === 'object' &&
        Array.isArray(val.meals)
      ) {
        days[iso] = {
          target:
            typeof val.target === 'number' && val.target >= 1500 && val.target <= 4500
              ? val.target
              : targetCalories,
          meals: val.meals.slice(0, 30),
        };
      }
    }
  }

  const normalizedWeights: WeightEntry[] = Array.isArray(parsed.weeklyWeights)
    ? parsed.weeklyWeights
        .filter((w) => w && typeof w.kg === 'number' && w.kg >= 30 && w.kg <= 250)
        .map((w, idx) => {
          const iso =
            typeof w.iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w.iso)
              ? w.iso
              : addDaysISO(todayIso, -(parsed.weeklyWeights!.length - 1 - idx));
          return {
            id: w.id || iso,
            iso,
            label: w.label || formatShortMonthDay(iso),
            date: w.date || formatShortMonthDay(iso),
            kg: Math.round(Number(w.kg) * 10) / 10,
          };
        })
        .sort((a, b) => a.iso.localeCompare(b.iso))
    : [];

  const dt = parseISO(todayIso);
  const macroSplit: MacroSplitKey =
    parsed.macroSplit && parsed.macroSplit in MACRO_SPLITS
      ? parsed.macroSplit
      : fallback.macroSplit;

  const validFocuses: GoalFocusKey[] = ['leanGain', 'steadyGain', 'hardBulk', 'maintain'];
  const goalFocus: GoalFocusKey =
    parsed.goalFocus && validFocuses.includes(parsed.goalFocus)
      ? parsed.goalFocus
      : fallback.goalFocus;

  return {
    version: STATE_VERSION,
    displayName:
      typeof parsed.displayName === 'string' && parsed.displayName.trim()
        ? parsed.displayName.trim().slice(0, 80)
        : fallback.displayName,
    onboardingCompleted: Boolean(parsed.onboardingCompleted),
    goalFocus,
    mealsPerDayTarget:
      typeof parsed.mealsPerDayTarget === 'number' &&
      parsed.mealsPerDayTarget >= 2 &&
      parsed.mealsPerDayTarget <= 8
        ? Math.round(parsed.mealsPerDayTarget)
        : fallback.mealsPerDayTarget,
    darkMode: Boolean(parsed.darkMode),
    ringMode: parsed.ringMode === 'left' ? 'left' : 'eaten',
    targetCalories,
    macroSplit,
    activeDate:
      typeof parsed.activeDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.activeDate)
        ? parsed.activeDate
        : todayIso,
    selectedHistoryDate:
      typeof parsed.selectedHistoryDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(parsed.selectedHistoryDate)
        ? parsed.selectedHistoryDate
        : todayIso,
    calendarYear:
      typeof parsed.calendarYear === 'number' ? parsed.calendarYear : dt.getFullYear(),
    calendarMonth:
      typeof parsed.calendarMonth === 'number' &&
      parsed.calendarMonth >= 0 &&
      parsed.calendarMonth <= 11
        ? parsed.calendarMonth
        : dt.getMonth(),
    startWeight:
      typeof parsed.startWeight === 'number' &&
      parsed.startWeight >= 30 &&
      parsed.startWeight <= 250
        ? Math.round(parsed.startWeight * 10) / 10
        : fallback.startWeight,
    goalWeight:
      typeof parsed.goalWeight === 'number' &&
      parsed.goalWeight >= 30 &&
      parsed.goalWeight <= 250
        ? Math.round(parsed.goalWeight * 10) / 10
        : fallback.goalWeight,
    weeklyWeights: normalizedWeights,
    mealTemplate,
    days,
    cuteAlarm: normalizeCuteAlarm(parsed.cuteAlarm),
  };
}

export function getOrCreateDay(state: TrackerState, iso: string): DayLog {
  return (
    state.days[iso] ??
    createDayFromTemplate(iso, state.targetCalories, state.mealTemplate, 0)
  );
}

export function getMacroTargets(
  targetCal: number,
  macroSplit: MacroSplitKey
): MacroTargets {
  const split = MACRO_SPLITS[macroSplit] || MACRO_SPLITS.leanBulk;
  return {
    protein: Math.round((targetCal * split.p) / 4),
    carbs: Math.round((targetCal * split.c) / 4),
    fat: Math.round((targetCal * split.f) / 9),
  };
}

export function computeDayStats(dayObj: DayLog): DayStats {
  const eatenMeals = dayObj.meals.filter((m) => m.eaten);
  const calories = eatenMeals.reduce((sum, m) => sum + Number(m.calories || 0), 0);
  const protein = eatenMeals.reduce((sum, m) => sum + Number(m.protein || 0), 0);
  const carbs = eatenMeals.reduce((sum, m) => sum + Number(m.carbs || 0), 0);
  const fat = eatenMeals.reduce((sum, m) => sum + Number(m.fat || 0), 0);
  const totalPlanned = dayObj.meals.length;
  const completedCount = eatenMeals.length;
  const pct = dayObj.target > 0 ? Math.round((calories / dayObj.target) * 100) : 0;
  const planPct =
    totalPlanned > 0 ? Math.round((completedCount / totalPlanned) * 100) : 0;

  return {
    calories,
    protein,
    carbs,
    fat,
    totalPlanned,
    completedCount,
    pct,
    planPct,
  };
}

/**
 * Determines whether a day qualifies as "followed" for the Fire Streak:
 * At least 60% of planned meals ticked OR 70% of daily calorie target reached.
 */
export function isDayFollowed(dayObj: DayLog | undefined): boolean {
  if (!dayObj) return false;
  const st = computeDayStats(dayObj);
  return st.calories > 0 && (st.planPct >= 60 || st.pct >= 70);
}

/**
 * Exact Fire Streak formula:
 * - Fresh Day 1 (no days logged) => 0 ('zero')
 * - Follow consistently each day => streak increases (+1)
 * - Miss 1 day OR miss Cute Alarm once => fire drops to HALF (Math.floor(streak / 2)) with status 'halved'
 * - Miss 2 consecutive days OR miss Cute Alarm twice => fire resets to ZERO (0) with status 'zero'
 */
export function computeFireStreak(
  days: Record<string, DayLog>,
  todayIso: string,
  cuteAlarm?: CuteAlarmConfig
): StreakInfo {
  const missSet = new Set(cuteAlarm?.missDates ?? []);
  const completedSet = new Set(cuteAlarm?.completedDates ?? []);

  const pastKeys = Array.from(
    new Set([
      ...Object.keys(days),
      ...(cuteAlarm?.missDates ?? []),
      ...(cuteAlarm?.completedDates ?? []),
    ])
  )
    .filter((iso) => iso < todayIso && /^\d{4}-\d{2}-\d{2}$/.test(iso))
    .sort();

  let streak = 0;
  let consecutiveMisses = 0;
  let consecutiveAlarmMisses = 0;
  let status: StreakStatus = 'zero';
  let alarmPenalty: 'none' | 'halved' | 'zero' = 'none';

  const applyAlarmForDate = (iso: string) => {
    if (missSet.has(iso)) {
      consecutiveAlarmMisses += 1;
      if (consecutiveAlarmMisses === 1) {
        streak = Math.floor(streak / 2);
        status = streak > 0 ? 'halved' : 'zero';
        alarmPenalty = 'halved';
      } else {
        streak = 0;
        status = 'zero';
        alarmPenalty = 'zero';
      }
    } else if (completedSet.has(iso)) {
      consecutiveAlarmMisses = 0;
      alarmPenalty = 'none';
    }
  };

  if (pastKeys.length > 0) {
    const startIso = pastKeys[0];
    const yesterdayIso = addDaysISO(todayIso, -1);

    let cursor = startIso;
    let safety = 0;
    while (cursor <= yesterdayIso && safety < 2000) {
      safety++;
      const followed = isDayFollowed(days[cursor]);
      if (followed) {
        streak += 1;
        consecutiveMisses = 0;
        status = 'full';
        alarmPenalty = 'none';
      } else if (streak > 0) {
        consecutiveMisses += 1;
        if (consecutiveMisses === 1) {
          streak = Math.floor(streak / 2);
          status = streak > 0 ? 'halved' : 'zero';
        } else {
          streak = 0;
          status = 'zero';
        }
      } else {
        consecutiveMisses += 1;
        status = 'zero';
      }

      applyAlarmForDate(cursor);
      cursor = addDaysISO(cursor, 1);
    }
  }

  const missedYesterday = consecutiveMisses === 1 && status === 'halved';

  const todayFollowed = isDayFollowed(days[todayIso]);
  if (todayFollowed) {
    streak += 1;
    consecutiveMisses = 0;
    status = 'full';
    alarmPenalty = 'none';
  }

  applyAlarmForDate(todayIso);

  const todayDt = parseISO(todayIso);
  const sundayIso = addDaysISO(todayIso, -todayDt.getDay());
  const weekDays: WeekStreakDay[] = Array.from({ length: 7 }, (_, idx) => {
    const iso = addDaysISO(sundayIso, idx);
    const isToday = iso === todayIso;
    const isFuture = iso > todayIso;
    const dayObj = days[iso];
    const completed =
      !isFuture &&
      (isDayFollowed(dayObj) ||
        (isToday && computeDayStats(dayObj || { target: 0, meals: [] }).completedCount > 0));
    return {
      iso,
      letter: DAY_LETTERS[idx],
      completed,
      isToday,
      isFuture,
    };
  });

  return {
    count: streak,
    status,
    missedYesterday,
    consecutiveMisses,
    alarmPenalty,
    weekDays,
  };
}

export function getWeekStrip(
  activeDate: string,
  todayIso: string,
  days: Record<string, DayLog>
) {
  const activeDt = parseISO(activeDate);
  const sundayIso = addDaysISO(activeDate, -activeDt.getDay());
  return Array.from({ length: 7 }, (_, idx) => {
    const iso = addDaysISO(sundayIso, idx);
    const dt = parseISO(iso);
    const dayObj = days[iso];
    const stats = dayObj ? computeDayStats(dayObj) : null;
    return {
      iso,
      shortDay: SHORT_DAYS[idx],
      dayNum: dt.getDate(),
      isToday: iso === todayIso,
      isFuture: iso > todayIso,
      pct: stats ? Math.min(100, stats.pct) : 0,
      hasData: Boolean(stats && stats.calories > 0),
    };
  });
}

export function filterWeightsByRange(
  weights: WeightEntry[],
  range: WeightRangeKey,
  todayIso: string
): WeightEntry[] {
  const sorted = [...weights].sort((a, b) => a.iso.localeCompare(b.iso));
  if (range === 'ALL' || sorted.length <= 2) return sorted;

  const daysBack = range === '90D' ? 90 : range === '6M' ? 183 : 365;
  const cutoffIso = addDaysISO(todayIso, -daysBack);
  const filtered = sorted.filter((w) => w.iso >= cutoffIso);
  return filtered.length >= 2 ? filtered : sorted.slice(-Math.min(sorted.length, 4));
}

export function computeMonthSummary(
  state: TrackerState,
  year: number,
  month: number,
  todayIso: string
): MonthSummary {
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7;

  let calSum = 0;
  let trackedDays = 0;
  let goalHitDays = 0;
  let planPctSum = 0;
  const cells: MonthCalendarCell[] = [];

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayData = state.days[iso];
    const isFuture = iso > todayIso;
    const isToday = iso === todayIso;

    let status: MonthCalendarCell['status'] = 'empty';
    let calories = 0;

    if (dayData && dayData.meals.length > 0) {
      const st = computeDayStats(dayData);
      calories = st.calories;
      if (!isFuture && st.calories > 0) {
        calSum += st.calories;
        trackedDays++;
        planPctSum += st.planPct;
        if (st.pct >= 85) goalHitDays++;
      }

      if (isFuture) {
        status = 'future-planned';
      } else if (st.pct >= 85) {
        status = 'hit';
      } else if (st.calories > 0) {
        status = 'partial';
      } else {
        status = 'miss';
      }
    }

    cells.push({
      iso,
      dayNum: d,
      isFuture,
      isToday,
      status,
      calories,
    });
  }

  return {
    monthTitle: `${LONG_MONTHS[month]} ${year}`,
    startOffset,
    daysInMonth,
    avgKcal: trackedDays > 0 ? Math.round(calSum / trackedDays) : null,
    goalHitDays,
    trackedDays,
    avgPlanPct: trackedDays > 0 ? Math.round(planPctSum / trackedDays) : null,
    cells,
  };
}

export function scaleNutrition(
  result: ScannedFoodResult,
  multiplier: number
): {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  ingredients: Array<{ name: string; amount: string; calories: number }>;
} {
  const safeMult = Math.max(0.25, Math.min(5, multiplier));
  return {
    calories: Math.round(result.calories * safeMult),
    protein: Math.round(result.protein * safeMult),
    carbs: Math.round(result.carbs * safeMult),
    fat: Math.round(result.fat * safeMult),
    ingredients: result.ingredients.map((ing) => ({
      ...ing,
      calories: Math.round(ing.calories * safeMult),
    })),
  };
}
