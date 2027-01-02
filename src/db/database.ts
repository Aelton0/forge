import Dexie, { type Table } from 'dexie';
import type { ForgeBackupData } from '../domain/backup';
import { parseInitialRepsFromRange } from '../domain/exerciseMeta';
import {
  normalizeExactKey,
  reconcilePlanWithLocalData,
  type SheetsPlanPayload,
} from '../domain/sheetsSyncLogic';
import type {
  AppMeta,
  DietGoals,
  EquipmentType,
  Exercise,
  MealLog,
  MealTemplate,
  MuscleGroup,
  Session,
  SetLog,
  TrainingTechnique,
  WaterLog,
  WorkoutItem,
  WorkoutTemplate,
} from '../domain/types';

export class ForgeAppDB extends Dexie {
  exercises!: Table<Exercise, number>;
  workoutTemplates!: Table<WorkoutTemplate, number>;
  sessions!: Table<Session, number>;
  setLogs!: Table<SetLog, number>;
  appMeta!: Table<AppMeta, 'default'>;
  dietGoals!: Table<DietGoals, 'default'>;
  mealTemplates!: Table<MealTemplate, number>;
  mealLogs!: Table<MealLog, number>;
  waterLogs!: Table<WaterLog, string>;

  constructor() {
    super('forge_app_db');
    this.version(1).stores({
      exercises: '++id, modality, archived, updatedAt',
      workoutTemplates: '++id, modality, updatedAt',
      sessions: '++id, templateId, modality, status, startedAt',
      setLogs: '++id, sessionId, exerciseId, completedAt',
      appMeta: 'id',
    });
    this.version(2).stores({
      exercises: '++id, modality, archived, updatedAt',
      workoutTemplates: '++id, modality, updatedAt',
      sessions: '++id, templateId, modality, status, startedAt',
      setLogs: '++id, sessionId, exerciseId, completedAt',
      appMeta: 'id',
      dietGoals: 'id',
      mealTemplates: '++id, archived, order, updatedAt',
      mealLogs: '++id, date, templateId, consumedAt',
      waterLogs: 'date',
    });
  }
}

export const db = new ForgeAppDB();

export async function getOrCreateAppMeta(): Promise<AppMeta> {
  const existing = await db.appMeta.get('default');
  if (existing) return existing;

  const initial: AppMeta = {
    id: 'default',
    theme: 'dark',
    wakeLockEnabled: false,
    sessionsSinceLastBackup: 0,
  };
  await db.appMeta.put(initial);
  return initial;
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage) return false;
  try {
    let persisted = await navigator.storage.persisted();
    if (!persisted && typeof navigator.storage.persist === 'function') {
      persisted = await navigator.storage.persist();
    }
    const meta = await getOrCreateAppMeta();
    await db.appMeta.put({ ...meta, storagePersisted: persisted });
    return persisted;
  } catch {
    return false;
  }
}

export interface ExerciseWriteInput {
  name: string;
  defaultLoadStepKg: number;
  defaultRestSec: number;
  muscleGroup?: MuscleGroup;
  secondaryMuscles?: MuscleGroup[];
  equipment?: EquipmentType;
  defaultTechnique?: TrainingTechnique;
  defaultRepRange?: string;
  defaultRir?: string;
  tempo?: string;
  executionNotes?: string;
}

function cleanOptionalText(value?: string): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeSecondaryMuscles(
  primary?: MuscleGroup,
  secondary?: MuscleGroup[],
): MuscleGroup[] | undefined {
  if (!secondary || secondary.length === 0) return undefined;
  const filtered = secondary.filter(
    (m, idx, arr) => m !== primary && arr.indexOf(m) === idx,
  );
  return filtered.length > 0 ? filtered : undefined;
}

export async function createExercise(input: ExerciseWriteInput): Promise<number> {
  const now = new Date().toISOString();
  const id = await db.exercises.add({
    name: input.name.trim(),
    modality: 'strength',
    defaultLoadStepKg: input.defaultLoadStepKg,
    defaultRestSec: input.defaultRestSec,
    muscleGroup: input.muscleGroup,
    secondaryMuscles: normalizeSecondaryMuscles(
      input.muscleGroup,
      input.secondaryMuscles,
    ),
    equipment: input.equipment,
    defaultTechnique: input.defaultTechnique ?? 'normal',
    defaultRepRange: cleanOptionalText(input.defaultRepRange),
    defaultRir: cleanOptionalText(input.defaultRir),
    tempo: cleanOptionalText(input.tempo),
    executionNotes: cleanOptionalText(input.executionNotes),
    archived: false,
    createdAt: now,
    updatedAt: now,
  });
  void requestPersistentStorage();
  void markSheetsSyncDirty();
  return id;
}

