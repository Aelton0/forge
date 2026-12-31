import type { DietGoals, MealLog, MealTemplate } from './types';

export interface DietWeekDay {
  dateKey: string;
  weekdayShort: string;
  dayNumber: number;
  isToday: boolean;
  isSelected: boolean;
}

export interface DailyDietSummary {
  consumedKcal: number;
  plannedKcal: number;
  remainingKcal: number;
  overKcal: number;
  carbsG: number;
  fatG: number;
  proteinG: number;
  carbsTargetG: number;
  fatTargetG: number;
  proteinTargetG: number;
  carbsRatio: number;
  fatRatio: number;
  proteinRatio: number;
}

export interface PartitionedDayMeals {
  upcoming: MealTemplate[];
  consumed: MealLog[];
}

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function startOfLocalWeekSunday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - d.getDay());
  return d;
}

export function buildDietWeekDays(
  selectedDateKey: string,
  referenceDate: Date = new Date()
): DietWeekDay[] {
  const todayKey = toLocalDateKey(referenceDate);
  const sunday = startOfLocalWeekSunday(referenceDate);

  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(
      sunday.getFullYear(),
      sunday.getMonth(),
      sunday.getDate() + i
    );
    const dateKey = toLocalDateKey(day);
    return {
      dateKey,
      weekdayShort: WEEKDAY_SHORT[i],
      dayNumber: day.getDate(),
      isToday: dateKey === todayKey,
      isSelected: dateKey === selectedDateKey,
    };
  });
}

export function estimateKcalFromMacros(
  carbsG: number,
  fatG: number,
  proteinG: number
): number {
  return Math.max(
    0,
    Math.round(carbsG * 4 + fatG * 9 + proteinG * 4)
  );
}

function clampRatio(value: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(1, Math.max(0, value / target));
}

export function computeDailyDietSummary(
  goals: Pick<
    DietGoals,
    'kcalTarget' | 'carbsTargetG' | 'fatTargetG' | 'proteinTargetG'
  >,
  logs: MealLog[]
): DailyDietSummary {
  let consumedKcal = 0;
  let carbsG = 0;
  let fatG = 0;
  let proteinG = 0;

  for (const log of logs) {
    consumedKcal += Math.max(0, log.kcal);
    carbsG += Math.max(0, log.carbsG);
    fatG += Math.max(0, log.fatG);
    proteinG += Math.max(0, log.proteinG);
  }

  const plannedKcal = Math.max(0, goals.kcalTarget);
  const remainingKcal = Math.max(0, plannedKcal - consumedKcal);
  const overKcal = Math.max(0, consumedKcal - plannedKcal);

  return {
    consumedKcal: Math.round(consumedKcal),
    plannedKcal: Math.round(plannedKcal),
    remainingKcal: Math.round(remainingKcal),
    overKcal: Math.round(overKcal),
    carbsG: Math.round(carbsG),
    fatG: Math.round(fatG),
    proteinG: Math.round(proteinG),
    carbsTargetG: Math.round(goals.carbsTargetG),
    fatTargetG: Math.round(goals.fatTargetG),
    proteinTargetG: Math.round(goals.proteinTargetG),
    carbsRatio: clampRatio(carbsG, goals.carbsTargetG),
    fatRatio: clampRatio(fatG, goals.fatTargetG),
    proteinRatio: clampRatio(proteinG, goals.proteinTargetG),
  };
}

export function partitionDayMeals(
  templates: MealTemplate[],
  logsForDate: MealLog[]
): PartitionedDayMeals {
  const loggedTemplateIds = new Set<number>();
  for (const log of logsForDate) {
    if (log.templateId !== undefined) {
      loggedTemplateIds.add(log.templateId);
    }
  }

  const upcoming = templates
    .filter(
      (tpl) =>
        !tpl.archived &&
        tpl.id !== undefined &&
        !loggedTemplateIds.has(tpl.id)
    )
    .sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      const timeA = a.scheduledTime ?? '99:99';
      const timeB = b.scheduledTime ?? '99:99';
      if (timeA !== timeB) return timeA.localeCompare(timeB);
      return (a.id ?? 0) - (b.id ?? 0);
    });

  const consumed = [...logsForDate].sort((a, b) =>
    b.consumedAt.localeCompare(a.consumedAt)
  );

  return { upcoming, consumed };
}

export interface WaterProgress {
  amountMl: number;
  targetMl: number;
  ratio: number;
}

export function computeWaterProgress(
  amountMl: number,
  targetMl: number
): WaterProgress {
  const safeAmount = Math.max(0, Math.round(amountMl));
  const safeTarget = Math.max(1, Math.round(targetMl));
  return {
    amountMl: safeAmount,
    targetMl: safeTarget,
    ratio: Math.min(1, Math.max(0, safeAmount / safeTarget)),
  };
}
