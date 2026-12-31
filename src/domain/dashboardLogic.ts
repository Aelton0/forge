import { formatDecimalPtBr } from './format';
import type { Session, SetLog, WorkoutTemplate } from './types';

export interface WeekDayItem {
  key: string;
  dow: string;
  dom: number;
  isToday: boolean;
  hasCompletedWorkout: boolean;
}

export interface DashboardMetrics {
  weeklyWorkouts: number;
  weeklyWorkoutTarget: number;
  weeklyVolumeKg: number;
  weeklyVolumeLabel: string;
  streakDays: number;
  weeklySets: number;
  weeklySetsTarget: number;
  adherencePct: number;
  monthlyPrCount: number;
}

const DOW_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

function toLocalDayKey(date: Date): string {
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

export function buildCurrentWeekDays(
  sessions: Session[],
  referenceDate: Date = new Date()
): WeekDayItem[] {
  const completedKeys = new Set<string>();
  for (const s of sessions) {
    if (s.status !== 'completed') continue;
    const dt = new Date(s.finishedAt ?? s.startedAt);
    if (!Number.isNaN(dt.getTime())) {
      completedKeys.add(toLocalDayKey(dt));
    }
  }

  const todayKey = toLocalDayKey(referenceDate);
  const sunday = startOfLocalWeekSunday(referenceDate);

  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i);
    const key = toLocalDayKey(day);
    return {
      key,
      dow: DOW_LABELS[i],
      dom: day.getDate(),
      isToday: key === todayKey,
      hasCompletedWorkout: completedKeys.has(key),
    };
  });
}

export function formatVolumeCompact(totalKg: number): string {
  if (totalKg >= 1000) {
    return `${formatDecimalPtBr(Math.round((totalKg / 1000) * 10) / 10)} t`;
  }
  return `${Math.round(totalKg)} kg`;
}

export function computeDashboardMetrics(
  sessions: Session[],
  setLogs: SetLog[],
  referenceDate: Date = new Date(),
  weeklyWorkoutTarget = 4,
  weeklySetsTarget = 60
): DashboardMetrics {
  const completedSessions = sessions.filter((s) => s.status === 'completed');
  const completedSessionIds = new Set(
    completedSessions.map((s) => s.id).filter((id): id is number => id !== undefined)
  );

  const weekStart = startOfLocalWeekSunday(referenceDate);
  const weekEnd = new Date(
    weekStart.getFullYear(),
    weekStart.getMonth(),
    weekStart.getDate() + 7
  );

  const weeklySessionIds = new Set<number>();
  const completedDayKeys = new Set<string>();

  for (const s of completedSessions) {
    const dt = new Date(s.finishedAt ?? s.startedAt);
    if (Number.isNaN(dt.getTime())) continue;
    completedDayKeys.add(toLocalDayKey(dt));
    if (dt >= weekStart && dt < weekEnd && s.id !== undefined) {
      weeklySessionIds.add(s.id);
    }
  }

  let weeklyVolumeKg = 0;
  let weeklySets = 0;

  for (const log of setLogs) {
    if (log.undoneAt || !weeklySessionIds.has(log.sessionId)) continue;
    weeklySets += 1;
    weeklyVolumeKg += (log.loadKg ?? 0) * (log.reps ?? 0);
  }

  let streakDays = 0;
  const cursor = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  if (!completedDayKeys.has(toLocalDayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (completedDayKeys.has(toLocalDayKey(cursor))) {
    streakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const thirtyDaysAgoMs =
    referenceDate.getTime() - 30 * 24 * 60 * 60 * 1000;
  const validLogs = setLogs
    .filter((l) => !l.undoneAt && completedSessionIds.has(l.sessionId))
    .sort((a, b) => a.completedAt.localeCompare(b.completedAt));

  const bestByExercise = new Map<number, number>();
  let monthlyPrCount = 0;
  for (const log of validLogs) {
    const load = log.loadKg ?? 0;
    if (load <= 0) continue;
    const prevBest = bestByExercise.get(log.exerciseId);
    if (prevBest === undefined) {
      bestByExercise.set(log.exerciseId, load);
      continue;
    }
    if (load > prevBest) {
      bestByExercise.set(log.exerciseId, load);
      const t = new Date(log.completedAt).getTime();
      if (!Number.isNaN(t) && t >= thirtyDaysAgoMs) {
        monthlyPrCount += 1;
      }
    }
  }

  const weeklyWorkouts = weeklySessionIds.size;
  const adherencePct = Math.min(
    100,
    Math.round((weeklyWorkouts / Math.max(1, weeklyWorkoutTarget)) * 100)
  );

  return {
    weeklyWorkouts,
    weeklyWorkoutTarget,
    weeklyVolumeKg: Math.round(weeklyVolumeKg * 100) / 100,
    weeklyVolumeLabel: formatVolumeCompact(weeklyVolumeKg),
    streakDays,
    weeklySets,
    weeklySetsTarget,
    adherencePct,
    monthlyPrCount,
  };
}

export function formatLastPerformedLabel(
  sessions: Session[],
  templateId: number | undefined,
  referenceDate: Date = new Date()
): string {
  if (templateId === undefined) return 'Novo';
  const matches = sessions
    .filter((s) => s.status === 'completed' && s.templateId === templateId)
    .sort((a, b) =>
      (b.finishedAt ?? b.startedAt).localeCompare(a.finishedAt ?? a.startedAt)
    );

  if (matches.length === 0) return 'Novo';
  const latest = new Date(matches[0].finishedAt ?? matches[0].startedAt);
  if (Number.isNaN(latest.getTime())) return 'Novo';

  const startToday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const startLatest = new Date(
    latest.getFullYear(),
    latest.getMonth(),
    latest.getDate()
  );
  const diffDays = Math.round(
    (startToday.getTime() - startLatest.getTime()) / (24 * 60 * 60 * 1000)
  );

  if (diffDays <= 0) return 'Hoje';
  if (diffDays === 1) return 'Ontem';
  return `Há ${diffDays} dias`;
}

export function pickSuggestedWorkout(
  templates: WorkoutTemplate[],
  sessions: Session[]
): WorkoutTemplate | null {
  if (templates.length === 0) return null;

  const templateIds = new Set(
    templates.map((t) => t.id).filter((id): id is number => id !== undefined)
  );

  const latestCompleted = sessions
    .filter(
      (s) =>
        s.status === 'completed' &&
        s.templateId !== undefined &&
        templateIds.has(s.templateId)
    )
    .sort((a, b) =>
      (b.finishedAt ?? b.startedAt).localeCompare(a.finishedAt ?? a.startedAt)
    )[0];

  if (!latestCompleted) {
    return templates[0];
  }

  const idx = templates.findIndex((t) => t.id === latestCompleted.templateId);
  if (idx === -1) return templates[0];
  return templates[(idx + 1) % templates.length];
}