export async function updateExercise(
  id: number,
  input: ExerciseWriteInput,
): Promise<void> {
  await db.exercises.update(id, {
    name: input.name.trim(),
    defaultLoadStepKg: input.defaultLoadStepKg,
    defaultRestSec: input.defaultRestSec,
    muscleGroup: input.muscleGroup,
    secondaryMuscles: normalizeSecondaryMuscles(
      input.muscleGroup,
      input.secondaryMuscles,
    ),
    equipment: input.equipment,
    defaultTechnique: input.defaultTechnique ?? 'normal',
    defaultRepRange: cleanOptionalText(input.defaultRepRange),
    defaultRir: cleanOptionalText(input.defaultRir),
    tempo: cleanOptionalText(input.tempo),
    executionNotes: cleanOptionalText(input.executionNotes),
    updatedAt: new Date().toISOString(),
  });
  void requestPersistentStorage();
  void markSheetsSyncDirty();
}

export async function archiveExercise(id: number): Promise<void> {
  await db.exercises.update(id, {
    archived: true,
    updatedAt: new Date().toISOString(),
  });
  void markSheetsSyncDirty();
}

export async function createWorkoutTemplate(input: {
  name: string;
  items: WorkoutItem[];
}): Promise<number> {
  const now = new Date().toISOString();
  const id = await db.workoutTemplates.add({
    name: input.name.trim(),
    modality: 'strength',
    items: input.items,
    createdAt: now,
    updatedAt: now,
  });
  void requestPersistentStorage();
  void markSheetsSyncDirty();
  return id;
}

export async function updateWorkoutTemplate(
  id: number,
  input: {
    name: string;
    items: WorkoutItem[];
  }
): Promise<void> {
  await db.workoutTemplates.update(id, {
    name: input.name.trim(),
    items: input.items,
    updatedAt: new Date().toISOString(),
  });
  void requestPersistentStorage();
  void markSheetsSyncDirty();
}

export async function deleteWorkoutTemplate(id: number): Promise<void> {
  await db.workoutTemplates.delete(id);
  void markSheetsSyncDirty();
}

export async function saveWakeLockPreference(enabled: boolean): Promise<void> {
  await getOrCreateAppMeta();
  await db.appMeta.update('default', { wakeLockEnabled: enabled });
}

export async function getPreviousExerciseSet(
  exerciseId: number,
  currentSessionId: number,
  setIndex: number
): Promise<SetLog | null> {
  const logs = await db.setLogs.where('exerciseId').equals(exerciseId).toArray();
  const validLogs = logs
    .filter((log) => log.sessionId !== currentSessionId && !log.undoneAt)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));

  if (validLogs.length === 0) return null;

  const latestSessionId = validLogs[0].sessionId;
  const latestSessionLogs = validLogs.filter(
    (log) => log.sessionId === latestSessionId
  );
  const exactSet = latestSessionLogs.find((log) => log.setIndex === setIndex);
  return exactSet ?? latestSessionLogs[0];
}

export async function startSessionFromTemplate(
  template: WorkoutTemplate
): Promise<number> {
  const existing = await db.sessions
    .where('status')
    .equals('in_progress')
    .first();
  if (existing?.id) {
    return existing.id;
  }

  const firstItem = template.items[0];
  let draftLoadKg = 0;
  let draftReps = firstItem?.targetReps ?? 8;

  if (firstItem) {
    const firstExercise = await db.exercises.get(firstItem.exerciseId);
    draftReps = parseInitialRepsFromRange(
      firstItem.targetRepRange ?? firstExercise?.defaultRepRange,
      firstItem.targetReps,
    );
    const prev = await getPreviousExerciseSet(firstItem.exerciseId, -1, 1);
    if (prev) {
      draftLoadKg = prev.loadKg ?? 0;
      draftReps = prev.reps ?? draftReps;
    }
  }

  const id = await db.sessions.add({
    templateId: template.id,
    name: template.name,
    modality: template.modality,
    status: 'in_progress',
    startedAt: new Date().toISOString(),
    activeExerciseIndex: 0,
    draftLoadKg,
    draftReps,
  });

  void requestPersistentStorage();
  return id;
}

