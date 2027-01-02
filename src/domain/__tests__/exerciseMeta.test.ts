import { describe, expect, it } from 'vitest';
import {
  getEquipmentLabel,
  getMuscleGroupLabel,
  getTechniqueInfo,
  parseInitialRepsFromRange,
  resolveExercisePrescription,
} from '../exerciseMeta';
import type { Exercise, WorkoutItem } from '../types';

const BASE_EXERCISE: Exercise = {
  id: 1,
  name: 'Supino Inclinado',
  modality: 'strength',
  defaultLoadStepKg: 2.5,
  defaultRestSec: 90,
  muscleGroup: 'chest',
  secondaryMuscles: ['shoulders', 'triceps', 'chest'],
  equipment: 'dumbbell',
  defaultTechnique: 'normal',
  defaultRepRange: '8-12',
  defaultRir: '1-2',
  tempo: '3-1-1-0',
  executionNotes: 'Manter escápulas retraídas.',
  archived: false,
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};

describe('exerciseMeta', () => {
  it('retorna labels e informações para agrupamentos, equipamentos e técnicas', () => {
    expect(getMuscleGroupLabel('chest')).toBe('Peito');
    expect(getMuscleGroupLabel(undefined)).toBeUndefined();
    expect(getEquipmentLabel('dumbbell')).toBe('Halteres');
    expect(getEquipmentLabel(undefined)).toBeUndefined();
    expect(getTechniqueInfo('drop_set').label).toBe('Drop-set');
    expect(getTechniqueInfo(undefined).id).toBe('normal');
  });

  it('resolve prescrição usando padrões do exercício e remove músculo principal dos secundários', () => {
    const resolved = resolveExercisePrescription(BASE_EXERCISE);
    expect(resolved.muscleGroupLabel).toBe('Peito');
    expect(resolved.secondaryMuscles).toEqual(['shoulders', 'triceps']);
    expect(resolved.secondaryMuscleLabels).toEqual(['Ombros', 'Tríceps']);
    expect(resolved.equipmentLabel).toBe('Halteres');
    expect(resolved.technique).toBe('normal');
    expect(resolved.techniqueIsOverridden).toBe(false);
    expect(resolved.targetRepRange).toBe('8-12');
    expect(resolved.targetRir).toBe('1-2');
    expect(resolved.tempo).toBe('3-1-1-0');
    expect(resolved.executionNotes).toBe('Manter escápulas retraídas.');
    expect(resolved.restSec).toBe(90);
    expect(resolved.loadStepKg).toBe(2.5);
  });

  it('prioriza sobrescritas do item do treino sobre os padrões do exercício', () => {
    const item: WorkoutItem = {
      exerciseId: 1,
      targetSets: 4,
      restSec: 120,
      technique: 'drop_set',
      targetRepRange: '10-15',
      targetRir: '0',
      notes: 'Drop na última série.',
    };

    const resolved = resolveExercisePrescription(BASE_EXERCISE, item);
    expect(resolved.technique).toBe('drop_set');
    expect(resolved.techniqueLabel).toBe('Drop-set');
    expect(resolved.techniqueIsOverridden).toBe(true);
    expect(resolved.targetRepRange).toBe('10-15');
    expect(resolved.targetRir).toBe('0');
    expect(resolved.restSec).toBe(120);
    expect(resolved.workoutNotes).toBe('Drop na última série.');
  });

  it('ignora strings em branco ao resolver prescrição', () => {
    const item: WorkoutItem = {
      exerciseId: 1,
      targetSets: 3,
      targetRepRange: '   ',
      targetRir: '',
      notes: '  ',
    };

    const resolved = resolveExercisePrescription(BASE_EXERCISE, item);
    expect(resolved.targetRepRange).toBe('8-12');
    expect(resolved.targetRir).toBe('1-2');
    expect(resolved.workoutNotes).toBeUndefined();
  });

  it('extrai repetições iniciais de faixas de texto ou usa fallback', () => {
    expect(parseInitialRepsFromRange('8-12')).toBe(8);
    expect(parseInitialRepsFromRange('10–15')).toBe(10);
    expect(parseInitialRepsFromRange('12')).toBe(12);
    expect(parseInitialRepsFromRange('   ', 10)).toBe(10);
    expect(parseInitialRepsFromRange(undefined, 6)).toBe(6);
    expect(parseInitialRepsFromRange('até a falha', 9)).toBe(9);
  });
});
