import { describe, expect, it } from 'vitest';
import type { ForgeBackupData } from '../backup';
import {
  buildSheetsPushPayload,
  mapEquipmentPtBr,
  mapMuscleGroupPtBr,
  mapTechniquePtBr,
  normalizeBaseKey,
  normalizeExactKey,
  reconcilePlanWithLocalData,
  validateSheetsPlanPayload,
} from '../sheetsSyncLogic';

describe('sheetsSyncLogic', () => {
  it('matches exercises across minor parenthetical/bracket variations with normalizeBaseKey', () => {
    expect(normalizeExactKey('  Leg Press 45°  ')).toBe('leg press 45°');
    expect(normalizeBaseKey('Prancha RKC (ou Ab-Wheel)')).toBe('prancha rkc');
    expect(normalizeBaseKey('Prancha RKC (ou Ab-Wheel / Rodinha)')).toBe(
      'prancha rkc',
    );
    expect(normalizeBaseKey('Rosca Direta [Super-série A]')).toBe(
      'rosca direta',
    );
  });

  it('maps PT-BR muscle groups, techniques, and equipment', () => {
    expect(mapMuscleGroupPtBr('Quadríceps')).toBe('quads');
    expect(mapMuscleGroupPtBr('Posteriores')).toBe('hamstrings');
    expect(mapMuscleGroupPtBr('Peitoral')).toBe('chest');
    expect(mapTechniquePtBr('Super-série')).toBe('superset');
    expect(mapTechniquePtBr('Drop-set')).toBe('drop_set');
    expect(mapEquipmentPtBr('Halteres')).toBe('dumbbell');
    expect(mapEquipmentPtBr('Polia / Cabo')).toBe('cable');
  });

  it('validates valid plan payloads and rejects malformed or empty ones', () => {
    const valid = validateSheetsPlanPayload({
      ok: true,
      version: 1,
      fetchedAt: '2027-01-04T10:00:00.000Z',
      workouts: [
        {
          name: 'Lower A',
          items: [
            {
              name: 'Leg Press 45°',
              targetSets: 3,
              targetRepRange: '8-12',
              extraFields: { Cadência: '3-1-1-0' },
            },
          ],
        },
      ],
      dietGoals: {
        kcalTarget: 2050,
        proteinTargetG: 160,
        carbsTargetG: 220,
        fatTargetG: 58,
      },
      mealTemplates: [],
    });
    expect(valid.ok).toBe(true);

    const empty = validateSheetsPlanPayload({
      ok: true,
      workouts: [],
      mealTemplates: [],
      dietGoals: null,
    });
    expect(empty.ok).toBe(false);

    const errored = validateSheetsPlanPayload({
      ok: false,
      error: 'Token inválido',
    });
    expect(errored).toEqual({ ok: false, error: 'Token inválido' });
  });

  it('reconciles plan preserving local IDs, archiving removed meals, and propagating extraFields', () => {
    const localData: ForgeBackupData = {
      exercises: [
        {
          id: 10,
          name: 'Prancha RKC (ou Ab-Wheel)',
          modality: 'calisthenics',
          defaultLoadStepKg: 2.5,
          defaultRestSec: 60,
          archived: false,
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
      ],
      workoutTemplates: [
        {
          id: 5,
          name: 'Lower A',
          modality: 'strength',
          items: [{ exerciseId: 10, targetSets: 2 }],
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
      ],
      sessions: [],
      setLogs: [],
      dietGoals: null,
      mealTemplates: [
        {
          id: 1,
          name: 'Café da Manhã',
          kcal: 400,
          carbsG: 45,
          fatG: 15,
          proteinG: 22,
          order: 1,
          archived: false,
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
        {
          id: 2,
          name: 'Ceia Antiga',
          kcal: 200,
          carbsG: 10,
          fatG: 5,
          proteinG: 25,
          order: 2,
          archived: false,
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
      ],
      mealLogs: [],
      waterLogs: [],
    };

    const validated = validateSheetsPlanPayload({
      ok: true,
      version: 1,
      fetchedAt: '2027-01-04T10:00:00.000Z',
      workouts: [
        {
          name: 'Lower A',
          items: [
            {
              name: 'Prancha RKC (ou Ab-Wheel / Rodinha)',
              muscleGroupRaw: 'Core',
              targetSets: 3,
              targetRepRange: '30-45s',
              extraFields: { Cadência: 'Isometria' },
            },
            {
              name: 'Cadeira Extensora',
              muscleGroupRaw: 'Quadríceps',
              equipmentRaw: 'Máquina',
              targetSets: 3,
            },
          ],
        },
      ],
      dietGoals: {
        kcalTarget: 2050,
        proteinTargetG: 165,
        carbsTargetG: 220,
        fatTargetG: 58,
        waterTargetMl: 3000,
      },
      mealTemplates: [
        {
          name: 'Café da Manhã',
          scheduledTime: '07:30',
          kcal: 420,
          proteinG: 23,
          carbsG: 46,
          fatG: 16,
          order: 1,
          extraFields: { 'Fibras (g)': '6g' },
        },
      ],
    });

    if (!validated.ok) throw new Error('Expected valid plan');

    const result = reconcilePlanWithLocalData(
      validated.plan,
      localData,
      '2027-01-04T12:00:00.000Z',
    );

    expect(result.exercises).toHaveLength(2);
    expect(result.exercises[0].id).toBe(10);
    expect(result.exercises[0].extraFields).toEqual({ Cadência: 'Isometria' });
    expect(result.exercises[1].id).toBeUndefined();
    expect(result.exercises[1].muscleGroup).toBe('quads');
    expect(result.exercises[1].equipment).toBe('machine');

    expect(result.workoutTemplates[0].id).toBe(5);
    expect(result.workoutTemplates[0].items[0].exerciseId).toBe(10);
    expect(result.workoutTemplates[0].items[1].exerciseId).toBeUndefined();

    const activeMeals = result.mealTemplates.filter((m) => !m.archived);
    const archivedMeals = result.mealTemplates.filter((m) => m.archived);
    expect(activeMeals).toHaveLength(1);
    expect(activeMeals[0].id).toBe(1);
    expect(activeMeals[0].extraFields).toEqual({ 'Fibras (g)': '6g' });
    expect(archivedMeals).toHaveLength(1);
    expect(archivedMeals[0].id).toBe(2);

    expect(result.extraFieldKeys).toEqual(['Cadência', 'Fibras (g)']);
  });

  it('builds push payload with strongest set, isometric holdSec, and weekly adherence', () => {
    const data: ForgeBackupData = {
      exercises: [
        {
          id: 1,
          name: 'Leg Press 45°',
          modality: 'strength',
          defaultLoadStepKg: 5,
          defaultRestSec: 120,
          archived: false,
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
        {
          id: 2,
          name: 'Prancha RKC',
          modality: 'calisthenics',
          defaultLoadStepKg: 2.5,
          defaultRestSec: 60,
          archived: false,
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
      ],
      workoutTemplates: [],
      sessions: [
        {
          id: 100,
          name: 'Lower A',
          modality: 'strength',
          status: 'completed',
          startedAt: '2027-01-05T18:00:00.000Z',
          finishedAt: '2027-01-05T18:55:00.000Z',
          activeExerciseIndex: 0,
        },
      ],
      setLogs: [
        {
          id: 1,
          sessionId: 100,
          exerciseId: 1,
          setIndex: 1,
          modality: 'strength',
          loadKg: 100,
          reps: 10,
          completedAt: '2027-01-05T18:10:00.000Z',
        },
        {
          id: 2,
          sessionId: 100,
          exerciseId: 1,
          setIndex: 2,
          modality: 'strength',
          loadKg: 110,
          reps: 9,
          completedAt: '2027-01-05T18:15:00.000Z',
        },
        {
          id: 3,
          sessionId: 100,
          exerciseId: 1,
          setIndex: 3,
          modality: 'strength',
          loadKg: 140,
          reps: 12,
          completedAt: '2027-01-05T18:16:00.000Z',
          undoneAt: '2027-01-05T18:16:30.000Z',
        },
        {
          id: 4,
          sessionId: 100,
          exerciseId: 2,
          setIndex: 1,
          modality: 'calisthenics',
          loadKg: 0,
          holdSec: 40,
          completedAt: '2027-01-05T18:45:00.000Z',
        },
      ],
      dietGoals: {
        id: 'default',
        kcalTarget: 2000,
        carbsTargetG: 200,
        fatTargetG: 60,
        proteinTargetG: 160,
        updatedAt: '2027-01-05T00:00:00.000Z',
      },
      mealTemplates: [],
      mealLogs: [
        {
          id: 1,
          date: '2027-01-05',
          name: 'Almoço',
          kcal: 1000,
          carbsG: 100,
          fatG: 30,
          proteinG: 80,
          consumedAt: '2027-01-05T12:30:00.000Z',
        },
        {
          id: 2,
          date: '2027-01-05',
          name: 'Jantar',
          kcal: 1000,
          carbsG: 100,
          fatG: 30,
          proteinG: 80,
          consumedAt: '2027-01-05T20:30:00.000Z',
        },
      ],
      waterLogs: [
        {
          date: '2027-01-05',
          amountMl: 3000,
          updatedAt: '2027-01-05T21:00:00.000Z',
        },
      ],
    };

    const payload = buildSheetsPushPayload(data, 'secret-token');

    expect(payload.workoutLogRows).toHaveLength(3); // undone set excluded
    expect(payload.weeklyLoadSummary).toEqual([
      {
        sessionName: 'Lower A',
        exerciseName: 'Leg Press 45°',
        dateKey: '2027-01-05',
        loadKg: 110,
        repsOrSec: 9,
      },
      {
        sessionName: 'Lower A',
        exerciseName: 'Prancha RKC',
        dateKey: '2027-01-05',
        loadKg: 0,
        repsOrSec: 40,
      },
    ]);
    expect(payload.weeklyAdherenceSummary).toEqual([
      {
        weekStartDate: '2027-01-04',
        completedWorkouts: 1,
        dietAdherencePct: 100,
      },
    ]);
  });

  it('validates and reconciles controlPanel snapshot from Resumo & Metas', () => {
    const validated = validateSheetsPlanPayload({
      ok: true,
      version: 1,
      fetchedAt: '2027-01-04T10:00:00.000Z',
      currentWeek: 1,
      currentPhase: 'Adaptação',
      cycleStartDate: '2027-01-04',
      workouts: [],
      mealTemplates: [],
      controlPanel: {
        title: 'PAINEL DE CONTROLE — AELTON',
        subtitle: 'Objetivo: Físico atlético e definido',
        sections: [
          {
            title: 'EVOLUÇÃO CORPORAL',
            items: [
              { label: 'Peso Inicial (medido)', value: '77,2 kg' },
              { label: 'Meta Calórica (Fase 1)', value: '2.050 kcal' },
            ],
          },
        ],
        weeklyRoutine: [
          {
            day: 'Terça-feira (flex.)',
            workout: 'Lower A — Quadríceps + Core',
            suggestedTime: '17:30–18:45',
            preWorkoutMeal: '16:45 (pré-treino)',
            notes: 'Aquecimento de quadril obrigatório.',
            extraFields: { 'Cardio Extra': '15 min' },
          },
        ],
        criteria: [
          {
            label: 'Ritmo ideal de perda',
            description: 'Média semanal caindo 0,3 a 0,7 kg/sem.',
          },
        ],
      },
    });

    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const result = reconcilePlanWithLocalData(
      validated.plan,
      {
        exercises: [],
        workoutTemplates: [],
        sessions: [],
        setLogs: [],
        dietGoals: null,
        mealTemplates: [],
      },
      '2027-01-04T12:00:00.000Z',
    );

    expect(result.controlPanel).not.toBeNull();
    expect(result.controlPanel?.currentWeek).toBe(1);
    expect(result.controlPanel?.currentPhase).toBe('Adaptação');
    expect(result.controlPanel?.sections).toHaveLength(1);
    expect(result.controlPanel?.weeklyRoutine[0].extraFields).toEqual({
      'Cardio Extra': '15 min',
    });
    expect(result.controlPanel?.criteria).toHaveLength(1);
    expect(result.extraFieldKeys).toEqual(['Cardio Extra']);
  });

  it('prunes removed workout templates and archives removed exercises when workouts are present', () => {
    const localData: ForgeBackupData = {
      exercises: [
        {
          id: 10,
          name: 'Supino Reto',
          modality: 'strength',
          defaultLoadStepKg: 2.5,
          defaultRestSec: 90,
          archived: false,
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
        {
          id: 11,
          name: 'Exercício Removido',
          modality: 'strength',
          defaultLoadStepKg: 2.5,
          defaultRestSec: 90,
          archived: false,
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
      ],
      workoutTemplates: [
        {
          id: 5,
          name: 'Upper A',
          modality: 'strength',
          items: [{ exerciseId: 10, targetSets: 3 }],
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
        {
          id: 6,
          name: 'Treino Antigo',
          modality: 'strength',
          items: [{ exerciseId: 11, targetSets: 3 }],
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
      ],
      sessions: [],
      setLogs: [],
      dietGoals: null,
      mealTemplates: [],
      mealLogs: [],
      waterLogs: [],
    };

    const validated = validateSheetsPlanPayload({
      ok: true,
      version: 1,
      fetchedAt: '2027-01-04T10:00:00.000Z',
      workouts: [
        {
          name: 'Upper A',
          items: [{ name: 'Supino Reto', targetSets: 4 }],
        },
      ],
      mealTemplates: [],
    });
    if (!validated.ok) throw new Error('Expected valid plan');

    const result = reconcilePlanWithLocalData(
      validated.plan,
      localData,
      '2027-01-04T12:00:00.000Z',
    );

    expect(result.removedWorkoutTemplateIds).toEqual([6]);
    const activeEx = result.exercises.filter((e) => !e.archived);
    const archivedEx = result.exercises.filter((e) => e.archived);
    expect(activeEx.map((e) => e.id)).toEqual([10]);
    expect(archivedEx.map((e) => e.id)).toEqual([11]);
    expect(result.summaryText).toContain('1 treinos · 1 exercícios');
  });

  it('does not prune workouts or archive exercises on a controlPanel-only payload', () => {
    const localData: ForgeBackupData = {
      exercises: [
        {
          id: 10,
          name: 'Supino Reto',
          modality: 'strength',
          defaultLoadStepKg: 2.5,
          defaultRestSec: 90,
          archived: false,
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
      ],
      workoutTemplates: [
        {
          id: 5,
          name: 'Upper A',
          modality: 'strength',
          items: [{ exerciseId: 10, targetSets: 3 }],
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
      ],
      sessions: [],
      setLogs: [],
      dietGoals: null,
      mealTemplates: [],
      mealLogs: [],
      waterLogs: [],
    };

    const validated = validateSheetsPlanPayload({
      ok: true,
      version: 1,
      fetchedAt: '2027-01-04T10:00:00.000Z',
      workouts: [],
      mealTemplates: [],
      controlPanel: {
        sections: [
          {
            title: 'EVOLUÇÃO CORPORAL',
            items: [{ label: 'Peso', value: '77 kg' }],
          },
        ],
        weeklyRoutine: [],
        criteria: [],
      },
    });
    if (!validated.ok) throw new Error('Expected valid plan');

    const result = reconcilePlanWithLocalData(validated.plan, localData);
    expect(result.removedWorkoutTemplateIds).toEqual([]);
    expect(result.exercises).toEqual([]);
  });

  it('tolerates partial invalid items/meals with warnings and preserves valid data', () => {
    const validated = validateSheetsPlanPayload({
      ok: true,
      version: 1,
      fetchedAt: '2027-01-04T10:00:00.000Z',
      workouts: [
        {
          name: 'Upper A',
          items: [
            { name: 'Supino Reto', targetSets: 3 },
            { name: '', targetSets: 0 },
          ],
        },
      ],
      mealTemplates: [
        { name: 'Café', kcal: 400, proteinG: 25, carbsG: 45, fatG: 12, order: 1 },
        { name: '', kcal: -10, proteinG: 0, carbsG: 0, fatG: 0, order: 2 },
      ],
      dietGoals: { kcalTarget: -100, proteinTargetG: 0, carbsTargetG: 0, fatTargetG: 0 },
    });

    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    expect(validated.plan.workouts).toHaveLength(1);
    expect(validated.plan.workouts[0].items).toHaveLength(1);
    expect(validated.plan.mealTemplates).toHaveLength(1);
    expect(validated.plan.dietGoals).toBeNull();
    expect(validated.plan.warnings?.length).toBeGreaterThanOrEqual(3);
  });

  it('does not archive local meals when pulled payload has mealTemplates: []', () => {
    const localData: ForgeBackupData = {
      exercises: [],
      workoutTemplates: [],
      sessions: [],
      setLogs: [],
      dietGoals: null,
      mealTemplates: [
        {
          id: 1,
          name: 'Café da Manhã',
          kcal: 400,
          carbsG: 45,
          fatG: 15,
          proteinG: 22,
          order: 1,
          archived: false,
          createdAt: '2027-01-01T00:00:00.000Z',
          updatedAt: '2027-01-01T00:00:00.000Z',
        },
      ],
      mealLogs: [],
      waterLogs: [],
    };

    const validated = validateSheetsPlanPayload({
      ok: true,
      version: 1,
      fetchedAt: '2027-01-04T10:00:00.000Z',
      workouts: [{ name: 'Upper A', items: [{ name: 'Supino', targetSets: 3 }] }],
      mealTemplates: [],
    });
    if (!validated.ok) throw new Error('Expected valid plan');

    const result = reconcilePlanWithLocalData(validated.plan, localData);
    expect(result.mealTemplates).toEqual([]);
  });
});
