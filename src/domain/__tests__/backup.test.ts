import { describe, expect, it } from 'vitest';
import {
  buildBackupFile,
  buildBackupFileName,
  evaluateBackupReminder,
  parseAndValidateBackup,
} from '../backup';

const SAMPLE_DATA = {
  exercises: [
    {
      id: 1,
      name: 'Supino reto',
      modality: 'strength' as const,
      defaultLoadStepKg: 2.5,
      defaultRestSec: 90,
      archived: false,
      createdAt: '2026-12-28T10:00:00.000Z',
      updatedAt: '2026-12-28T10:00:00.000Z',
    },
  ],
  workoutTemplates: [
    {
      id: 1,
      name: 'Treino A',
      modality: 'strength' as const,
      items: [{ exerciseId: 1, targetSets: 3, targetReps: 8 }],
      createdAt: '2026-12-28T10:00:00.000Z',
      updatedAt: '2026-12-28T10:00:00.000Z',
    },
  ],
  sessions: [
    {
      id: 1,
      templateId: 1,
      name: 'Treino A',
      modality: 'strength' as const,
      status: 'completed' as const,
      startedAt: '2026-12-28T10:00:00.000Z',
      finishedAt: '2026-12-28T10:30:00.000Z',
      activeExerciseIndex: 0,
    },
  ],
  setLogs: [
    {
      id: 1,
      sessionId: 1,
      exerciseId: 1,
      setIndex: 1,
      modality: 'strength' as const,
      loadKg: 100,
      reps: 6,
      completedAt: '2026-12-28T10:05:00.000Z',
    },
  ],
};

