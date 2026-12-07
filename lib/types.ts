export type MacroSplitKey = 'leanBulk' | 'highProtein' | 'balanced';

export type GoalFocusKey = 'leanGain' | 'steadyGain' | 'hardBulk' | 'maintain';

export type TabId = 'home' | 'progress' | 'profile';

export type RingMode = 'eaten' | 'left';

export type WeightRangeKey = '90D' | '6M' | '1Y' | 'ALL';

export interface UserAccountInfo {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
}

export interface OnboardingAnswers {
  goalFocus: GoalFocusKey;
  startWeight: number;
  goalWeight: number;
  logInitialWeight: boolean;
  targetCalories: number;
  macroSplit: MacroSplitKey;
  mealsPerDayTarget: number;
}

export interface MealTemplateItem {
  id: string;
  time: string;
  slot: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface Meal extends MealTemplateItem {
  eaten: boolean;
  scanned?: boolean;
}

export interface DayLog {
  target: number;
  meals: Meal[];
}

export interface WeightEntry {
  id: string;
  iso: string;
  label: string;
  date: string;
  kg: number;
}

export interface ScannedIngredient {
  name: string;
  amount: string;
  calories: number;
}

export interface ScannedFoodResult {
  name: string;
  confidence: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servingDescription: string;
  ingredients: ScannedIngredient[];
}

export interface SampleDish {
  id: string;
  name: string;
  shortLabel: string;
  imageUrl: string;
  slot: string;
  time: string;
}

export interface CuteAlarmConfig {
  enabled: boolean;
  time: string; // HH:MM 24h
  scheduledFor: string; // Local YYYY-MM-DDTHH:MM or ''
  volume: number; // 0.5 - 1.0
  consecutiveMisses: number;
  missDates: string[];
  completedDates: string[];
}

export interface TrackerState {
  version: number;
  displayName: string;
  onboardingCompleted: boolean;
  goalFocus: GoalFocusKey;
  mealsPerDayTarget: number;
  darkMode: boolean;
  ringMode: RingMode;
  targetCalories: number;
  macroSplit: MacroSplitKey;
  activeDate: string;
  selectedHistoryDate: string;
  calendarYear: number;
  calendarMonth: number;
  startWeight: number;
  goalWeight: number;
  weeklyWeights: WeightEntry[];
  mealTemplate: MealTemplateItem[];
  days: Record<string, DayLog>;
  cuteAlarm: CuteAlarmConfig;
}

export interface DayStats {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  totalPlanned: number;
  completedCount: number;
  pct: number;
  planPct: number;
}

export type StreakStatus = 'full' | 'halved' | 'zero';

export interface WeekStreakDay {
  iso: string;
  letter: string;
  completed: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export interface StreakInfo {
  count: number;
  status: StreakStatus;
  missedYesterday: boolean;
  consecutiveMisses: number;
  alarmPenalty?: 'none' | 'halved' | 'zero';
  weekDays: WeekStreakDay[];
}

export interface MacroTargets {
  protein: number;
  carbs: number;
  fat: number;
}

export interface MonthCalendarCell {
  iso: string;
  dayNum: number;
  isFuture: boolean;
  isToday: boolean;
  status: 'hit' | 'miss' | 'partial' | 'future-planned' | 'empty';
  calories: number;
}

export interface MonthSummary {
  monthTitle: string;
  startOffset: number;
  daysInMonth: number;
  avgKcal: number | null;
  goalHitDays: number;
  trackedDays: number;
  avgPlanPct: number | null;
  cells: MonthCalendarCell[];
}
