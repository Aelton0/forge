import { describe, expect, it } from 'vitest';
import { WORKOUT_TEMPLATES } from '../program';
import {
  computeNextStep,
  getCurrentWeekNumber,
  getPhaseForWeek,
  getTargetRir,
  getTargetSets,
} from '../progression';

describe('progression domain logic', () => {
  it('maps weeks 1-16 to the spreadsheet phases accurately', () => {
    expect(getPhaseForWeek(1)).toBe('adaptacao');
    expect(getPhaseForWeek(2)).toBe('adaptacao');
    expect(getPhaseForWeek(3)).toBe('principal');
    expect(getPhaseForWeek(7)).toBe('deload');
    expect(getPhaseForWeek(8)).toBe('principal');
    expect(getPhaseForWeek(14)).toBe('deload');
    expect(getPhaseForWeek(15)).toBe('reavaliacao');
    expect(getPhaseForWeek(16)).toBe('reavaliacao');
  });

  it('adjusts target sets and RIR by phase', () => {
    const legPress = WORKOUT_TEMPLATES['lower-a'].exercises[0];
    expect(getTargetSets(legPress, 'adaptacao')).toBe(2);
    expect(getTargetSets(legPress, 'principal')).toBe(3);
    expect(getTargetSets(legPress, 'deload')).toBe(2);

    expect(getTargetRir(legPress, 'adaptacao')).toBe('2–3');
    expect(getTargetRir(legPress, 'deload')).toBe('3–4');
    expect(getTargetRir(legPress, 'principal')).toBe('2');
  });

  it('computes current week number clamped between 1 and 16', () => {
    expect(getCurrentWeekNumber('2026-12-28', new Date(2026, 11, 26))).toBe(1);
    expect(getCurrentWeekNumber('2026-12-28', new Date(2026, 11, 28))).toBe(1);
    expect(getCurrentWeekNumber('2026-12-28', new Date(2027, 0, 4))).toBe(2);
    expect(getCurrentWeekNumber('2026-12-28', new Date(2027, 1, 8))).toBe(7);
    expect(getCurrentWeekNumber('2026-12-28', new Date(2027, 5, 1))).toBe(16);
    expect(getCurrentWeekNumber('2026-12-28', new Date(2026, 11, 28), 5)).toBe(5);
  });

  it('suggests base load on first time', () => {
    const legPress = WORKOUT_TEMPLATES['lower-a'].exercises[0];
    const advice = computeNextStep(legPress, undefined, 2);
    expect(advice.status).toBe('first_time');
    expect(advice.suggestedWeightKg).toBeNull();
  });

  it('maintains weight when not all sets reach repMax', () => {
    const legPress = WORKOUT_TEMPLATES['lower-a'].exercises[0];
    const advice = computeNextStep(
      legPress,
      {
        exerciseId: legPress.id,
        sets: [
          { setIndex: 1, weightKg: 100, repsOrSec: 12, completed: true },
          { setIndex: 2, weightKg: 100, repsOrSec: 10, completed: true },
          { setIndex: 3, weightKg: 100, repsOrSec: 9, completed: true },
        ],
      },
      3
    );
    expect(advice.status).toBe('maintain');
    expect(advice.suggestedWeightKg).toBe(100);
  });

  it('increases weight by ~2.5-5% when all target sets reach repMax', () => {
    const legPress = WORKOUT_TEMPLATES['lower-a'].exercises[0];
    const advice = computeNextStep(
      legPress,
      {
        exerciseId: legPress.id,
        sets: [
          { setIndex: 1, weightKg: 100, repsOrSec: 12, completed: true },
          { setIndex: 2, weightKg: 100, repsOrSec: 12, completed: true },
          { setIndex: 3, weightKg: 100, repsOrSec: 12, completed: true },
        ],
      },
      3
    );
    expect(advice.status).toBe('increase_weight');
    expect(advice.suggestedWeightKg).toBe(103);
  });

  it('suggests adding external load or variation for bodyweight calisthenics at ceiling', () => {
    const pullUp = WORKOUT_TEMPLATES['upper'].exercises[0];
    const advice = computeNextStep(
      pullUp,
      {
        exerciseId: pullUp.id,
        sets: [
          { setIndex: 1, weightKg: 0, repsOrSec: 10, completed: true },
          { setIndex: 2, weightKg: 0, repsOrSec: 10, completed: true },
          { setIndex: 3, weightKg: 0, repsOrSec: 10, completed: true },
        ],
      },
      3
    );
    expect(advice.status).toBe('advance_calisthenics');
    expect(advice.suggestedWeightKg).toBe(2.5);
  });

  it('suggests advancing variation for isometric core holds at ceiling', () => {
    const plank = WORKOUT_TEMPLATES['lower-a'].exercises[5];
    const advice = computeNextStep(
      plank,
      {
        exerciseId: plank.id,
        sets: [
          { setIndex: 1, weightKg: 0, repsOrSec: 45, completed: true },
          { setIndex: 2, weightKg: 0, repsOrSec: 45, completed: true },
        ],
      },
      2
    );
    expect(advice.status).toBe('advance_isometric');
  });
});