describe('backup', () => {
  it('gera nome de arquivo .txt padrão e de segurança', () => {
    const date = new Date(2026, 11, 28);
    expect(buildBackupFileName(date)).toBe('forge-backup-2026-12-28.txt');
    expect(buildBackupFileName(date, 'forge-backup-seguranca')).toBe(
      'forge-backup-seguranca-2026-12-28.txt',
    );
  });

  it('serializa e valida um backup válido completo', () => {
    const file = buildBackupFile(SAMPLE_DATA, '2026-12-28T12:00:00.000Z');
    const result = parseAndValidateBackup(JSON.stringify(file));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.backup.data.exercises[0].name).toBe('Supino reto');
      expect(result.backup.data.setLogs[0].loadKg).toBe(100);
    }
  });

  it('rejeita JSON inválido, app diferente, versão incompatível e tabelas ausentes', () => {
    expect(parseAndValidateBackup('{invalido').ok).toBe(false);
    expect(
      parseAndValidateBackup(JSON.stringify({ app: 'outro', schemaVersion: 1 })).ok,
    ).toBe(false);
    expect(
      parseAndValidateBackup(
        JSON.stringify({
          app: 'forge',
          schemaVersion: 99,
          exportedAt: '2026-12-28T12:00:00.000Z',
          data: SAMPLE_DATA,
        }),
      ).ok,
    ).toBe(false);
    expect(
      parseAndValidateBackup(
        JSON.stringify({
          app: 'forge',
          schemaVersion: 1,
          exportedAt: '2026-12-28T12:00:00.000Z',
          data: { exercises: [] },
        }),
      ).ok,
    ).toBe(false);
  });

  it('avisa após 5 treinos ou 7 dias sem backup, mas não com app vazio ou backup recente', () => {
    const now = new Date('2026-12-28T12:00:00.000Z').getTime();

    expect(
      evaluateBackupReminder({ lastBackupAt: undefined, sessionsSinceLastBackup: 0 }, 0, now)
        .shouldWarn,
    ).toBe(false);

    expect(
      evaluateBackupReminder(
        { lastBackupAt: '2026-12-25T12:00:00.000Z', sessionsSinceLastBackup: 2 },
        2,
        now,
      ).shouldWarn,
    ).toBe(false);

    const fiveSessions = evaluateBackupReminder(
      { lastBackupAt: '2026-12-27T12:00:00.000Z', sessionsSinceLastBackup: 5 },
      5,
      now,
    );
    expect(fiveSessions.shouldWarn).toBe(true);

    const sevenDays = evaluateBackupReminder(
      { lastBackupAt: '2026-12-21T12:00:00.000Z', sessionsSinceLastBackup: 1 },
      1,
      now,
    );
    expect(sevenDays.shouldWarn).toBe(true);
    expect(sevenDays.daysSinceLastBackup).toBe(7);
  });

  it('mantem retrocompatibilidade com backup v1 e valida v2 com dados de dieta', () => {
    const v1Raw = JSON.stringify({
      app: 'forge',
      schemaVersion: 1,
      exportedAt: '2026-12-28T12:00:00.000Z',
      data: SAMPLE_DATA,
    });
    const v1Parsed = parseAndValidateBackup(v1Raw);
    expect(v1Parsed.ok).toBe(true);
    if (v1Parsed.ok) {
      expect(v1Parsed.backup.schemaVersion).toBe(1);
      expect(v1Parsed.backup.data.mealTemplates).toEqual([]);
      expect(v1Parsed.backup.data.mealLogs).toEqual([]);
    }

    const v2File = buildBackupFile(
      {
        ...SAMPLE_DATA,
        dietGoals: {
          id: 'default',
          kcalTarget: 2450,
          carbsTargetG: 200,
          fatTargetG: 80,
          proteinTargetG: 120,
          waterTargetMl: 2500,
          updatedAt: '2026-12-31T10:00:00.000Z',
        },
        mealTemplates: [
          {
            id: 1,
            name: 'Almoço',
            scheduledTime: '12:30',
            kcal: 530,
            carbsG: 64,
            fatG: 12,
            proteinG: 44,
            order: 1,
            archived: false,
            createdAt: '2026-12-31T10:00:00.000Z',
            updatedAt: '2026-12-31T10:00:00.000Z',
          },
        ],
        mealLogs: [
          {
            id: 1,
            date: '2026-12-31',
            templateId: 1,
            name: 'Almoço',
            kcal: 530,
            carbsG: 64,
            fatG: 12,
            proteinG: 44,
            consumedAt: '2026-12-31T12:35:00.000Z',
          },
        ],
        waterLogs: [
          {
            date: '2026-12-31',
            amountMl: 1500,
            updatedAt: '2026-12-31T14:00:00.000Z',
          },
        ],
      },
      '2026-12-31T13:00:00.000Z',
    );
    const v2Parsed = parseAndValidateBackup(JSON.stringify(v2File));
    expect(v2Parsed.ok).toBe(true);
    if (v2Parsed.ok) {
      expect(v2Parsed.backup.schemaVersion).toBe(2);
      expect(v2Parsed.backup.data.dietGoals?.kcalTarget).toBe(2450);
      expect(v2Parsed.backup.data.mealTemplates?.[0].name).toBe('Almoço');
      expect(v2Parsed.backup.data.mealLogs?.[0].kcal).toBe(530);
      expect(v2Parsed.backup.data.waterLogs?.[0].amountMl).toBe(1500);
    }
  });

  it('preserva e valida metadados ricos de exercícios e itens de treino no backup', () => {
    const richBackup = buildBackupFile(
      {
        exercises: [
          {
            ...SAMPLE_DATA.exercises[0],
            muscleGroup: 'chest',
            secondaryMuscles: ['triceps', 'shoulders'],
            equipment: 'barbell',
            defaultTechnique: 'pyramid',
            defaultRepRange: '6-10',
            defaultRir: '1-2',
            tempo: '3-1-1-0',
            executionNotes: 'Controlar descida.',
          },
        ],
        workoutTemplates: [
          {
            ...SAMPLE_DATA.workoutTemplates[0],
            items: [
              {
                exerciseId: 1,
                targetSets: 4,
                restSec: 120,
                technique: 'drop_set',
                targetRepRange: '8-12',
                targetRir: '0',
                notes: 'Drop na última série.',
              },
            ],
          },
        ],
        sessions: SAMPLE_DATA.sessions,
        setLogs: SAMPLE_DATA.setLogs,
      },
      '2027-01-01T12:00:00.000Z',
    );

    const parsed = parseAndValidateBackup(JSON.stringify(richBackup));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.backup.data.exercises[0].muscleGroup).toBe('chest');
      expect(parsed.backup.data.exercises[0].defaultTechnique).toBe('pyramid');
      expect(parsed.backup.data.workoutTemplates[0].items[0].technique).toBe(
        'drop_set',
      );
      expect(parsed.backup.data.workoutTemplates[0].items[0].notes).toBe(
        'Drop na última série.',
      );
    }
  });
});
