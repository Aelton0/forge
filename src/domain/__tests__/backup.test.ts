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
});
