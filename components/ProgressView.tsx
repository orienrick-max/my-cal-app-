'use client';

import React, { useState } from 'react';
import { ArrowRight, Check, Flag, Flame, Scale } from 'lucide-react';
import type { StreakInfo, TrackerState, WeightRangeKey } from '@/lib/types';
import {
  addDaysISO,
  computeDayStats,
  filterWeightsByRange,
  formatNumber,
  getOrCreateDay,
  parseISO,
} from '@/lib/tracker';

interface ProgressViewProps {
  state: TrackerState;
  todayIso: string;
  streak: StreakInfo;
  onOpenLogWeight: () => void;
  onOpenWeightGoal: () => void;
}

const RANGES: WeightRangeKey[] = ['90D', '6M', '1Y', 'ALL'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function ProgressView({
  state,
  todayIso,
  streak,
  onOpenLogWeight,
  onOpenWeightGoal,
}: ProgressViewProps) {
  const [range, setRange] = useState<WeightRangeKey>('6M');
  const [selectedWeightIdx, setSelectedWeightIdx] = useState<number | null>(null);

  const allWeights = state.weeklyWeights;
  const hasWeights = allWeights.length > 0;
  const latestW = hasWeights ? allWeights[allWeights.length - 1].kg : null;
  const gained = latestW !== null ? latestW - state.startWeight : 0;
  const totalNeeded = Math.max(0.5, state.goalWeight - state.startWeight);
  const goalPct =
    latestW !== null
      ? Math.min(100, Math.max(0, Math.round((gained / totalNeeded) * 100)))
      : 0;

  const visibleWeights = filterWeightsByRange(allWeights, range, todayIso);
  const activeIdx =
    selectedWeightIdx !== null && selectedWeightIdx < visibleWeights.length
      ? selectedWeightIdx
      : Math.max(0, visibleWeights.length - 1);

  // Weight SVG Chart Geometry (matching Reference Image 2)
  const svgW = 360;
  const svgH = 158;
  const padL = 34;
  const padR = 14;
  const padT = 20;
  const padB = 26;

  const vals =
    visibleWeights.length > 0
      ? [...visibleWeights.map((w) => w.kg), state.goalWeight]
      : [state.startWeight, state.goalWeight];
  const minW = Math.floor(Math.min(...vals) - 1);
  const maxW = Math.ceil(Math.max(...vals) + 1);
  const span = Math.max(2, maxW - minW);

  const chartPts = visibleWeights.map((w, idx) => {
    const x =
      padL +
      (visibleWeights.length > 1
        ? (idx / (visibleWeights.length - 1)) * (svgW - padL - padR)
        : (svgW - padL - padR) / 2);
    const y = padT + (1 - (w.kg - minW) / span) * (svgH - padT - padB);
    return { x, y, ...w };
  });

  const linePath =
    chartPts.length >= 2
      ? chartPts
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(' ')
      : '';
  const areaPath =
    chartPts.length >= 2
      ? `${linePath} L ${chartPts[chartPts.length - 1].x.toFixed(1)} ${svgH - padB} L ${chartPts[0].x.toFixed(1)} ${svgH - padB} Z`
      : '';

  const yTicks = [minW, minW + span * 0.33, minW + span * 0.66, maxW].map((v) => ({
    val: Math.round(v),
    y: padT + (1 - (v - minW) / span) * (svgH - padT - padB),
  }));

  const activePoint = chartPts[activeIdx];

  // Daily Average Calories (Last 7 days)
  const recent7 = Array.from({ length: 7 }, (_, idx) => {
    const iso = addDaysISO(todayIso, -(6 - idx));
    const day = getOrCreateDay(state, iso);
    return {
      iso,
      stats: computeDayStats(day),
      dayName: SHORT_DAYS[parseISO(iso).getDay()],
    };
  });
  const loggedDays7 = recent7.filter((d) => d.stats.calories > 0);
  const avg7 =
    loggedDays7.length > 0
      ? Math.round(
          loggedDays7.reduce((sum, item) => sum + item.stats.calories, 0) /
            loggedDays7.length
        )
      : 0;
  const avgPctOfTarget =
    state.targetCalories > 0 ? Math.round((avg7 / state.targetCalories) * 100) : 0;
  const maxCal = Math.max(
    state.targetCalories * 1.12,
    ...recent7.map((d) => d.stats.calories),
    1
  );
  const targetLinePct = Math.min(90, Math.round((state.targetCalories / maxCal) * 100));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight leading-tight">
          Progress
        </h1>
        <button
          type="button"
          onClick={onOpenWeightGoal}
          className="apple-glass-btn min-h-[38px] px-3.5 py-1.5 rounded-full text-[12px] font-bold cursor-pointer"
        >
          Goal: {state.goalWeight.toFixed(1)} kg
        </button>
      </div>

      {/* Top Bento Row (Matching Reference Image 2: Your Weight + Day Streak) */}
      <div className="grid grid-cols-2 gap-3">
        {/* Left Card: Your Weight */}
        <div className="min-card overflow-hidden flex flex-col justify-between">
          <div className="p-4 text-center space-y-2">
            <p className="text-[12.5px] font-semibold text-[var(--text-secondary)]">
              Your Weight
            </p>
            <p className="text-[26px] sm:text-[30px] font-extrabold tracking-tight leading-none font-mono-num">
              {latestW !== null ? (
                <>
                  {latestW.toFixed(1)} <span className="text-[16px] font-bold">kg</span>
                </>
              ) : (
                <>
                  — <span className="text-[16px] font-bold text-[var(--text-tertiary)]">kg</span>
                </>
              )}
            </p>
            <div className="h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden mx-2">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
                style={{ width: `${hasWeights ? Math.max(6, goalPct) : 0}%` }}
              />
            </div>
            <p className="text-[12px] font-medium text-[var(--text-secondary)] font-mono-num">
              Goal <strong className="text-[var(--text)]">{state.goalWeight.toFixed(1)} kg</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenLogWeight}
            className="w-full min-h-[44px] px-4 py-2.5 bg-[var(--accent)] text-[var(--accent-fg)] text-[13px] font-bold flex items-center justify-between active:opacity-90 transition-opacity cursor-pointer"
          >
            <span>{hasWeights ? 'Log Weight' : 'Log First Weight'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Right Card: Day Streak */}
        <div className="min-card p-4 flex flex-col items-center justify-between text-center gap-3">
          <div className="flex flex-col items-center pt-0.5">
            <div className="flex items-center justify-center gap-1.5">
              <Flame
                className={`w-9 h-9 ${
                  streak.status === 'zero'
                    ? 'text-[var(--text-tertiary)] opacity-45'
                    : streak.status === 'halved'
                      ? 'text-[var(--flame)] opacity-75'
                      : 'text-[var(--flame-strong)] fill-[var(--flame)]'
                }`}
              />
              <span className="text-[28px] font-extrabold font-mono-num leading-none tracking-tight">
                {streak.count}
              </span>
            </div>
            <p className="text-[13.5px] font-bold text-[var(--flame-strong)] mt-1.5">
              Day Streak
            </p>
            <p className="text-[10.5px] font-medium text-[var(--text-tertiary)] mt-0.5">
              {streak.status === 'halved'
                ? 'Half flame · 1 day missed'
                : streak.status === 'zero'
                  ? streak.count === 0
                    ? 'Start today · 1d miss = ½'
                    : '2d missed · reset to 0'
                  : '1d miss = ½ · 2d = 0'}
            </p>
          </div>

          {/* S M T W T F S Check Circles */}
          <div className="w-full grid grid-cols-7 gap-1 pt-1">
            {streak.weekDays.map((wd) => (
              <div key={wd.iso} className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-bold text-[var(--text-tertiary)]">
                  {wd.letter}
                </span>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center ${
                    wd.completed
                      ? 'bg-[var(--flame-strong)] text-white'
                      : 'bg-[var(--surface-2)] text-transparent'
                  }`}
                >
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Responsive Row: Weight Progress Chart + Daily Average Calories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Weight Progress Chart Card (Matching Reference Image 2) */}
        <div className="lg:col-span-7 min-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[17px] font-extrabold tracking-tight">Weight Progress</h2>
            <span className="inline-flex items-center gap-1.5 text-[12px] font-bold px-2.5 py-1 rounded-full bg-[var(--surface-2)] text-[var(--text-secondary)] font-mono-num">
              <Flag className="w-3.5 h-3.5 text-[var(--text)]" />
              {goalPct}% of goal
            </span>
          </div>

          {visibleWeights.length === 0 ? (
            <div className="min-subcard p-7 flex flex-col items-center justify-center text-center space-y-3">
              <span className="w-11 h-11 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center">
                <Scale className="w-5 h-5 text-[var(--text-secondary)]" />
              </span>
              <div className="space-y-1">
                <p className="text-[14.5px] font-bold">No weigh-ins logged yet</p>
                <p className="text-[12.5px] text-[var(--text-secondary)] max-w-xs">
                  Log your starting weight to begin plotting your curve toward{' '}
                  <span className="font-mono-num font-bold text-[var(--text)]">
                    {state.goalWeight.toFixed(1)} kg
                  </span>
                  .
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenLogWeight}
                className="apple-glass-btn min-h-[40px] px-4 rounded-full text-[12.5px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <span>Log First Weight</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <>
              {/* Interactive SVG Area Chart */}
              <div className="relative pt-2">
                {activePoint && (
                  <div className="flex items-center justify-end mb-1">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-[11.5px] font-bold font-mono-num shadow-sm">
                      <span>{activePoint.kg.toFixed(1)} kg</span>
                      <span className="opacity-70">{activePoint.date}</span>
                    </div>
                  </div>
                )}

                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="w-full h-auto overflow-visible"
                  role="img"
                  aria-label="Weight progress chart"
                >
                  <defs>
                    <linearGradient id="minWeightGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--green)" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="var(--green)" stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Grid Lines + Y Labels */}
                  {yTicks.map((t, i) => (
                    <g key={i}>
                      <line
                        x1={padL}
                        y1={t.y}
                        x2={svgW - padR}
                        y2={t.y}
                        stroke="var(--border)"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={padL - 8}
                        y={t.y + 3}
                        textAnchor="end"
                        fill="var(--text-tertiary)"
                        fontSize="9.5"
                        fontWeight="600"
                      >
                        {t.val}
                      </text>
                    </g>
                  ))}

                  {areaPath && <path d={areaPath} fill="url(#minWeightGrad)" />}
                  {linePath && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="var(--green)"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Active Vertical Drop Line */}
                  {activePoint && (
                    <line
                      x1={activePoint.x}
                      y1={activePoint.y}
                      x2={activePoint.x}
                      y2={svgH - padB}
                      stroke="var(--green)"
                      strokeWidth="1.2"
                      strokeDasharray="3 2"
                      opacity="0.65"
                    />
                  )}

                  {/* Data Nodes */}
                  {chartPts.map((pt, idx) => {
                    const isAct = idx === activeIdx;
                    const showLabel =
                      idx === 0 ||
                      idx === chartPts.length - 1 ||
                      (idx < chartPts.length - 2 &&
                        (chartPts.length <= 5 ||
                          idx % Math.ceil(chartPts.length / 4) === 0));
                    return (
                      <g
                        key={pt.id}
                        onClick={() => setSelectedWeightIdx(idx)}
                        className="cursor-pointer"
                      >
                        <circle cx={pt.x} cy={pt.y} r="10" fill="transparent" />
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isAct ? '4.8' : '3'}
                          fill="var(--surface)"
                          stroke="var(--green)"
                          strokeWidth={isAct ? '2.8' : '2'}
                        />
                        {showLabel && (
                          <text
                            x={pt.x}
                            y={svgH - 6}
                            textAnchor="middle"
                            fill="var(--text-tertiary)"
                            fontSize="9.5"
                            fontWeight="600"
                          >
                            {pt.label}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Time Range Selector: 90D | 6M | 1Y | ALL */}
              <div className="grid grid-cols-4 gap-1 min-subcard p-1">
                {RANGES.map((r) => {
                  const active = r === range;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setRange(r);
                        setSelectedWeightIdx(null);
                      }}
                      className={`min-h-[36px] rounded-xl text-[12px] font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>

              {/* Subtle Positive Callout Strip */}
              <div className="rounded-xl px-3.5 py-2.5 text-[12px] font-semibold text-center bg-[var(--green-soft)] text-[var(--green)] font-mono-num">
                {visibleWeights.length === 1
                  ? `Day 1 baseline set at ${latestW?.toFixed(1)} kg — weigh in weekly to see your curve`
                  : gained >= 0
                    ? `Great consistency — +${gained.toFixed(1)} kg gained toward ${state.goalWeight.toFixed(1)} kg`
                    : `${Math.abs(gained).toFixed(1)} kg below start — keep hitting your daily surplus`}
              </div>
            </>
          )}
        </div>

        {/* Daily Average Calories Card (Bottom of Reference Image 2) */}
        <div className="lg:col-span-5 min-card p-5 space-y-4">
          <div>
            <p className="text-[13.5px] font-bold text-[var(--text-secondary)]">
              Daily Average Calories
            </p>
            <div className="flex items-baseline gap-2 mt-1 font-mono-num">
              <span className="text-[30px] font-extrabold tracking-tight leading-none">
                {formatNumber(avg7)}
              </span>
              <span className="text-[14px] font-semibold text-[var(--text-tertiary)]">
                cal
              </span>
              {avg7 > 0 ? (
                <span className="text-[13px] font-bold text-[var(--green)]">
                  {avgPctOfTarget}% of target
                </span>
              ) : (
                <span className="text-[12.5px] font-medium text-[var(--text-tertiary)]">
                  Start logging meals
                </span>
              )}
            </div>
          </div>

          {/* Clean Monochrome 7-Day Calorie Bar Chart */}
          <div className="relative h-40 flex items-end justify-between gap-2 pt-5 pb-1">
            <div
              className="absolute left-0 right-0 border-t border-dashed border-[var(--border-strong)] pointer-events-none flex justify-end"
              style={{ bottom: `calc(${targetLinePct}% + 22px)` }}
            >
              <span className="text-[9.5px] font-bold px-1.5 -mt-3 rounded bg-[var(--surface)] text-[var(--text-tertiary)] font-mono-num">
                Target {formatNumber(state.targetCalories)}
              </span>
            </div>

            {recent7.map((item) => {
              const hasCal = item.stats.calories > 0;
              const hPct = hasCal
                ? Math.max(10, Math.round((item.stats.calories / maxCal) * 100))
                : 5;
              const met = item.stats.pct >= 85;
              return (
                <div
                  key={item.iso}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-1.5"
                >
                  <span className="text-[10px] font-bold text-[var(--text-tertiary)] font-mono-num">
                    {hasCal ? `${(item.stats.calories / 1000).toFixed(1)}k` : '0'}
                  </span>
                  <div className="w-full max-w-[26px] flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-lg rounded-b-sm transition-all duration-300 ${
                        !hasCal
                          ? 'bg-[var(--surface-2)]'
                          : met
                            ? 'bg-[var(--accent)]'
                            : 'bg-[var(--border-strong)]'
                      }`}
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    {item.dayName}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
