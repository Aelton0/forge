import type {
  AppMeta,
  DietGoals,
  Exercise,
  MealLog,
  MealTemplate,
  Session,
  SetLog,
  WaterLog,
  WorkoutTemplate,
} from './types';

export const BACKUP_SCHEMA_VERSION = 2;

export interface ForgeBackupData {
  exercises: Exercise[];
  workoutTemplates: WorkoutTemplate[];
  sessions: Session[];
  setLogs: SetLog[];
  dietGoals?: DietGoals | null;
  mealTemplates?: MealTemplate[];
  mealLogs?: MealLog[];
  waterLogs?: WaterLog[];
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

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function isOptionalExtraFields(value: unknown): boolean {
  if (value === undefined) return true;
  if (!isRecord(value)) return false;
  return Object.values(value).every((v) => typeof v === 'string');
}

function isValidExercise(item: unknown): item is Exercise {
  if (!isRecord(item)) return false;
  if (
    item.secondaryMuscles !== undefined &&
    (!Array.isArray(item.secondaryMuscles) ||
      !item.secondaryMuscles.every((m) => typeof m === 'string'))
  ) {
    return false;
  }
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
    typeof item.archived === 'boolean' &&
    isOptionalString(item.muscleGroup) &&
    isOptionalString(item.equipment) &&
    isOptionalString(item.defaultTechnique) &&
    isOptionalString(item.defaultRepRange) &&
    isOptionalString(item.defaultRir) &&
    isOptionalString(item.tempo) &&
    isOptionalString(item.executionNotes) &&
    isOptionalExtraFields(item.extraFields)
  );
}

function isValidWorkoutTemplate(item: unknown): item is WorkoutTemplate {
  if (!isRecord(item)) return false;
  if (
    typeof item.name !== 'string' ||
    item.name.trim().length === 0 ||
    typeof item.modality !== 'string' ||
    !Array.isArray(item.items) ||
    !isOptionalExtraFields(item.extraFields)
  ) {
    return false;
  }
  return item.items.every(
    (entry) =>
      isRecord(entry) &&
      typeof entry.exerciseId === 'number' &&
      typeof entry.targetSets === 'number' &&
      entry.targetSets >= 1 &&
      (entry.restSec === undefined ||
        (typeof entry.restSec === 'number' &&
          Number.isFinite(entry.restSec) &&
          entry.restSec >= 0)) &&
      isOptionalString(entry.technique) &&
      isOptionalString(entry.targetRepRange) &&
      isOptionalString(entry.targetRir) &&
      isOptionalString(entry.notes) &&
      isOptionalExtraFields(entry.extraFields),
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

function isValidDietGoals(item: unknown): item is DietGoals {
  if (!isRecord(item)) return false;
  return (
    item.id === 'default' &&
    typeof item.kcalTarget === 'number' &&
    Number.isFinite(item.kcalTarget) &&
    item.kcalTarget > 0 &&
    typeof item.carbsTargetG === 'number' &&
    Number.isFinite(item.carbsTargetG) &&
    item.carbsTargetG >= 0 &&
    typeof item.fatTargetG === 'number' &&
    Number.isFinite(item.fatTargetG) &&
    item.fatTargetG >= 0 &&
    typeof item.proteinTargetG === 'number' &&
    Number.isFinite(item.proteinTargetG) &&
    item.proteinTargetG >= 0 &&
    isOptionalExtraFields(item.extraFields)
  );
}

function isValidMealTemplate(item: unknown): item is MealTemplate {
  if (!isRecord(item)) return false;
  return (
    typeof item.name === 'string' &&
    item.name.trim().length > 0 &&
    typeof item.kcal === 'number' &&
    Number.isFinite(item.kcal) &&
    item.kcal >= 0 &&
    typeof item.carbsG === 'number' &&
    Number.isFinite(item.carbsG) &&
    item.carbsG >= 0 &&
    typeof item.fatG === 'number' &&
    Number.isFinite(item.fatG) &&
    item.fatG >= 0 &&
    typeof item.proteinG === 'number' &&
    Number.isFinite(item.proteinG) &&
    item.proteinG >= 0 &&
    typeof item.order === 'number' &&
    typeof item.archived === 'boolean' &&
    isOptionalExtraFields(item.extraFields)
  );
}

function isValidMealLog(item: unknown): item is MealLog {
  if (!isRecord(item)) return false;
  return (
    typeof item.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
    typeof item.name === 'string' &&
    item.name.trim().length > 0 &&
    typeof item.kcal === 'number' &&
    Number.isFinite(item.kcal) &&
    item.kcal >= 0 &&
    typeof item.carbsG === 'number' &&
    Number.isFinite(item.carbsG) &&
    item.carbsG >= 0 &&
    typeof item.fatG === 'number' &&
    Number.isFinite(item.fatG) &&
    item.fatG >= 0 &&
    typeof item.proteinG === 'number' &&
    Number.isFinite(item.proteinG) &&
    item.proteinG >= 0 &&
    typeof item.consumedAt === 'string'
  );
}

function isValidWaterLog(item: unknown): item is WaterLog {
  if (!isRecord(item)) return false;
  return (
    typeof item.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
    typeof item.amountMl === 'number' &&
    Number.isFinite(item.amountMl) &&
    item.amountMl >= 0 &&
    typeof item.updatedAt === 'string'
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

  if (parsed.schemaVersion !== 1 && parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) {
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

  const rawDietGoals = parsed.data.dietGoals;
  const rawMealTemplates = parsed.data.mealTemplates;
  const rawMealLogs = parsed.data.mealLogs;
  const rawWaterLogs = parsed.data.waterLogs;

  if (
    rawDietGoals !== undefined &&
    rawDietGoals !== null &&
    !isValidDietGoals(rawDietGoals)
  ) {
    return { ok: false, error: 'Metas de dieta inválidas no backup.' };
  }
  if (
    rawMealTemplates !== undefined &&
    (!Array.isArray(rawMealTemplates) ||
      !rawMealTemplates.every(isValidMealTemplate))
  ) {
    return { ok: false, error: 'Lista de refeições do plano inválida no backup.' };
  }
  if (
    rawMealLogs !== undefined &&
    (!Array.isArray(rawMealLogs) || !rawMealLogs.every(isValidMealLog))
  ) {
    return { ok: false, error: 'Histórico de refeições inválido no backup.' };
  }
  if (
    rawWaterLogs !== undefined &&
    (!Array.isArray(rawWaterLogs) || !rawWaterLogs.every(isValidWaterLog))
  ) {
    return { ok: false, error: 'Histórico de água inválido no backup.' };
  }

  return {
    ok: true,
    backup: {
      app: 'forge',
      schemaVersion: parsed.schemaVersion,
      exportedAt: parsed.exportedAt,
      data: {
        exercises,
        workoutTemplates,
        sessions,
        setLogs,
        dietGoals: rawDietGoals ?? null,
        mealTemplates: rawMealTemplates ?? [],
        mealLogs: rawMealLogs ?? [],
        waterLogs: rawWaterLogs ?? [],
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
