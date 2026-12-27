import { ALL_EXERCISES, MUSCLE_TARGETS } from './program';
import type {
  MuscleGroup,
  MuscleGroupVolume,
  WeeklyCheckIn,
  WeeklySignal,
  WorkoutSession,
} from './types';

export function computeWeeklyAverageWeight(
  weights: readonly (number | null)[]
): number | null {
  const valid = weights.filter(
    (w): w is number => typeof w === 'number' && !Number.isNaN(w) && w > 0
  );
  if (valid.length === 0) return null;
  const sum = valid.reduce((acc, w) => acc + w, 0);
  return Math.round((sum / valid.length) * 100) / 100;
}

export interface WeekWeightSummary {
  weekNumber: number;
  averageKg: number | null;
  weeklyDeltaKg: number | null;
  cumulativeDeltaKg: number | null;
}

export function computeWeightMetrics(
  checkIns: WeeklyCheckIn[],
  baseWeightKg: number
): WeekWeightSummary[] {
  const sorted = [...checkIns].sort((a, b) => a.weekNumber - b.weekNumber);
  let prevAvg = baseWeightKg;
  const results: WeekWeightSummary[] = [];

  for (const item of sorted) {
    const avg = computeWeeklyAverageWeight(item.weights);
    if (avg === null) {
      results.push({
        weekNumber: item.weekNumber,
        averageKg: null,
        weeklyDeltaKg: null,
        cumulativeDeltaKg: null,
      });
      continue;
    }

    const weeklyDelta = Math.round((avg - prevAvg) * 100) / 100;
    const cumulativeDelta = Math.round((avg - baseWeightKg) * 100) / 100;
    prevAvg = avg;

    results.push({
      weekNumber: item.weekNumber,
      averageKg: avg,
      weeklyDeltaKg: weeklyDelta,
      cumulativeDeltaKg: cumulativeDelta,
    });
  }

  return results;
}

export function computeWeeklySignal(
  weekNumber: number,
  checkIns: WeeklyCheckIn[],
  baseWeightKg: number
): WeeklySignal {
  const current = checkIns.find((c) => c.weekNumber === weekNumber);

  // 1. Hip pain safety check takes highest priority
  if (current?.hipPainScore !== null && current?.hipPainScore !== undefined) {
    if (current.hipPainScore >= 4) {
      return {
        severity: 'danger',
        title: `Alerta de Quadril (${current.hipPainScore}/10)`,
        message:
          'Dor relevante registrada no iliopsoas/quadril. Reduza carga nos treinos Lower, reforce o aquecimento e avalie com fisioterapeuta se persistir.',
      };
    }
    if (current.hipPainScore >= 1) {
      return {
        severity: 'warning',
        title: `Monitorar Quadril (${current.hipPainScore}/10)`,
        message:
          'Desconforto leve no quadril. Capriche no aquecimento obrigatório e mantenha os pés mais altos no Leg Press.',
      };
    }
  }

  // 2. Scheduled Deload weeks (7 and 14)
  if (weekNumber === 7 || weekNumber === 14) {
    return {
      severity: 'info',
      title: `Semana ${weekNumber} — Deload Programado`,
      message:
        'Reduza para 2 séries por exercício com 3–4 RIR para dissipar fadiga e consolidar ganhos.',
    };
  }

  const metrics = computeWeightMetrics(checkIns, baseWeightKg);
  const currentMetric = metrics.find((m) => m.weekNumber === weekNumber);

  if (!currentMetric || currentMetric.averageKg === null) {
    return {
      severity: 'neutral',
      title: 'Aguardando pesagens',
      message:
        'Registre 3–4 pesagens em jejum na semana para calcular sua média e tendência.',
    };
  }

  const weeklyDelta = currentMetric.weeklyDeltaKg ?? 0;

  // 3. Rapid weight loss (> 0.9 kg/week for 2+ consecutive weeks after week 1)
  if (weekNumber >= 3) {
    const prevMetric = metrics.find((m) => m.weekNumber === weekNumber - 1);
    if (
      prevMetric &&
      prevMetric.weeklyDeltaKg !== null &&
      weeklyDelta < -0.9 &&
      prevMetric.weeklyDeltaKg < -0.9
    ) {
      return {
        severity: 'warning',
        title: 'Perda rápida demais (>0,9 kg/sem)',
        message:
          'Queda acima de 0,9 kg/sem por 2 semanas seguidas. Se houver fadiga ou queda de força, adicione +150–200 kcal/dia em carboidratos.',
      };
    }
  }

  // 4. Real plateau (2–3 weeks stalled with >85% diet adherence)
  if (weekNumber >= 3) {
    const recent = metrics.filter(
      (m) =>
        m.weekNumber >= weekNumber - 2 &&
        m.weekNumber <= weekNumber &&
        m.averageKg !== null
    );
    const recentCheckIns = checkIns.filter(
      (c) => c.weekNumber >= weekNumber - 2 && c.weekNumber <= weekNumber
    );
    const highAdherence =
      recentCheckIns.length >= 2 &&
      recentCheckIns.every((c) => (c.dietAdherencePct ?? 0) >= 85);

    if (recent.length >= 3 && highAdherence) {
      const avgs = recent.map((r) => r.averageKg as number);
      const spread = Math.max(...avgs) - Math.min(...avgs);
      if (spread <= 0.15) {
        return {
          severity: 'warning',
          title: 'Platô real detectado (3 semanas)',
          message:
            'Peso estagnado por 3 semanas com >85% de aderência. Reduza 150 kcal/dia OU adicione +1.500 passos/dia.',
        };
      }
    }
  }

  // 5. Ideal loss pace (-0.3 to -0.7 kg/week)
  if (weeklyDelta <= -0.3 && weeklyDelta >= -0.7) {
    return {
      severity: 'success',
      title: 'Ritmo ideal de perda',
      message: `Média caiu ${Math.abs(weeklyDelta).toFixed(2)} kg nesta semana (alvo: 0,3–0,7 kg/sem). Mantenha o plano igual.`,
    };
  }

  return {
    severity: 'neutral',
    title: 'Evolução em acompanhamento',
    message:
      'Continue registrando suas pesagens e aderência; reavalie tendências a cada 3–4 semanas.',
  };
}

const EXERCISE_BY_ID = new Map(ALL_EXERCISES.map((ex) => [ex.id, ex]));

export function computeWeeklyMuscleVolume(
  sessions: WorkoutSession[]
): MuscleGroupVolume[] {
  const counts = new Map<MuscleGroup, number>();

  for (const session of sessions) {
    for (const exLog of session.exercises) {
      const spec = EXERCISE_BY_ID.get(exLog.exerciseId);
      if (!spec) continue;
      const completedCount = exLog.sets.filter((s) => s.completed).length;
      if (completedCount === 0) continue;
      counts.set(
        spec.muscleGroup,
        (counts.get(spec.muscleGroup) ?? 0) + completedCount
      );
    }
  }

  return (Object.keys(MUSCLE_TARGETS) as MuscleGroup[]).map((muscleGroup) => ({
    muscleGroup,
    completedSets: counts.get(muscleGroup) ?? 0,
    targetMin: MUSCLE_TARGETS[muscleGroup].min,
    targetMax: MUSCLE_TARGETS[muscleGroup].max,
  }));
}