export async function updateSessionDraft(
  sessionId: number,
  patch: Partial<
    Pick<
      Session,
      | 'activeExerciseIndex'
      | 'draftLoadKg'
      | 'draftReps'
      | 'restEndsAt'
      | 'restDurationSec'
    >
  >
): Promise<void> {
  await db.sessions.update(sessionId, patch);
}

export async function confirmSetLog(input: {
  sessionId: number;
  exerciseId: number;
  setIndex: number;
  loadKg: number;
  reps: number;
  restSec: number;
}): Promise<number> {
  const nowMs = Date.now();
  const restEndsAt =
    input.restSec > 0 ? nowMs + input.restSec * 1000 : undefined;

  const id = await db.transaction('rw', db.setLogs, db.sessions, async () => {
    const insertedId = await db.setLogs.add({
      sessionId: input.sessionId,
      exerciseId: input.exerciseId,
      setIndex: input.setIndex,
      modality: 'strength',
      loadKg: input.loadKg,
      reps: input.reps,
      completedAt: new Date(nowMs).toISOString(),
    });

    await db.sessions.update(input.sessionId, {
      draftLoadKg: input.loadKg,
      draftReps: input.reps,
      restEndsAt,
      restDurationSec: input.restSec > 0 ? input.restSec : undefined,
    });

    return insertedId;
  });
  void markSheetsSyncDirty();
  return id;
}

export async function undoLastSetLog(
  sessionId: number,
  exerciseId: number
): Promise<SetLog | null> {
  const last = await db.transaction('rw', db.setLogs, db.sessions, async () => {
    const logs = await db.setLogs
      .where('sessionId')
      .equals(sessionId)
      .toArray();
    const activeForExercise = logs
      .filter((log) => log.exerciseId === exerciseId && !log.undoneAt)
      .sort((a, b) => b.setIndex - a.setIndex);

    const candidate = activeForExercise[0];
    if (!candidate?.id) return null;

    await db.setLogs.update(candidate.id, {
      undoneAt: new Date().toISOString(),
    });

    await db.sessions.update(sessionId, {
      draftLoadKg: candidate.loadKg ?? 0,
      draftReps: candidate.reps ?? 8,
      restEndsAt: undefined,
      restDurationSec: undefined,
    });

    return candidate;
  });
  if (last) {
    void markSheetsSyncDirty();
  }
  return last;
}

export async function finishSession(sessionId: number): Promise<void> {
  await db.transaction('rw', db.sessions, db.appMeta, async () => {
    await db.sessions.update(sessionId, {
      status: 'completed',
      finishedAt: new Date().toISOString(),
      restEndsAt: undefined,
      restDurationSec: undefined,
    });
    const meta = await getOrCreateAppMeta();
    await db.appMeta.update('default', {
      sessionsSinceLastBackup: (meta.sessionsSinceLastBackup ?? 0) + 1,
      sheetsSyncDirty: true,
    });
  });
}

export async function abandonSession(sessionId: number): Promise<void> {
  await db.transaction('rw', db.setLogs, db.sessions, async () => {
    await db.setLogs.where('sessionId').equals(sessionId).delete();
    await db.sessions.delete(sessionId);
  });
}

export const DEFAULT_DIET_GOALS: Omit<DietGoals, 'updatedAt'> = {
  id: 'default',
  kcalTarget: 2450,
  carbsTargetG: 200,
  fatTargetG: 80,
  proteinTargetG: 120,
  waterTargetMl: 2500,
};

export async function getOrCreateDietGoals(): Promise<DietGoals> {
  const existing = await db.dietGoals.get('default');
  if (existing) return existing;

  const initial: DietGoals = {
    ...DEFAULT_DIET_GOALS,
    updatedAt: new Date().toISOString(),
  };
  await db.dietGoals.put(initial);
  return initial;
}

