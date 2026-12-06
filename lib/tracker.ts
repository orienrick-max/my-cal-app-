import type {
  DayLog,
  DayStats,
  MacroSplitKey,
  MacroTargets,
  MealTemplateItem,
  MonthCalendarCell,
  MonthSummary,
  SampleDish,
  ScannedFoodResult,
  StreakInfo,
  StreakStatus,
  TrackerState,
  WeightEntry,
  WeightRangeKey,
  WeekStreakDay,
} from './types';

export const STATE_VERSION = 3;

export const MACRO_SPLITS: Record<
  MacroSplitKey,
  { label: string; p: number; c: number; f: number }
> = {
  leanBulk: { label: 'Muscle Gain', p: 0.3, c: 0.45, f: 0.25 },
  highProtein: { label: 'High Protein', p: 0.4, c: 0.35, f: 0.25 },
  balanced: { label: 'Balanced', p: 0.3, c: 0.4, f: 0.3 },
};

export const CALORIE_PRESETS = [
  { label: 'Maintain', kcal: 2400 },
  { label: 'Lean Gain', kcal: 2800 },
  { label: 'Hard Bulk', kcal: 3200 },
] as const;

export const BASE_MEAL_TEMPLATE: MealTemplateItem[] = [
  {
    id: 'tpl-1',
    time: '08:00',
    slot: 'Breakfast',
    name: 'Protein Oats, Peanut Butter & Banana',
    calories: 580,
    protein: 38,
    carbs: 74,
    fat: 15,
  },
  {
    id: 'tpl-2',
    time: '11:00',
    slot: 'Mid-Morning',
    name: 'Greek Yogurt, Whey & Almonds',
    calories: 420,
    protein: 36,
    carbs: 32,
    fat: 16,
  },
  {
    id: 'tpl-3',
    time: '13:30',
    slot: 'Lunch',
    name: 'Grilled Chicken, Rice & Avocado',
    calories: 690,
    protein: 52,
    carbs: 76,
    fat: 19,
  },
  {
    id: 'tpl-4',
    time: '17:00',
    slot: 'Evening Snack',
    name: 'Mass Shake & Boiled Eggs',
    calories: 480,
    protein: 38,
    carbs: 56,
    fat: 12,
  },
  {
    id: 'tpl-5',
    time: '20:30',
    slot: 'Dinner',
    name: 'Pan-Seared Salmon, Quinoa & Veggies',
    calories: 630,
    protein: 46,
    carbs: 58,
    fat: 22,
  },
];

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
  template: MealTemplateItem[] = BASE_MEAL_TEMPLATE,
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

export function generateSeedHistory(
  todayIso: string,
  target = 2800,
  template: MealTemplateItem[] = BASE_MEAL_TEMPLATE
): Record<string, DayLog> {
  const history: Record<string, DayLog> = {};

  // Seed 60 past days with realistic consistency (strong 14-day active streak up to yesterday)
  for (let i = 60; i >= 1; i--) {
    const iso = addDaysISO(todayIso, -i);
    if (i <= 14) {
      const eatenCount = i % 4 === 0 ? 4 : 5;
      history[iso] = createDayFromTemplate(iso, target, template, eatenCount);
    } else if (i === 15 || i === 16) {
      history[iso] = createDayFromTemplate(iso, target, template, 0);
    } else {
      const eatenCount = i % 7 === 0 ? 0 : i % 3 === 0 ? 4 : 5;
      history[iso] = createDayFromTemplate(iso, target, template, eatenCount);
    }
  }

  // Today: 2 meals completed so far
  history[todayIso] = createDayFromTemplate(todayIso, target, template, 2);

  // Pre-plan next 5 future days
  for (let f = 1; f <= 5; f++) {
    const fIso = addDaysISO(todayIso, f);
    history[fIso] = createDayFromTemplate(fIso, target, template, 0);
  }

  return history;
}

