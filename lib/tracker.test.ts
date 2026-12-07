import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysISO,
  applyOnboardingToState,
  computeDayStats,
  computeFireStreak,
  computeMonthSummary,
  computeNextAlarmScheduledFor,
  createDayFromTemplate,
  evaluateAlarmTrigger,
  filterWeightsByRange,
  formatTime12h,
  getDefaultCuteAlarm,
  getFirstName,
  getFreshState,
  getMacroTargets,
  getRelativeLabel,
  normalizeLoadedState,
  recordCuteAlarmCompleted,
  recordCuteAlarmMissed,
  scaleNutrition,
} from './tracker';
import type { DayLog, MealTemplateItem, ScannedFoodResult, WeightEntry } from './types';

const TEST_MEAL_TEMPLATE: MealTemplateItem[] = [
  {
    id: 'm1',
    time: '08:00',
    slot: 'Breakfast',
    name: 'Oats, Whey & Peanut Butter',
    calories: 620,
    protein: 42,
    carbs: 68,
    fat: 18,
  },
  {
    id: 'm2',
    time: '11:00',
    slot: 'Mid-Morning',
    name: 'Greek Yogurt & Almonds',
    calories: 380,
    protein: 28,
    carbs: 34,
    fat: 14,
  },
  {
    id: 'm3',
    time: '13:30',
    slot: 'Lunch',
    name: 'Grilled Chicken Rice Bowl',
    calories: 740,
    protein: 56,
    carbs: 82,
    fat: 18,
  },
  {
    id: 'm4',
    time: '17:00',
    slot: 'Pre-Workout',
    name: 'Mass Gainer Shake',
    calories: 520,
    protein: 36,
    carbs: 66,
    fat: 12,
  },
  {
    id: 'm5',
    time: '20:30',
    slot: 'Dinner',
    name: 'Salmon, Quinoa & Greens',
    calories: 540,
    protein: 46,
    carbs: 48,
    fat: 18,
  },
];