export async function saveDietGoals(input: {
  kcalTarget: number;
  carbsTargetG: number;
  fatTargetG: number;
  proteinTargetG: number;
  waterTargetMl?: number;
}): Promise<void> {
  await db.dietGoals.put({
    id: 'default',
    kcalTarget: Math.max(1, Math.round(input.kcalTarget)),
    carbsTargetG: Math.max(0, Math.round(input.carbsTargetG)),
    fatTargetG: Math.max(0, Math.round(input.fatTargetG)),
    proteinTargetG: Math.max(0, Math.round(input.proteinTargetG)),
    waterTargetMl: Math.max(
      250,
      Math.round(input.waterTargetMl ?? DEFAULT_DIET_GOALS.waterTargetMl ?? 2500)
    ),
    updatedAt: new Date().toISOString(),
  });
  void markSheetsSyncDirty();
}

export async function adjustWaterForDate(
  dateKey: string,
  deltaMl: number
): Promise<number> {
  const nextMl = await db.transaction('rw', db.waterLogs, async () => {
    const existing = await db.waterLogs.get(dateKey);
    const updatedMl = Math.max(0, Math.round((existing?.amountMl ?? 0) + deltaMl));
    await db.waterLogs.put({
      date: dateKey,
      amountMl: updatedMl,
      updatedAt: new Date().toISOString(),
    });
    return updatedMl;
  });
  void markSheetsSyncDirty();
  return nextMl;
}

export async function createMealTemplate(input: {
  name: string;
  scheduledTime?: string;
  kcal: number;
  carbsG: number;
  fatG: number;
  proteinG: number;
}): Promise<number> {
  const now = new Date().toISOString();
  const count = await db.mealTemplates.count();
  const time = input.scheduledTime?.trim() || undefined;
  const id = await db.mealTemplates.add({
    name: input.name.trim(),
    scheduledTime: time,
    kcal: Math.max(0, Math.round(input.kcal)),
    carbsG: Math.max(0, Math.round(input.carbsG)),
    fatG: Math.max(0, Math.round(input.fatG)),
    proteinG: Math.max(0, Math.round(input.proteinG)),
    order: count + 1,
    archived: false,
    createdAt: now,
    updatedAt: now,
  });
  void markSheetsSyncDirty();
  return id;
}

export async function updateMealTemplate(
  id: number,
  input: {
    name: string;
    scheduledTime?: string;
    kcal: number;
    carbsG: number;
    fatG: number;
    proteinG: number;
  }
): Promise<void> {
  const time = input.scheduledTime?.trim() || undefined;
  await db.mealTemplates.update(id, {
    name: input.name.trim(),
    scheduledTime: time,
    kcal: Math.max(0, Math.round(input.kcal)),
    carbsG: Math.max(0, Math.round(input.carbsG)),
    fatG: Math.max(0, Math.round(input.fatG)),
    proteinG: Math.max(0, Math.round(input.proteinG)),
    updatedAt: new Date().toISOString(),
  });
  void markSheetsSyncDirty();
}

export async function archiveMealTemplate(id: number): Promise<void> {
  await db.mealTemplates.update(id, {
    archived: true,
    updatedAt: new Date().toISOString(),
  });
  void markSheetsSyncDirty();
}

export async function togglePlannedMealForDate(
  template: MealTemplate,
  dateKey: string
): Promise<'logged' | 'unlogged'> {
  if (template.id === undefined) return 'unlogged';
  const templateId = template.id;

  const outcome = await db.transaction('rw', db.mealLogs, async () => {
    const existing = await db.mealLogs
      .where('date')
      .equals(dateKey)
      .filter((log) => log.templateId === templateId)
      .first();

    if (existing?.id !== undefined) {
      await db.mealLogs.delete(existing.id);
      return 'unlogged' as const;
    }

    await db.mealLogs.add({
      date: dateKey,
      templateId,
      name: template.name,
      scheduledTime: template.scheduledTime,
      kcal: template.kcal,
      carbsG: template.carbsG,
      fatG: template.fatG,
      proteinG: template.proteinG,
      consumedAt: new Date().toISOString(),
    });
    return 'logged' as const;
  });
  void markSheetsSyncDirty();
  return outcome;
}