function buildDefaultWeights(todayIso: string): WeightEntry[] {
  const points = [
    { daysAgo: 150, kg: 62.4 },
    { daysAgo: 126, kg: 63.1 },
    { daysAgo: 105, kg: 63.8 },
    { daysAgo: 84, kg: 64.0 },
    { daysAgo: 70, kg: 64.6 },
    { daysAgo: 56, kg: 65.3 },
    { daysAgo: 42, kg: 66.0 },
    { daysAgo: 28, kg: 66.7 },
    { daysAgo: 14, kg: 67.5 },
    { daysAgo: 7, kg: 68.0 },
    { daysAgo: 0, kg: 68.4 },
  ];
  return points.map((pt, idx) => {
    const iso = addDaysISO(todayIso, -pt.daysAgo);
    return {
      id: `w-${idx + 1}`,
      iso,
      label: formatShortMonthDay(iso),
      date: formatShortMonthDay(iso),
      kg: pt.kg,
    };
  });
}

export function getDefaultState(todayIso: string = getTodayISO()): TrackerState {
  const dt = parseISO(todayIso);
  const yesterdayIso = addDaysISO(todayIso, -1);
  return {
    version: STATE_VERSION,
    darkMode: false,
    ringMode: 'eaten',
    targetCalories: 2800,
    macroSplit: 'leanBulk',
    activeDate: todayIso,
    selectedHistoryDate: yesterdayIso,
    calendarYear: dt.getFullYear(),
    calendarMonth: dt.getMonth(),
    startWeight: 62.4,
    goalWeight: 75.0,
    weeklyWeights: buildDefaultWeights(todayIso),
    mealTemplate: BASE_MEAL_TEMPLATE.map((m) => ({ ...m })),
    days: generateSeedHistory(todayIso, 2800, BASE_MEAL_TEMPLATE),
  };
}

/**
 * Rollover-safe hydration: preserves all past days/months while ensuring
 * today & yesterday exist and upgrading older state structures cleanly.
 */
