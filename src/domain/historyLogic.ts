import { formatDecimalPtBr } from './format';
import type { Session, SetLog } from './types';

export interface ExerciseSessionSummary {
  sessionId: number;
  sessionName: string;
  dateIso: string;
  sets: SetLog[];
  maxLoadKg: number;
  totalVolumeKg: number;
  bestSetLoadKg: number;
  bestSetReps: number;
}

export interface LoadChartPoint {
  sessionId: number;
  dateLabel: string;
  loadKg: number;
  x: number;
  y: number;
  isLatest: boolean;
  isPeak: boolean;
}

export interface LoadChartTick {
  value: number;
  label: string;
  y: number;
}

export interface LoadChartModel {
  points: LoadChartPoint[];
  minKg: number;
  maxKg: number;
  yTicks: LoadChartTick[];
}

export function formatShortDatePtBr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

export function buildExerciseHistory(
  sessions: Session[],
  setLogs: SetLog[],
  exerciseId: number,
): ExerciseSessionSummary[] {
  const completedById = new Map<number, Session>();
  for (const session of sessions) {
    if (session.status === 'completed' && session.id !== undefined) {
      completedById.set(session.id, session);
    }
  }

  const grouped = new Map<number, SetLog[]>();
  for (const log of setLogs) {
    if (
      log.exerciseId !== exerciseId ||
      log.undoneAt ||
      !completedById.has(log.sessionId)
    ) {
      continue;
    }
    const list = grouped.get(log.sessionId) ?? [];
    list.push(log);
    grouped.set(log.sessionId, list);
  }

  const summaries: ExerciseSessionSummary[] = [];
  for (const [sessionId, logs] of grouped.entries()) {
    const session = completedById.get(sessionId);
    if (!session) continue;

    const sortedSets = [...logs].sort((a, b) => a.setIndex - b.setIndex);
    let maxLoadKg = 0;
    let totalVolume = 0;
    let bestSetLoadKg = 0;
    let bestSetReps = 0;

    for (const set of sortedSets) {
      const load = set.loadKg ?? 0;
      const reps = set.reps ?? 0;
      if (load > maxLoadKg) {
        maxLoadKg = load;
      }
      totalVolume += load * reps;
      if (
        load > bestSetLoadKg ||
        (load === bestSetLoadKg && reps > bestSetReps)
      ) {
        bestSetLoadKg = load;
        bestSetReps = reps;
      }
    }

    summaries.push({
      sessionId,
      sessionName: session.name,
      dateIso: session.finishedAt ?? session.startedAt,
      sets: sortedSets,
      maxLoadKg: Math.round(maxLoadKg * 100) / 100,
      totalVolumeKg: Math.round(totalVolume * 100) / 100,
      bestSetLoadKg: Math.round(bestSetLoadKg * 100) / 100,
      bestSetReps,
    });
  }

  return summaries.sort((a, b) => b.dateIso.localeCompare(a.dateIso));
}

const CHART_WIDTH = 320;
const CHART_HEIGHT = 140;
const MARGIN = { left: 44, right: 16, top: 18, bottom: 26 };

export function buildLoadChartModel(
  historyDesc: ExerciseSessionSummary[],
  maxPoints = 12,
): LoadChartModel {
  if (historyDesc.length === 0) {
    return { points: [], minKg: 0, maxKg: 0, yTicks: [] };
  }

  const chronological = [...historyDesc.slice(0, maxPoints)].reverse();
  const loads = chronological.map((item) => item.maxLoadKg);
  const rawMin = Math.min(...loads);
  const rawMax = Math.max(...loads);

  const minKg = rawMin === rawMax ? Math.max(0, rawMin - 2.5) : rawMin;
  const maxKg = rawMin === rawMax ? rawMax + 2.5 : rawMax;
  const spanKg = maxKg - minKg || 1;

  const plotWidth = CHART_WIDTH - MARGIN.left - MARGIN.right;
  const plotHeight = CHART_HEIGHT - MARGIN.top - MARGIN.bottom;

  let peakIndex = 0;
  for (let i = 1; i < chronological.length; i += 1) {
    if (chronological[i].maxLoadKg >= chronological[peakIndex].maxLoadKg) {
      peakIndex = i;
    }
  }

  const points: LoadChartPoint[] = chronological.map((item, idx) => {
    const x =
      chronological.length === 1
        ? MARGIN.left + plotWidth / 2
        : MARGIN.left + (idx / (chronological.length - 1)) * plotWidth;
    const ratio = (item.maxLoadKg - minKg) / spanKg;
    const y = MARGIN.top + plotHeight - ratio * plotHeight;

    return {
      sessionId: item.sessionId,
      dateLabel: formatShortDatePtBr(item.dateIso),
      loadKg: item.maxLoadKg,
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
      isLatest: idx === chronological.length - 1,
      isPeak: idx === peakIndex,
    };
  });

  const midKg = Math.round(((minKg + maxKg) / 2) * 100) / 100;
  const tickValues = [minKg, midKg, maxKg];
  const yTicks: LoadChartTick[] = tickValues.map((val) => {
    const ratio = (val - minKg) / spanKg;
    const y = MARGIN.top + plotHeight - ratio * plotHeight;
    return {
      value: val,
      label: formatDecimalPtBr(val),
      y: Math.round(y * 100) / 100,
    };
  });

  return {
    points,
    minKg,
    maxKg,
    yTicks,
  };
}
