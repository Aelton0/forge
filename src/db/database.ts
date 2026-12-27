import Dexie, { type Table } from 'dexie';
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
