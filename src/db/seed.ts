import { DEFAULT_SETTINGS } from '../domain/program';
import { db } from './database';

let initPromise: Promise<void> | null = null;

export async function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const existing = await db.settings.get('default');
      if (!existing) {
        await db.settings.put(DEFAULT_SETTINGS);
      }
    })();
  }
  return initPromise;
}