export async function logQuickMeal(input: {
  date: string;
  name: string;
  kcal: number;
  carbsG: number;
  fatG: number;
  proteinG: number;
}): Promise<number> {
  const id = await db.mealLogs.add({
    date: input.date,
    name: input.name.trim(),
    kcal: Math.max(0, Math.round(input.kcal)),
    carbsG: Math.max(0, Math.round(input.carbsG)),
    fatG: Math.max(0, Math.round(input.fatG)),
    proteinG: Math.max(0, Math.round(input.proteinG)),
    consumedAt: new Date().toISOString(),
  });
  void markSheetsSyncDirty();
  return id;
}

export async function deleteMealLog(id: number): Promise<void> {
  await db.mealLogs.delete(id);
  void markSheetsSyncDirty();
}

export async function exportAllBackupData(): Promise<ForgeBackupData> {
  return db.transaction(
    'r',
    [
      db.exercises,
      db.workoutTemplates,
      db.sessions,
      db.setLogs,
      db.dietGoals,
      db.mealTemplates,
      db.mealLogs,
      db.waterLogs,
    ],
    async () => {
      const [
        exercises,
        workoutTemplates,
        sessions,
        setLogs,
        dietGoals,
        mealTemplates,
        mealLogs,
        waterLogs,
      ] = await Promise.all([
        db.exercises.toArray(),
        db.workoutTemplates.toArray(),
        db.sessions.toArray(),
        db.setLogs.toArray(),
        db.dietGoals.get('default'),
        db.mealTemplates.toArray(),
        db.mealLogs.toArray(),
        db.waterLogs.toArray(),
      ]);
      return {
        exercises,
        workoutTemplates,
        sessions,
        setLogs,
        dietGoals: dietGoals ?? null,
        mealTemplates,
        mealLogs,
        waterLogs,
      };
    },
  );
}

export async function markBackupCompleted(
  atIso: string = new Date().toISOString(),
): Promise<void> {
  await getOrCreateAppMeta();
  await db.appMeta.update('default', {
    lastBackupAt: atIso,
    sessionsSinceLastBackup: 0,
  });
}

export async function replaceAllDataFromBackup(
  data: ForgeBackupData,
): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.exercises,
      db.workoutTemplates,
      db.sessions,
      db.setLogs,
      db.appMeta,
      db.dietGoals,
      db.mealTemplates,
      db.mealLogs,
      db.waterLogs,
    ],
    async () => {
      await Promise.all([
        db.exercises.clear(),
        db.workoutTemplates.clear(),
        db.sessions.clear(),
        db.setLogs.clear(),
        db.dietGoals.clear(),
        db.mealTemplates.clear(),
        db.mealLogs.clear(),
        db.waterLogs.clear(),
      ]);

      if (data.exercises.length > 0) {
        await db.exercises.bulkPut(data.exercises);
      }
      if (data.workoutTemplates.length > 0) {
        await db.workoutTemplates.bulkPut(data.workoutTemplates);
      }
      if (data.sessions.length > 0) {
        await db.sessions.bulkPut(data.sessions);
      }
      if (data.setLogs.length > 0) {
        await db.setLogs.bulkPut(data.setLogs);
      }
      if (data.dietGoals) {
        await db.dietGoals.put(data.dietGoals);
      }
      if (data.mealTemplates && data.mealTemplates.length > 0) {
        await db.mealTemplates.bulkPut(data.mealTemplates);
      }
      if (data.mealLogs && data.mealLogs.length > 0) {
        await db.mealLogs.bulkPut(data.mealLogs);
      }
      if (data.waterLogs && data.waterLogs.length > 0) {
        await db.waterLogs.bulkPut(data.waterLogs);
      }

      const meta = await getOrCreateAppMeta();
      await db.appMeta.put({
        ...meta,
        sessionsSinceLastBackup: 0,
      });
    },
  );
}

export async function saveSheetsSyncConfig(
  patch: Partial<
    Pick<
      AppMeta,
      | 'sheetsWebAppUrl'
      | 'sheetsSyncToken'
      | 'sheetsAutoSyncEnabled'
      | 'sheetsLastPushAt'
      | 'sheetsLastPullAt'
      | 'sheetsSyncDirty'
      | 'sheetsLastError'
      | 'sheetsLastPullSummary'
    >
  >,
): Promise<void> {
  await getOrCreateAppMeta();
  await db.appMeta.update('default', patch);
}

