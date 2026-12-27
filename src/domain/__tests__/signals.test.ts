import { describe, expect, it } from 'vitest';
import {
  computeWeeklyAverageWeight,
  computeWeeklyMuscleVolume,
  computeWeeklySignal,
  computeWeightMetrics,
} from '../signals';
import type { WeeklyCheckIn, WorkoutSession } from '../types';

function makeCheckIn(
  weekNumber: number,
  weights: [number | null, number | null, number | null, number | null],
  overrides: Partial<WeeklyCheckIn> = {}
): WeeklyCheckIn {
  return {
    weekNumber,
    weights,
    waistCm: null,
    dietAdherencePct: 90,
    workoutsDone: 5,
    cardioDone: 2,
    sleepHours: 7.5,
    recoveryScore: 8,
    hipPainScore: 0,
    updatedAt: '2027-01-01T08:00:00.000Z',
    ...overrides,
  };
}

describe('signals & evolution metrics', () => {
  it('computes weekly average weight ignoring null slots', () => {
    expect(computeWeeklyAverageWeight([78.0, 77.8, null, 77.6])).toBe(77.8);
    expect(computeWeeklyAverageWeight([null, null, null, null])).toBeNull();
  });

  it('computes weekly and cumulative deltas against base weight 78.3 kg', () => {
    const checkIns = [
      makeCheckIn(1, [78.0, 77.8, 77.9, null]), // avg 77.90
      makeCheckIn(2, [77.5, 77.4, 77.3, null]), // avg 77.40
    ];
    const metrics = computeWeightMetrics(checkIns, 78.3);
    expect(metrics[0].averageKg).toBe(77.9);
    expect(metrics[0].weeklyDeltaKg).toBe(-0.4);
    expect(metrics[0].cumulativeDeltaKg).toBe(-0.4);

    expect(metrics[1].averageKg).toBe(77.4);
    expect(metrics[1].weeklyDeltaKg).toBe(-0.5);
    expect(metrics[1].cumulativeDeltaKg).toBe(-0.9);
  });

  it('triggers ideal pace signal when losing 0.3 to 0.7 kg/week', () => {
    const checkIns = [makeCheckIn(1, [77.9, 77.8, 77.7, null])]; // -0.5 vs 78.3
    const signal = computeWeeklySignal(1, checkIns, 78.3);
    expect(signal.severity).toBe('success');
  });

  it('prioritizes hip pain alert when hipPainScore >= 4', () => {
    const checkIns = [
      makeCheckIn(1, [77.9, 77.8, 77.7, null], { hipPainScore: 5 }),
    ];
    const signal = computeWeeklySignal(1, checkIns, 78.3);
    expect(signal.severity).toBe('danger');
    expect(signal.title).toContain('Quadril');
  });

  it('triggers deload signal on weeks 7 and 14', () => {
    const signal7 = computeWeeklySignal(7, [], 78.3);
    const signal14 = computeWeeklySignal(14, [], 78.3);
    expect(signal7.severity).toBe('info');
    expect(signal14.severity).toBe('info');
  });

  it('detects plateau over 3 weeks with >= 85% adherence', () => {
    const checkIns = [
      makeCheckIn(1, [77.8, 77.8, 77.8, null]),
      makeCheckIn(2, [77.8, 77.7, 77.8, null]),
      makeCheckIn(3, [77.8, 77.8, 77.7, null]),
    ];
    const signal = computeWeeklySignal(3, checkIns, 78.3);
    expect(signal.severity).toBe('warning');
    expect(signal.title).toContain('Platô');
  });

  it('detects rapid weight loss > 0.9 kg/week for 2 consecutive weeks', () => {
    const checkIns = [
      makeCheckIn(1, [78.0, 78.0, 78.0, null]), // -0.3
      makeCheckIn(2, [76.9, 76.9, 76.9, null]), // -1.1
      makeCheckIn(3, [75.8, 75.8, 75.8, null]), // -1.1
    ];
    const signal = computeWeeklySignal(3, checkIns, 78.3);
    expect(signal.severity).toBe('warning');
    expect(signal.title).toContain('Perda rápida');
  });

  it('aggregates completed sets by muscle group', () => {
    const session: WorkoutSession = {
      workoutId: 'lower-a',
      weekNumber: 3,
      phase: 'principal',
      startedAt: '2027-01-12T17:30:00Z',
      finishedAt: '2027-01-12T18:20:00Z',
      durationSeconds: 3000,
      warmupCompleted: true,
      exercises: [
        {
          exerciseId: 'lower-a-1', // Quadríceps
          sets: [
            { setIndex: 1, weightKg: 100, repsOrSec: 10, completed: true },
            { setIndex: 2, weightKg: 100, repsOrSec: 10, completed: true },
            { setIndex: 3, weightKg: 100, repsOrSec: 9, completed: false },
          ],
        },
      ],
    };
    const volume = computeWeeklyMuscleVolume([session]);
    const quads = volume.find((v) => v.muscleGroup === 'Quadríceps');
    expect(quads?.completedSets).toBe(2);
  });
});
