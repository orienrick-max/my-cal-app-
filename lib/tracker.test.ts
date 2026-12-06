import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_MEAL_TEMPLATE,
  addDaysISO,
  computeDayStats,
  computeFireStreak,
  computeMonthSummary,
  createDayFromTemplate,
  filterWeightsByRange,
  formatTime12h,
  getDefaultState,
  getMacroTargets,
  getRelativeLabel,
  normalizeLoadedState,
  scaleNutrition,
} from './tracker';
import type { DayLog, ScannedFoodResult } from './types';

describe('CalRing Pro Minimalist Tracking & Fire Streak Logic', () => {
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
      days[iso] = createDayFromTemplate(iso, 2800, BASE_MEAL_TEMPLATE, 5);
    }
    // Today in progress (0 eaten yet) -> keeps full streak of 6
    days[today] = createDayFromTemplate(today, 2800, BASE_MEAL_TEMPLATE, 0);
    const beforeTodayDone = computeFireStreak(days, today);
    assert.equal(beforeTodayDone.count, 6);
    assert.equal(beforeTodayDone.status, 'full');

    // Follow today (3+ meals) -> streak increments to 7
    days[today] = createDayFromTemplate(today, 2800, BASE_MEAL_TEMPLATE, 4);
    const afterTodayDone = computeFireStreak(days, today);
    assert.equal(afterTodayDone.count, 7);
    assert.equal(afterTodayDone.status, 'full');
  });

  it('cuts fire streak in HALF when missing exactly 1 day', () => {
    const today = '2026-12-10';
    const days: Record<string, DayLog> = {};
    // 10 consecutive days followed (Nov 29 .. Dec 8)
    for (let i = 11; i >= 2; i--) {
      const iso = addDaysISO(today, -i);
      days[iso] = createDayFromTemplate(iso, 2800, BASE_MEAL_TEMPLATE, 5);
    }
    // Missed yesterday (Dec 9)
    days['2026-12-09'] = createDayFromTemplate('2026-12-09', 2800, BASE_MEAL_TEMPLATE, 0);
    // Today not completed yet
    days[today] = createDayFromTemplate(today, 2800, BASE_MEAL_TEMPLATE, 1);

    const halved = computeFireStreak(days, today);
    assert.equal(halved.count, 5, '10-day streak should halve to 5 after 1 missed day');
    assert.equal(halved.status, 'halved');
    assert.equal(halved.missedYesterday, true);

    // Completing today restores full flame and increments from 5 -> 6
    days[today] = createDayFromTemplate(today, 2800, BASE_MEAL_TEMPLATE, 4);
    const recovered = computeFireStreak(days, today);
    assert.equal(recovered.count, 6);
    assert.equal(recovered.status, 'full');
  });

  it('resets fire streak to ZERO when missing 2 consecutive days', () => {
    const today = '2026-12-10';
    const days: Record<string, DayLog> = {};
    // 8 consecutive days followed
    for (let i = 10; i >= 3; i--) {
      const iso = addDaysISO(today, -i);
      days[iso] = createDayFromTemplate(iso, 2800, BASE_MEAL_TEMPLATE, 5);
    }
    // Missed 2 consecutive days (Dec 8 & Dec 9)
    days['2026-12-08'] = createDayFromTemplate('2026-12-08', 2800, BASE_MEAL_TEMPLATE, 0);
    days['2026-12-09'] = createDayFromTemplate('2026-12-09', 2800, BASE_MEAL_TEMPLATE, 0);
    days[today] = createDayFromTemplate(today, 2800, BASE_MEAL_TEMPLATE, 0);

    const zeroed = computeFireStreak(days, today);
    assert.equal(zeroed.count, 0, '2 consecutive missed days must reset streak to 0');
    assert.equal(zeroed.status, 'zero');

    // Completing today starts fresh at 1
    days[today] = createDayFromTemplate(today, 2800, BASE_MEAL_TEMPLATE, 4);
    const restarted = computeFireStreak(days, today);
    assert.equal(restarted.count, 1);
    assert.equal(restarted.status, 'full');
  });

  it('preserves previous months and days when rolling over to a new calendar day', () => {
    const oldState = getDefaultState('2026-12-06');
    oldState.days['2026-10-15'] = createDayFromTemplate(
      '2026-10-15',
      3000,
      oldState.mealTemplate,
      5
    );
    oldState.days['2026-10-15'].meals[0].name = 'Custom October Bulk Oats';

    const rolledOver = normalizeLoadedState(oldState, '2026-12-26');
    assert.ok(rolledOver.days['2026-10-15'], 'October history must persist');
    assert.equal(
      rolledOver.days['2026-10-15'].meals[0].name,
      'Custom October Bulk Oats'
    );
    assert.ok(rolledOver.days['2026-12-26']);
  });

  it('computes monthly summary KPIs and filters weight history ranges', () => {
    const state = getDefaultState('2026-12-06');
    const summary = computeMonthSummary(state, 2026, 11, '2026-12-06');
    assert.equal(summary.monthTitle, 'December 2026');
    assert.equal(summary.cells.length, 31);
    assert.ok(summary.avgKcal !== null && summary.avgKcal > 1500);

    const range90 = filterWeightsByRange(state.weeklyWeights, '90D', '2026-12-06');
    const rangeAll = filterWeightsByRange(state.weeklyWeights, 'ALL', '2026-12-06');
    assert.ok(range90.length < rangeAll.length);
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
    const day = createDayFromTemplate('2026-12-06', 2800, BASE_MEAL_TEMPLATE, 2);
    const stats = computeDayStats(day);
    assert.equal(stats.calories, 1000);
    assert.equal(stats.completedCount, 2);
    assert.equal(stats.planPct, 40);
  });
});