export async function markSheetsSyncDirty(): Promise<void> {
  await getOrCreateAppMeta();
  await db.appMeta.update('default', { sheetsSyncDirty: true });
}

export async function clearExecutionLogs(): Promise<void> {
  await db.transaction(
    'rw',
    [db.sessions, db.setLogs, db.mealLogs, db.waterLogs, db.appMeta],
    async () => {
      await Promise.all([
        db.sessions.clear(),
        db.setLogs.clear(),
        db.mealLogs.clear(),
        db.waterLogs.clear(),
      ]);
      await getOrCreateAppMeta();
      await db.appMeta.update('default', {
        sheetsSyncDirty: false,
        sessionsSinceLastBackup: 0,
      });
    },
  );
}

export interface PullApplyResult {
  summaryText: string;
  extraFieldKeys: string[];
}

export async function applyPulledPlanToDb(
  plan: SheetsPlanPayload,
): Promise<PullApplyResult> {
  const nowIso = new Date().toISOString();

  return db.transaction(
    'rw',
    [
      db.exercises,
      db.workoutTemplates,
      db.dietGoals,
      db.mealTemplates,
      db.appMeta,
    ],
    async () => {
      const [exercises, workoutTemplates, dietGoals, mealTemplates] =
        await Promise.all([
          db.exercises.toArray(),
          db.workoutTemplates.toArray(),
          db.dietGoals.get('default'),
          db.mealTemplates.toArray(),
        ]);

      const reconciled = reconcilePlanWithLocalData(
        plan,
        {
          exercises,
          workoutTemplates,
          sessions: [],
          setLogs: [],
          dietGoals: dietGoals ?? null,
          mealTemplates,
        },
        nowIso,
      );

      const idByMatchKey = new Map<string, number>();
      for (const ex of reconciled.exercises) {
        if (ex.id !== undefined) {
          await db.exercises.put(ex);
          idByMatchKey.set(`id:${ex.id}`, ex.id);
        } else {
          const newId = await db.exercises.add(ex);
          idByMatchKey.set(`exact:${normalizeExactKey(ex.name)}`, newId);
        }
      }

      for (const tpl of reconciled.workoutTemplates) {
        const resolvedItems: WorkoutItem[] = tpl.items.map((item) => {
          const resolvedId =
            item.exerciseId ?? idByMatchKey.get(item.exerciseMatchKey);
          if (resolvedId === undefined) {
            throw new Error(
              `Não foi possível resolver o exercício "${item.exerciseMatchKey}".`,
            );
          }
          return {
            exerciseId: resolvedId,
            targetSets: item.targetSets,
            restSec: item.restSec,
            technique: item.technique,
            targetRepRange: item.targetRepRange,
            targetRir: item.targetRir,
            notes: item.notes,
            extraFields: item.extraFields,
          };
        });

        const templateToSave: WorkoutTemplate = {
          id: tpl.id,
          name: tpl.name,
          modality: tpl.modality,
          items: resolvedItems,
          extraFields: tpl.extraFields,
          createdAt: tpl.createdAt,
          updatedAt: tpl.updatedAt,
        };

        if (templateToSave.id !== undefined) {
          await db.workoutTemplates.put(templateToSave);
        } else {
          await db.workoutTemplates.add(templateToSave);
        }
      }

      if (reconciled.removedWorkoutTemplateIds.length > 0) {
        await db.workoutTemplates.bulkDelete(
          reconciled.removedWorkoutTemplateIds,
        );
      }

      if (reconciled.dietGoals) {
        await db.dietGoals.put(reconciled.dietGoals);
      }

      for (const meal of reconciled.mealTemplates) {
        if (meal.id !== undefined) {
          await db.mealTemplates.put(meal);
        } else {
          await db.mealTemplates.add(meal);
        }
      }

      await getOrCreateAppMeta();
      await db.appMeta.update('default', {
        sheetsLastPullAt: nowIso,
        sheetsLastPullSummary: reconciled.summaryText,
        sheetsLastError: undefined,
        ...(reconciled.controlPanel
          ? { controlPanel: reconciled.controlPanel }
          : {}),
      });

      return {
        summaryText: reconciled.summaryText,
        extraFieldKeys: reconciled.extraFieldKeys,
      };
    },
  );
}
