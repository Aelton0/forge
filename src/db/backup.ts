import { DEFAULT_SETTINGS } from '../domain/program';
import type {
  AppSettings,
  WeeklyCheckIn,
  WorkoutSession,
} from '../domain/types';
import { db } from './database';

export interface ForgeBackupV1 {
  app: 'forge';
  version: 1;
  exportedAt: string;
  settings: AppSettings;
  sessions: WorkoutSession[];
  checkIns: WeeklyCheckIn[];
}

export async function exportBackupData(): Promise<ForgeBackupV1> {
  const [settings, sessions, checkIns] = await Promise.all([
    db.settings.get('default'),
    db.sessions.toArray(),
    db.checkIns.toArray(),
  ]);

  return {
    app: 'forge',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: settings ?? DEFAULT_SETTINGS,
    sessions,
    checkIns,
  };
}

export async function downloadBackupJson(): Promise<void> {
  const data = await exportBackupData();
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0, 10);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `forge-backup-${dateStr}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export async function importBackupJson(rawText: string): Promise<{
  sessionsCount: number;
  checkInsCount: number;
}> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Arquivo JSON inválido.');
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed as ForgeBackupV1).app !== 'forge' ||
    (parsed as ForgeBackupV1).version !== 1 ||
    !Array.isArray((parsed as ForgeBackupV1).sessions) ||
    !Array.isArray((parsed as ForgeBackupV1).checkIns)
  ) {
    throw new Error('Formato de backup não reconhecido pelo Forge.');
  }

  const backup = parsed as ForgeBackupV1;

  await db.transaction(
    'rw',
    db.settings,
    db.sessions,
    db.checkIns,
    async () => {
      await db.sessions.clear();
      await db.checkIns.clear();
      await db.settings.put({
        ...DEFAULT_SETTINGS,
        ...(backup.settings ?? {}),
        id: 'default',
      });
      if (backup.sessions.length > 0) {
        await db.sessions.bulkPut(backup.sessions);
      }
      if (backup.checkIns.length > 0) {
        await db.checkIns.bulkPut(backup.checkIns);
      }
    }
  );

  return {
    sessionsCount: backup.sessions.length,
    checkInsCount: backup.checkIns.length,
  };
}