describe('CalRing Pro Minimalist Tracking, Fresh Day-1 & Fire Streak Logic', () => {
  it('starts brand new at Day 1 with zero streak, zero meals, and zero fake history', () => {
    const today = '2026-12-07';
    const fresh = getFreshState(today, 'Rick Sharma');

    assert.equal(fresh.onboardingCompleted, false);
    assert.equal(getFirstName(fresh.displayName), 'Rick');
    assert.equal(Object.keys(fresh.days).length, 0);
    assert.equal(fresh.mealTemplate.length, 0);
    assert.equal(fresh.weeklyWeights.length, 0);

    const streak = computeFireStreak(fresh.days, today);
    assert.equal(streak.count, 0);
    assert.equal(streak.status, 'zero');

    const month = computeMonthSummary(fresh, 2026, 11, today);
    assert.equal(month.avgKcal, null);
    assert.equal(month.goalHitDays, 0);
    assert.equal(month.trackedDays, 0);
  });

  it('applies 4-question onboarding cleanly while keeping Day-1 meal list completely empty', () => {
    const today = '2026-12-07';
    const fresh = getFreshState(today, 'Rick');

    const withWeight = applyOnboardingToState(
      fresh,
      {
        goalFocus: 'hardBulk',
        startWeight: 62.5,
        goalWeight: 72.0,
        logInitialWeight: true,
        targetCalories: 3180,
        macroSplit: 'leanBulk',
        mealsPerDayTarget: 5,
      },
      today
    );

    assert.equal(withWeight.onboardingCompleted, true);
    assert.equal(withWeight.goalFocus, 'hardBulk');
    assert.equal(withWeight.targetCalories, 3200);
    assert.equal(withWeight.startWeight, 62.5);
    assert.equal(withWeight.goalWeight, 72.0);
    assert.equal(withWeight.mealsPerDayTarget, 5);
    assert.equal(withWeight.weeklyWeights.length, 1);
    assert.equal(withWeight.weeklyWeights[0].kg, 62.5);
    assert.equal(withWeight.mealTemplate.length, 0);
    assert.equal(Object.keys(withWeight.days).length, 0);

    // Skipping weight question should NOT log an initial weigh-in
    const skippedWeight = applyOnboardingToState(
      fresh,
      {
        goalFocus: 'leanGain',
        startWeight: 65,
        goalWeight: 72,
        logInitialWeight: false,
        targetCalories: 2800,
        macroSplit: 'leanBulk',
        mealsPerDayTarget: 4,
      },
      today
    );
    assert.equal(skippedWeight.onboardingCompleted, true);
    assert.equal(skippedWeight.weeklyWeights.length, 0);
  });

  it('computes ISO dates and relative labels accurately across month boundaries', () => {
    assert.equal(addDaysISO('2026-12-01', -1), '2026-11-30');
    assert.equal(addDaysISO('2026-12-31', 1), '2027-01-01');
    assert.equal(getRelativeLabel('2026-12-06', '2026-12-06'), 'Today');
    assert.equal(getRelativeLabel('2026-12-05', '2026-12-06'), 'Yesterday');
    assert.equal(getRelativeLabel('2026-12-07', '2026-12-06'), 'Tomorrow');
  });

  it('formats 24h times into 12h AM/PM display', () => {
    assert.equal(formatTime12h('08:00'), '8:00 AM');
    assert.equal(formatTime12h('13:30'), '1:30 PM');
    assert.equal(formatTime12h('00:15'), '12:15 AM');
    assert.equal(formatTime12h('12:00'), '12:00 PM');
  });

  it('calculates muscle gain macro targets accurately', () => {
    assert.deepEqual(getMacroTargets(2800, 'leanBulk'), {
      protein: 210,
      carbs: 315,
      fat: 78,
    });
    assert.deepEqual(getMacroTargets(3200, 'highProtein'), {
      protein: 320,
      carbs: 280,
      fat: 89,
    });
  });

  it('increases fire streak each consecutive day followed', () => {
    const today = '2026-12-10';
    const days: Record<string, DayLog> = {};
    for (let i = 6; i >= 1; i--) {
      const iso = addDaysISO(today, -i);
      days[iso] = createDayFromTemplate(iso, 2800, TEST_MEAL_TEMPLATE, 5);
    }
    // Today in progress (0 eaten yet) -> keeps full streak of 6
    days[today] = createDayFromTemplate(today, 2800, TEST_MEAL_TEMPLATE, 0);
    const beforeTodayDone = computeFireStreak(days, today);
    assert.equal(beforeTodayDone.count, 6);
    assert.equal(beforeTodayDone.status, 'full');

    // Follow today (4 meals) -> streak increments to 7
    days[today] = createDayFromTemplate(today, 2800, TEST_MEAL_TEMPLATE, 4);
    const afterTodayDone = computeFireStreak(days, today);
    assert.equal(afterTodayDone.count, 7);
    assert.equal(afterTodayDone.status, 'full');
  });

  it('cuts fire streak in HALF when missing exactly 1 day', () => {
    const today = '2026-12-10';
    const days: Record<string, DayLog> = {};
    for (let i = 11; i >= 2; i--) {
      const iso = addDaysISO(today, -i);
      days[iso] = createDayFromTemplate(iso, 2800, TEST_MEAL_TEMPLATE, 5);
    }
    days['2026-12-09'] = createDayFromTemplate('2026-12-09', 2800, TEST_MEAL_TEMPLATE, 0);
    days[today] = createDayFromTemplate(today, 2800, TEST_MEAL_TEMPLATE, 1);

    const halved = computeFireStreak(days, today);
    assert.equal(halved.count, 5, '10-day streak should halve to 5 after 1 missed day');
    assert.equal(halved.status, 'halved');
    assert.equal(halved.missedYesterday, true);

    days[today] = createDayFromTemplate(today, 2800, TEST_MEAL_TEMPLATE, 4);
    const recovered = computeFireStreak(days, today);
    assert.equal(recovered.count, 6);
    assert.equal(recovered.status, 'full');
  });

  it('resets fire streak to ZERO when missing 2 consecutive days', () => {
    const today = '2026-12-10';
    const days: Record<string, DayLog> = {};
    for (let i = 10; i >= 3; i--) {
      const iso = addDaysISO(today, -i);
      days[iso] = createDayFromTemplate(iso, 2800, TEST_MEAL_TEMPLATE, 5);
    }
    days['2026-12-08'] = createDayFromTemplate('2026-12-08', 2800, TEST_MEAL_TEMPLATE, 0);
    days['2026-12-09'] = createDayFromTemplate('2026-12-09', 2800, TEST_MEAL_TEMPLATE, 0);
    days[today] = createDayFromTemplate(today, 2800, TEST_MEAL_TEMPLATE, 0);

    const zeroed = computeFireStreak(days, today);
    assert.equal(zeroed.count, 0, '2 consecutive missed days must reset streak to 0');
    assert.equal(zeroed.status, 'zero');

    days[today] = createDayFromTemplate(today, 2800, TEST_MEAL_TEMPLATE, 4);
    const restarted = computeFireStreak(days, today);
    assert.equal(restarted.count, 1);
    assert.equal(restarted.status, 'full');
  });

  it('preserves real logged days across months when rolling over to a new calendar day', () => {
    const oldState = getFreshState('2026-12-06', 'Rick');
    oldState.days['2026-10-15'] = createDayFromTemplate(
      '2026-10-15',
      3000,
      TEST_MEAL_TEMPLATE,
      5
    );
    oldState.days['2026-10-15'].meals[0].name = 'Custom October Bulk Oats';

    const rolledOver = normalizeLoadedState(oldState, '2026-12-26');
    assert.ok(rolledOver.days['2026-10-15'], 'October history must persist');
    assert.equal(
      rolledOver.days['2026-10-15'].meals[0].name,
      'Custom October Bulk Oats'
    );
  });

  it('computes monthly summary KPIs and filters weight history ranges', () => {
    const state = getFreshState('2026-12-06', 'Rick');
    state.days['2026-12-05'] = createDayFromTemplate('2026-12-05', 2800, TEST_MEAL_TEMPLATE, 5);
    state.days['2026-12-06'] = createDayFromTemplate('2026-12-06', 2800, TEST_MEAL_TEMPLATE, 4);

    const summary = computeMonthSummary(state, 2026, 11, '2026-12-06');
    assert.equal(summary.monthTitle, 'December 2026');
    assert.equal(summary.cells.length, 31);
    assert.ok(summary.avgKcal !== null && summary.avgKcal > 2000);
    assert.equal(summary.trackedDays, 2);

    const weights: WeightEntry[] = [
      { id: '1', iso: '2026-03-01', label: 'Mar 1', date: 'Mar 1', kg: 62.0 },
      { id: '2', iso: '2026-06-01', label: 'Jun 1', date: 'Jun 1', kg: 64.0 },
      { id: '3', iso: '2026-10-15', label: 'Oct 15', date: 'Oct 15', kg: 66.2 },
      { id: '4', iso: '2026-11-20', label: 'Nov 20', date: 'Nov 20', kg: 67.1 },
      { id: '5', iso: '2026-12-06', label: 'Dec 6', date: 'Dec 6', kg: 67.5 },
    ];
    const range90 = filterWeightsByRange(weights, '90D', '2026-12-06');
    const rangeAll = filterWeightsByRange(weights, 'ALL', '2026-12-06');
    assert.equal(range90.length, 3);
    assert.equal(rangeAll.length, 5);
  });

  it('scales scanned nutrition and per-ingredient calories accurately', () => {
    const sample: ScannedFoodResult = {
      name: 'Grilled chicken salad',
      confidence: 96,
      calories: 380,
      protein: 38,
      carbs: 22,
      fat: 15,
      servingDescription: '1 bowl · 320 g',
      ingredients: [
        { name: 'Grilled chicken', amount: '150 g', calories: 220 },
        { name: 'Mixed greens', amount: '100 g', calories: 25 },
        { name: 'Dressing & oil', amount: '1 tbsp', calories: 135 },
      ],
    };
    const scaled = scaleNutrition(sample, 1.5);
    assert.equal(scaled.calories, 570);
    assert.equal(scaled.protein, 57);
    assert.equal(scaled.ingredients[0].calories, 330);
  });

  it('computes daily stats cleanly', () => {
    const day = createDayFromTemplate('2026-12-06', 2800, TEST_MEAL_TEMPLATE, 2);
    const stats = computeDayStats(day);
    assert.equal(stats.calories, 1000);
    assert.equal(stats.completedCount, 2);
    assert.equal(stats.planPct, 40);
  });

  it('schedules Cute Alarm for next occurrence and enforces 3-minute ring / miss window', () => {
    // At 06:30, setting 07:00 schedules today
    const morningNow = new Date(2026, 11, 7, 6, 30, 0);
    const scheduledToday = computeNextAlarmScheduledFor('07:00', morningNow);
    assert.equal(scheduledToday, '2026-12-07T07:00');

    // At 08:30, setting 07:00 schedules tomorrow
    const laterNow = new Date(2026, 11, 7, 8, 30, 0);
    const scheduledTomorrow = computeNextAlarmScheduledFor('07:00', laterNow);
    assert.equal(scheduledTomorrow, '2026-12-08T07:00');

    const armed = {
      ...getDefaultCuteAlarm(),
      enabled: true,
      time: '07:00',
      scheduledFor: '2026-12-07T07:00',
    };

    assert.equal(evaluateAlarmTrigger(armed, new Date(2026, 11, 7, 6, 59, 59)), 'idle');
    assert.equal(evaluateAlarmTrigger(armed, new Date(2026, 11, 7, 7, 0, 0)), 'ringing');
    assert.equal(evaluateAlarmTrigger(armed, new Date(2026, 11, 7, 7, 2, 59)), 'ringing');
    assert.equal(evaluateAlarmTrigger(armed, new Date(2026, 11, 7, 7, 3, 0)), 'missed');
  });

  it('cuts fire streak in HALF on 1st missed Cute Alarm and resets to ZERO on 2nd miss', () => {
    const today = '2026-12-10';
    const days: Record<string, DayLog> = {};
    // 10 consecutive days followed before today
    for (let i = 10; i >= 1; i--) {
      const iso = addDaysISO(today, -i);
      days[iso] = createDayFromTemplate(iso, 2800, TEST_MEAL_TEMPLATE, 5);
    }

    // Baseline streak = 10
    const baseline = computeFireStreak(days, today, getDefaultCuteAlarm());
    assert.equal(baseline.count, 10);
    assert.equal(baseline.status, 'full');

    // 1st Cute Alarm miss today -> 10 halves to 5
    const missedOnce = recordCuteAlarmMissed(getDefaultCuteAlarm(), today);
    const afterOneMiss = computeFireStreak(days, today, missedOnce);
    assert.equal(afterOneMiss.count, 5);
    assert.equal(afterOneMiss.status, 'halved');
    assert.equal(afterOneMiss.alarmPenalty, 'halved');

    // 2nd Cute Alarm miss (yesterday + today) -> streak resets to 0
    const missedYesterday = recordCuteAlarmMissed(getDefaultCuteAlarm(), '2026-12-09');
    const missedTwice = recordCuteAlarmMissed(missedYesterday, today);
    const afterTwoMisses = computeFireStreak(days, today, missedTwice);
    assert.equal(afterTwoMisses.count, 0);
    assert.equal(afterTwoMisses.status, 'zero');
    assert.equal(afterTwoMisses.alarmPenalty, 'zero');

    // Completing an alarm with water glass photo resets consecutiveMisses to 0
    const completed = recordCuteAlarmCompleted(missedYesterday, today);
    assert.equal(completed.consecutiveMisses, 0);
    assert.equal(completed.enabled, false);
  });
});
