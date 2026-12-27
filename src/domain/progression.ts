import type {
  ExerciseLog,
  ExerciseSpec,
  Phase,
  ProgressionAdvice,
} from './types';

export function getPhaseForWeek(weekNumber: number): Phase {
  if (weekNumber <= 2) return 'adaptacao';
  if (weekNumber === 7 || weekNumber === 14) return 'deload';
  if (weekNumber >= 15) return 'reavaliacao';
  return 'principal';
}

export function getTargetSets(exercise: ExerciseSpec, phase: Phase): number {
  if (phase === 'adaptacao' || phase === 'deload') {
    return exercise.setsAdaptacao;
  }
  return exercise.setsPrincipal;
}

export function getTargetRir(exercise: ExerciseSpec, phase: Phase): string {
  if (phase === 'adaptacao') return '2–3';
  if (phase === 'deload') return '3–4';
  return exercise.rirTarget;
}

export function getCurrentWeekNumber(
  cycleStartDate: string,
  today: Date = new Date(),
  manualWeekOverride: number | null = null
): number {
  if (manualWeekOverride !== null && manualWeekOverride >= 1 && manualWeekOverride <= 16) {
    return manualWeekOverride;
  }
  const [year, month, day] = cycleStartDate.split('-').map(Number);
  if (!year || !month || !day) return 1;

  const startUtc = Date.UTC(year, month - 1, day);
  const todayUtc = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  const diffDays = Math.floor((todayUtc - startUtc) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 1;
  const week = Math.floor(diffDays / 7) + 1;
  return Math.min(16, Math.max(1, week));
}

function roundLoadKg(value: number): number {
  if (value <= 0) return 0;
  // Round to nearest 1 kg if >= 20 kg, else nearest 0.5 kg
  if (value >= 20) {
    return Math.round(value);
  }
  return Math.round(value * 2) / 2;
}

export function getBestSet(log: ExerciseLog | undefined): {
  weightKg: number | null;
  repsOrSec: number | null;
} {
  if (!log) return { weightKg: null, repsOrSec: null };
  const completed = log.sets.filter(
    (s) => s.completed && s.repsOrSec !== null && s.repsOrSec > 0
  );
  if (completed.length === 0) return { weightKg: null, repsOrSec: null };

  const best = completed.reduce((acc, cur) => {
    const accW = acc.weightKg ?? 0;
    const curW = cur.weightKg ?? 0;
    if (curW > accW) return cur;
    if (curW === accW && (cur.repsOrSec ?? 0) > (acc.repsOrSec ?? 0)) return cur;
    return acc;
  }, completed[0]);

  return {
    weightKg: best.weightKg,
    repsOrSec: best.repsOrSec,
  };
}

export function computeNextStep(
  exercise: ExerciseSpec,
  lastLog: ExerciseLog | undefined,
  targetSets: number
): ProgressionAdvice {
  const completed = (lastLog?.sets ?? []).filter(
    (s) => s.completed && s.repsOrSec !== null && s.repsOrSec > 0
  );

  if (completed.length === 0) {
    return {
      status: 'first_time',
      badgeText: 'Definir carga base',
      detailText: `Busque ${targetSets}×${exercise.repMin}–${exercise.repMax}${
        exercise.unit === 'seconds' ? 's' : ''
      } com técnica limpa.`,
      suggestedWeightKg: exercise.isCalisthenics ? 0 : null,
      lastBestWeightKg: null,
      lastBestReps: null,
    };
  }

  const best = getBestSet(lastLog);
  const allSetsHitCeiling =
    completed.length >= targetSets &&
    completed.every((s) => (s.repsOrSec ?? 0) >= exercise.repMax);

  if (allSetsHitCeiling) {
    if (exercise.unit === 'seconds') {
      return {
        status: 'advance_isometric',
        badgeText: 'Avançar variação / +5s',
        detailText: `Você fechou todas as séries no teto (${exercise.repMax}s). Avance a variação ou adicione carga leve.`,
        suggestedWeightKg: best.weightKg,
        lastBestWeightKg: best.weightKg,
        lastBestReps: best.repsOrSec,
      };
    }

    const baseWeight = best.weightKg ?? 0;
    if (exercise.isCalisthenics && baseWeight === 0) {
      return {
        status: 'advance_calisthenics',
        badgeText: 'Adicionar carga / variação',
        detailText: `Você fechou ${targetSets}×${exercise.repMax} limpas! Adicione 2–5 kg externos ou avance a variação.`,
        suggestedWeightKg: 2.5,
        lastBestWeightKg: 0,
        lastBestReps: best.repsOrSec,
      };
    }

    const nextWeight = Math.max(baseWeight + 1, roundLoadKg(baseWeight * 1.035));
    return {
      status: 'increase_weight',
      badgeText: `Subir para ${nextWeight} kg`,
      detailText: `Teto atingido (${targetSets}×${exercise.repMax}). Suba ~2,5–5% e volte para a base (${exercise.repMin} reps).`,
      suggestedWeightKg: nextWeight,
      lastBestWeightKg: best.weightKg,
      lastBestReps: best.repsOrSec,
    };
  }

  const unitLabel = exercise.unit === 'seconds' ? 's' : ' reps';
  return {
    status: 'maintain',
    badgeText: 'Manter carga e subir reps',
    detailText: `Mantenha ${best.weightKg ?? 0} kg até fechar ${targetSets}×${exercise.repMax}${unitLabel} limpas.`,
    suggestedWeightKg: best.weightKg,
    lastBestWeightKg: best.weightKg,
    lastBestReps: best.repsOrSec,
  };
}
