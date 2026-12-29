import type {
  AppMeta,
  Exercise,
  Session,
  SetLog,
  WorkoutTemplate,
} from './types';

export const BACKUP_SCHEMA_VERSION = 1;

export interface ForgeBackupData {
  exercises: Exercise[];
  workoutTemplates: WorkoutTemplate[];
  sessions: Session[];
  setLogs: SetLog[];
}

export interface ForgeBackupFile {
  app: 'forge';
  schemaVersion: number;
  exportedAt: string;
  data: ForgeBackupData;
}

export type BackupParseResult =
  | { ok: true; backup: ForgeBackupFile }
  | { ok: false; error: string };

export interface BackupReminder {
  shouldWarn: boolean;
  reason: string | null;
  daysSinceLastBackup: number | null;
}

export function buildBackupFile(
  data: ForgeBackupData,
  exportedAtIso: string = new Date().toISOString(),
): ForgeBackupFile {
  return {
    app: 'forge',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: exportedAtIso,
    data,
  };
}

export function buildBackupFileName(
  date: Date = new Date(),
  prefix = 'forge-backup',
): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${prefix}-${year}-${month}-${day}.txt`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidExercise(item: unknown): item is Exercise {
  if (!isRecord(item)) return false;
  return (
    typeof item.name === 'string' &&
    item.name.trim().length > 0 &&
    typeof item.modality === 'string' &&
    typeof item.defaultLoadStepKg === 'number' &&
    Number.isFinite(item.defaultLoadStepKg) &&
    item.defaultLoadStepKg > 0 &&
    typeof item.defaultRestSec === 'number' &&
    Number.isFinite(item.defaultRestSec) &&
    item.defaultRestSec >= 0 &&
    typeof item.archived === 'boolean'
  );
}

function isValidWorkoutTemplate(item: unknown): item is WorkoutTemplate {
  if (!isRecord(item)) return false;
  if (
    typeof item.name !== 'string' ||
    item.name.trim().length === 0 ||
    typeof item.modality !== 'string' ||
    !Array.isArray(item.items)
  ) {
    return false;
  }
  return item.items.every(
    (entry) =>
      isRecord(entry) &&
      typeof entry.exerciseId === 'number' &&
      typeof entry.targetSets === 'number' &&
      entry.targetSets >= 1,
  );
}

function isValidSession(item: unknown): item is Session {
  if (!isRecord(item)) return false;
  return (
    typeof item.name === 'string' &&
    typeof item.modality === 'string' &&
    (item.status === 'in_progress' || item.status === 'completed') &&
    typeof item.startedAt === 'string' &&
    typeof item.activeExerciseIndex === 'number'
  );
}

function isValidSetLog(item: unknown): item is SetLog {
  if (!isRecord(item)) return false;
  return (
    typeof item.sessionId === 'number' &&
    typeof item.exerciseId === 'number' &&
    typeof item.setIndex === 'number' &&
    (item.modality === 'strength' || item.modality === 'calisthenics') &&
    typeof item.completedAt === 'string'
  );
}

export function parseAndValidateBackup(rawText: string): BackupParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'O arquivo não contém JSON válido.',
    };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'Estrutura de backup inválida.' };
  }

  if (parsed.app !== 'forge') {
    return {
      ok: false,
      error: 'Este arquivo não pertence ao aplicativo Forge.',
    };
  }

  if (parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Versão de backup não suportada (${String(parsed.schemaVersion)}).`,
    };
  }

  if (
    typeof parsed.exportedAt !== 'string' ||
    Number.isNaN(new Date(parsed.exportedAt).getTime())
  ) {
    return { ok: false, error: 'Data de exportação ausente ou inválida.' };
  }

  if (!isRecord(parsed.data)) {
    return { ok: false, error: 'Campo "data" ausente no arquivo de backup.' };
  }

  const { exercises, workoutTemplates, sessions, setLogs } = parsed.data;
  if (
    !Array.isArray(exercises) ||
    !Array.isArray(workoutTemplates) ||
    !Array.isArray(sessions) ||
    !Array.isArray(setLogs)
  ) {
    return {
      ok: false,
      error: 'O backup precisa conter exercises, workoutTemplates, sessions e setLogs.',
    };
  }

  if (!exercises.every(isValidExercise)) {
    return { ok: false, error: 'Lista de exercícios inválida no backup.' };
  }
  if (!workoutTemplates.every(isValidWorkoutTemplate)) {
    return { ok: false, error: 'Lista de treinos inválida no backup.' };
  }
  if (!sessions.every(isValidSession)) {
    return { ok: false, error: 'Lista de sessões inválida no backup.' };
  }
  if (!setLogs.every(isValidSetLog)) {
    return { ok: false, error: 'Lista de séries inválida no backup.' };
  }

  return {
    ok: true,
    backup: {
      app: 'forge',
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: parsed.exportedAt,
      data: {
        exercises,
        workoutTemplates,
        sessions,
        setLogs,
      },
    },
  };
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function evaluateBackupReminder(
  meta: Pick<AppMeta, 'lastBackupAt' | 'sessionsSinceLastBackup'> | undefined,
  completedSessionsCount: number,
  nowMs: number = Date.now(),
): BackupReminder {
  const sessionsSince = meta?.sessionsSinceLastBackup ?? 0;
  let daysSinceLastBackup: number | null = null;

  if (meta?.lastBackupAt) {
    const parsedMs = new Date(meta.lastBackupAt).getTime();
    if (!Number.isNaN(parsedMs)) {
      const diffMs = Math.max(0, nowMs - parsedMs);
      daysSinceLastBackup = Math.floor(diffMs / (24 * 60 * 60 * 1000));
      if (diffMs >= SEVEN_DAYS_MS) {
        return {
          shouldWarn: true,
          reason: `Último backup há ${daysSinceLastBackup} dias.`,
          daysSinceLastBackup,
        };
      }
    }
  }

  if (sessionsSince >= 5) {
    return {
      shouldWarn: true,
      reason: `${sessionsSince} treinos concluídos desde o último backup.`,
      daysSinceLastBackup,
    };
  }

  if (!meta?.lastBackupAt && completedSessionsCount >= 5) {
    return {
      shouldWarn: true,
      reason: `${completedSessionsCount} treinos concluídos sem backup.`,
      daysSinceLastBackup: null,
    };
  }

  return {
    shouldWarn: false,
    reason: null,
    daysSinceLastBackup,
  };
}
