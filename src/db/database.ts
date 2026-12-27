import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  WeeklyCheckIn,
  WorkoutSession,
} from '../domain/types';

export class ForgeDB extends Dexie {
  sessions!: Table<WorkoutSession, number>;
  checkIns!: Table<WeeklyCheckIn, number>;
  settings!: Table<AppSettings, 'default'>;

  constructor() {
    super('forge_db');
    this.version(1).stores({
      sessions: '++id, workoutId, weekNumber, finishedAt',
      checkIns: 'weekNumber, updatedAt',
      settings: 'id',
    });
  }
}

export const db = new ForgeDB();