export function normalizeLoadedState(
  raw: unknown,
  todayIso: string = getTodayISO()
): TrackerState {
  const fallback = getDefaultState(todayIso);
  if (!raw || typeof raw !== 'object') return fallback;

  const parsed = raw as Partial<TrackerState>;
  if (!parsed.days || typeof parsed.days !== 'object') return fallback;

  const targetCalories =
    typeof parsed.targetCalories === 'number' &&
    parsed.targetCalories >= 1500 &&
    parsed.targetCalories <= 4500
      ? parsed.targetCalories
      : fallback.targetCalories;

  const mealTemplate =
    Array.isArray(parsed.mealTemplate) && parsed.mealTemplate.length > 0
      ? parsed.mealTemplate
      : fallback.mealTemplate;

  const days: Record<string, DayLog> = {};
  for (const [iso, val] of Object.entries(parsed.days)) {
    if (val && typeof val === 'object' && Array.isArray(val.meals)) {
      days[iso] = {
        target: typeof val.target === 'number' ? val.target : targetCalories,
        meals: val.meals,
      };
    }
  }

  if (!days[todayIso]) {
    days[todayIso] = createDayFromTemplate(todayIso, targetCalories, mealTemplate, 0);
  }
  const yesterdayIso = addDaysISO(todayIso, -1);
  if (!days[yesterdayIso]) {
    days[yesterdayIso] = createDayFromTemplate(yesterdayIso, targetCalories, mealTemplate, 0);
  }

  const normalizedWeights: WeightEntry[] =
    Array.isArray(parsed.weeklyWeights) && parsed.weeklyWeights.length > 0
      ? parsed.weeklyWeights.map((w, idx) => {
          const fallbackIso = addDaysISO(
            todayIso,
            -(parsed.weeklyWeights!.length - 1 - idx) * 7
          );
          const iso =
            typeof w.iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w.iso)
              ? w.iso
              : fallbackIso;
          return {
            id: w.id || `w-${idx + 1}`,
            iso,
            label: w.label || formatShortMonthDay(iso),
            date: w.date || formatShortMonthDay(iso),
            kg: Number(w.kg) || fallback.startWeight,
          };
        })
      : fallback.weeklyWeights;

  const dt = parseISO(todayIso);
  const macroSplit: MacroSplitKey =
    parsed.macroSplit && parsed.macroSplit in MACRO_SPLITS
      ? parsed.macroSplit
      : fallback.macroSplit;

  return {
    version: STATE_VERSION,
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
        : yesterdayIso,
    calendarYear:
      typeof parsed.calendarYear === 'number' ? parsed.calendarYear : dt.getFullYear(),
    calendarMonth:
      typeof parsed.calendarMonth === 'number' &&
      parsed.calendarMonth >= 0 &&
      parsed.calendarMonth <= 11
        ? parsed.calendarMonth
        : dt.getMonth(),
    startWeight:
      typeof parsed.startWeight === 'number' && parsed.startWeight > 20
        ? parsed.startWeight
        : fallback.startWeight,
    goalWeight:
      typeof parsed.goalWeight === 'number' && parsed.goalWeight > 20
        ? parsed.goalWeight
        : fallback.goalWeight,
    weeklyWeights: normalizedWeights,
    mealTemplate,
    days,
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
 * Determines whether a day qualifies as "followed" for Rick's Fire Streak:
 * At least 60% of planned meals ticked OR 70% of daily calorie target reached.
 */
export function isDayFollowed(dayObj: DayLog | undefined): boolean {
  if (!dayObj) return false;
  const st = computeDayStats(dayObj);
  return st.calories > 0 && (st.planPct >= 60 || st.pct >= 70);
}

/**
 * Rick's exact Fire Streak formula:
 * - Follow consistently each day => streak increases (+1)
 * - Miss 1 day => fire drops to HALF (Math.floor(streak / 2)) with status 'halved'
 * - Miss 2 consecutive days => fire resets to ZERO (0) with status 'zero'
 * - Today is never penalized before the day ends; if today already meets the threshold,
 *   today immediately adds +1 and restores full flame.
 */
export function computeFireStreak(
  days: Record<string, DayLog>,
  todayIso: string
): StreakInfo {
  const pastKeys = Object.keys(days)
    .filter((iso) => iso < todayIso && /^\d{4}-\d{2}-\d{2}$/.test(iso))
    .sort();

  let streak = 0;
  let consecutiveMisses = 0;
  let status: StreakStatus = 'zero';

  if (pastKeys.length > 0) {
    // Walk continuously day-by-day from the earliest logged day up to yesterday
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
      cursor = addDaysISO(cursor, 1);
    }
  }

  const missedYesterday = consecutiveMisses === 1 && status === 'halved';

  // Evaluate Today: if followed today, add +1 and restore full flame
  const todayFollowed = isDayFollowed(days[todayIso]);
  if (todayFollowed) {
    streak += 1;
    consecutiveMisses = 0;
    status = 'full';
  }

  // Build current Sun..Sat week strip for Progress streak card
  const todayDt = parseISO(todayIso);
  const sundayIso = addDaysISO(todayIso, -todayDt.getDay());
  const weekDays: WeekStreakDay[] = Array.from({ length: 7 }, (_, idx) => {
    const iso = addDaysISO(sundayIso, idx);
    const isToday = iso === todayIso;
    const isFuture = iso > todayIso;
    const dayObj = days[iso];
    const completed = !isFuture && (isDayFollowed(dayObj) || (isToday && computeDayStats(dayObj || { target: 0, meals: [] }).completedCount > 0));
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
    weekDays,
  };
}

export function getWeekStrip(activeDate: string, todayIso: string, days: Record<string, DayLog>) {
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

    if (dayData) {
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
