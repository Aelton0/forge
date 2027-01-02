import {
  applyPulledPlanToDb,
  exportAllBackupData,
  getOrCreateAppMeta,
  saveSheetsSyncConfig,
} from '../db/database';
import {
  buildSheetsPushPayload,
  validateSheetsPlanPayload,
} from '../domain/sheetsSyncLogic';

export type SheetsPushOutcome =
  | { ok: true; pushedAt: string }
  | { ok: false; error: string; skipped?: boolean };

export type SheetsPullOutcome =
  | {
      ok: true;
      pulledAt: string;
      summaryText: string;
      extraFieldKeys: string[];
      hasControlPanel: boolean;
      warnings?: string[];
    }
  | { ok: false; error: string };

let pushInFlight: Promise<SheetsPushOutcome> | null = null;
let autoPushTimer: number | null = null;

export function isValidSheetsWebAppUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function readCredentials(): Promise<
  { ok: true; url: string; token: string } | { ok: false; error: string }
> {
  const meta = await getOrCreateAppMeta();
  const url = meta.sheetsWebAppUrl?.trim() ?? '';
  const token = meta.sheetsSyncToken?.trim() ?? '';

  if (!isValidSheetsWebAppUrl(url)) {
    return {
      ok: false,
      error: 'Configure uma URL HTTPS válida do Web App do Google Apps Script.',
    };
  }
  if (!token) {
    return {
      ok: false,
      error: 'Informe o token secreto de sincronização.',
    };
  }
  return { ok: true, url, token };
}

export async function pushToGoogleSheets(): Promise<SheetsPushOutcome> {
  if (pushInFlight) {
    return pushInFlight;
  }

  pushInFlight = (async (): Promise<SheetsPushOutcome> => {
    const creds = await readCredentials();
    if (!creds.ok) {
      return { ok: false, error: creds.error };
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        ok: false,
        error: 'Sem conexão com a internet. Os dados ficam salvos para envio automático.',
        skipped: true,
      };
    }

    try {
      const data = await exportAllBackupData();
      const pushedAt = new Date().toISOString();
      const payload = buildSheetsPushPayload(data, creds.token, pushedAt);

      // text/plain avoids CORS preflight on Google Apps Script Web Apps
      const response = await fetch(creds.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify(payload),
        redirect: 'follow',
      });

      if (!response.ok) {
        throw new Error(`Erro HTTP ${response.status} ao enviar para a planilha.`);
      }

      const rawText = await response.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new Error('Resposta inválida do Apps Script ao enviar dados.');
      }

      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        (parsed as { ok?: unknown }).ok !== true
      ) {
        const msg =
          typeof (parsed as { error?: unknown })?.error === 'string'
            ? (parsed as { error: string }).error
            : 'A planilha recusou os dados enviados.';
        throw new Error(msg);
      }

      await saveSheetsSyncConfig({
        sheetsLastPushAt: pushedAt,
        sheetsSyncDirty: false,
        sheetsLastError: undefined,
      });

      return { ok: true, pushedAt };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Falha ao sincronizar com o Google Sheets.';
      await saveSheetsSyncConfig({
        sheetsSyncDirty: true,
        sheetsLastError: message,
      });
      return { ok: false, error: message };
    } finally {
      pushInFlight = null;
    }
  })();

  return pushInFlight;
}

export async function pullFromGoogleSheets(): Promise<SheetsPullOutcome> {
  const creds = await readCredentials();
  if (!creds.ok) {
    return { ok: false, error: creds.error };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'Sem conexão com a internet para buscar o plano da planilha.',
    };
  }

  try {
    const requestUrl = new URL(creds.url);
    requestUrl.searchParams.set('action', 'pull');
    requestUrl.searchParams.set('token', creds.token);

    const response = await fetch(requestUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
    });

    if (!response.ok) {
      throw new Error(`Erro HTTP ${response.status} ao ler a planilha.`);
    }

    const rawText = await response.text();
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      throw new Error('A planilha não retornou um JSON válido.');
    }

    const validated = validateSheetsPlanPayload(parsedJson);
    if (!validated.ok) {
      throw new Error(validated.error);
    }

    const applied = await applyPulledPlanToDb(validated.plan);
    const pulledAt = new Date().toISOString();

    return {
      ok: true,
      pulledAt,
      summaryText: applied.summaryText,
      extraFieldKeys: applied.extraFieldKeys,
      hasControlPanel: Boolean(validated.plan.controlPanel),
      warnings: validated.plan.warnings,
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Falha ao puxar o plano da planilha.';
    await saveSheetsSyncConfig({
      sheetsLastError: message,
    });
    return { ok: false, error: message };
  }
}

export function cancelScheduledAutoPush(): void {
  if (autoPushTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(autoPushTimer);
    autoPushTimer = null;
  }
}

export function scheduleAutoPush(debounceMs = 4000): void {
  if (typeof window === 'undefined') return;
  cancelScheduledAutoPush();
  autoPushTimer = window.setTimeout(() => {
    autoPushTimer = null;
    void pushToGoogleSheets();
  }, debounceMs);
}
