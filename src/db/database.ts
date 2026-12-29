import Dexie, { type Table } from 'dexie';
import type { ForgeBackupData } from '../domain/backup';
import type {
  AppMeta,
  Exercise,
  Session,
  SetLog,
  WorkoutItem,
  WorkoutTemplate,
} from '../domain/types';
import { applyTheme, getInitialThemeMode, type ThemeMode } from '../theme';

export class ForgeAppDB extends Dexie {
  exercises!: Table<Exercise, number>;
  workoutTemplates!: Table<WorkoutTemplate, number>;
  sessions!: Table<Session, number>;
  setLogs!: Table<SetLog, number>;
  appMeta!: Table<AppMeta, 'default'>;

  constructor() {
    super('forge_app_db');
    this.version(1).stores({
      exercises: '++id, modality, archived, updatedAt',
      workoutTemplates: '++id, modality, updatedAt',
      sessions: '++id, templateId, modality, status, startedAt',
      setLogs: '++id, sessionId, exerciseId, completedAt',
      appMeta: 'id',
    });
  }
}

export const db = new ForgeAppDB();

export async function getOrCreateAppMeta(): Promise<AppMeta> {
  const existing = await db.appMeta.get('default');
  if (existing) return existing;

  const initial: AppMeta = {
    id: 'default',
    theme: getInitialThemeMode(),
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

export async function saveThemePreference(mode: ThemeMode): Promise<void> {
  applyTheme(mode);
  const meta = await getOrCreateAppMeta();
  await db.appMeta.put({ ...meta, theme: mode });
}

export async function createExercise(input: {
  name: string;
  defaultLoadStepKg: number;
  defaultRestSec: number;
}): Promise<number> {
  const now = new Date().toISOString();
  const id = await db.exercises.add({
    name: input.name.trim(),
    modality: 'strength',
    defaultLoadStepKg: input.defaultLoadStepKg,
    defaultRestSec: input.defaultRestSec,
    archived: false,
    createdAt: now,
    updatedAt: now,
  });
  void requestPersistentStorage();
  return id;
}

export async function updateExercise(
  id: number,
  input: {
    name: string;
    defaultLoadStepKg: number;
    defaultRestSec: number;
  }
): Promise<void> {
  await db.exercises.update(id, {
    name: input.name.trim(),
    defaultLoadStepKg: input.defaultLoadStepKg,
    defaultRestSec: input.defaultRestSec,
    updatedAt: new Date().toISOString(),
  });
  void requestPersistentStorage();
}

export async function archiveExercise(id: number): Promise<void> {
  await db.exercises.update(id, {
    archived: true,
    updatedAt: new Date().toISOString(),
  });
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
}

export async function deleteWorkoutTemplate(id: number): Promise<void> {
  await db.workoutTemplates.delete(id);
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

  return db.transaction('rw', db.setLogs, db.sessions, async () => {
    const id = await db.setLogs.add({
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

    return id;
  });
}

export async function undoLastSetLog(
  sessionId: number,
  exerciseId: number
): Promise<SetLog | null> {
  return db.transaction('rw', db.setLogs, db.sessions, async () => {
    const logs = await db.setLogs
      .where('sessionId')
      .equals(sessionId)
      .toArray();
    const activeForExercise = logs
      .filter((log) => log.exerciseId === exerciseId && !log.undoneAt)
      .sort((a, b) => b.setIndex - a.setIndex);

    const last = activeForExercise[0];
    if (!last?.id) return null;

    await db.setLogs.update(last.id, {
      undoneAt: new Date().toISOString(),
    });

    await db.sessions.update(sessionId, {
      draftLoadKg: last.loadKg ?? 0,
      draftReps: last.reps ?? 8,
      restEndsAt: undefined,
      restDurationSec: undefined,
    });

    return last;
  });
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
    });
  });
}

export async function abandonSession(sessionId: number): Promise<void> {
  await db.transaction('rw', db.setLogs, db.sessions, async () => {
    await db.setLogs.where('sessionId').equals(sessionId).delete();
    await db.sessions.delete(sessionId);
  });
}

export async function exportAllBackupData(): Promise<ForgeBackupData> {
  return db.transaction(
    'r',
    db.exercises,
    db.workoutTemplates,
    db.sessions,
    db.setLogs,
    async () => {
      const [exercises, workoutTemplates, sessions, setLogs] = await Promise.all([
        db.exercises.toArray(),
        db.workoutTemplates.toArray(),
        db.sessions.toArray(),
        db.setLogs.toArray(),
      ]);
      return { exercises, workoutTemplates, sessions, setLogs };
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
    [db.exercises, db.workoutTemplates, db.sessions, db.setLogs, db.appMeta],
    async () => {
      await Promise.all([
        db.exercises.clear(),
        db.workoutTemplates.clear(),
        db.sessions.clear(),
        db.setLogs.clear(),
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

      const meta = await getOrCreateAppMeta();
      await db.appMeta.put({
        ...meta,
        sessionsSinceLastBackup: 0,
      });
    },
  );
}
