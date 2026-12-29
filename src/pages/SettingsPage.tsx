import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db,
  exportAllBackupData,
  markBackupCompleted,
  replaceAllDataFromBackup,
  requestPersistentStorage,
  saveThemePreference,
  saveWakeLockPreference,
} from '../db/database';
import {
  buildBackupFile,
  evaluateBackupReminder,
  parseAndValidateBackup,
  type ForgeBackupFile,
} from '../domain/backup';
import { formatShortDatePtBr } from '../domain/historyLogic';
import {
  downloadBackupTxt,
  shareOrDownloadBackupTxt,
  type BackupShareOutcome,
} from '../services/backupIO';
import type { ThemeMode } from '../theme';

export type UpdateCheckResult = 'update_found' | 'up_to_date' | 'unavailable';

interface SettingsPageProps {
  onCheckForUpdate: () => Promise<UpdateCheckResult>;
  hasActiveSession: boolean;
}

export function SettingsPage({
  onCheckForUpdate,
  hasActiveSession,
}: SettingsPageProps) {
  const appMeta = useLiveQuery(() => db.appMeta.get('default'), [], undefined);
  const completedSessionsCount = useLiveQuery(
    () => db.sessions.where('status').equals('completed').count(),
    [],
    0,
  );
  const themeMode: ThemeMode = appMeta?.theme ?? 'system';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [shareOutcome, setShareOutcome] = useState<BackupShareOutcome | null>(null);
  const [exporting, setExporting] = useState(false);

  const [pendingBackup, setPendingBackup] = useState<ForgeBackupFile | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [safetyOutcome, setSafetyOutcome] = useState<BackupShareOutcome | null>(null);
  const [safetyConfirmed, setSafetyConfirmed] = useState(false);
  const [importing, setImporting] = useState(false);

  const [updateCheckStatus, setUpdateCheckStatus] = useState<
    UpdateCheckResult | 'checking' | null
  >(null);

  const reminder = evaluateBackupReminder(appMeta, completedSessionsCount);

  async function handleExportBackup() {
    if (exporting) return;
    setExporting(true);
    try {
      const data = await exportAllBackupData();
      const backupFile = buildBackupFile(data);
      const result = await shareOrDownloadBackupTxt(backupFile);
      setShareOutcome(result);
      if (result.status === 'shared' || result.status === 'downloaded_fallback') {
        await markBackupCompleted();
      }
    } finally {
      setExporting(false);
    }
  }

  function handleFallbackDownload() {
    void exportAllBackupData().then(async (data) => {
      const fileName = downloadBackupTxt(buildBackupFile(data));
      setShareOutcome({ status: 'downloaded_fallback', fileName });
      await markBackupCompleted();
    });
  }

  async function handleSelectImportFile(
    e: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    setImportSuccess(null);
    setSafetyOutcome(null);
    setSafetyConfirmed(false);

    if (hasActiveSession) {
      setImportError(
        'Conclua ou descarte o treino em andamento antes de importar um backup.',
      );
      return;
    }

    try {
      const rawText = await file.text();
      const parsed = parseAndValidateBackup(rawText);
      if (!parsed.ok) {
        setPendingBackup(null);
        setImportError(parsed.error);
        return;
      }
      setPendingBackup(parsed.backup);
    } catch {
      setPendingBackup(null);
      setImportError('Não foi possível ler o arquivo selecionado.');
    }
  }

  async function handleSafetyBackup() {
    setImportError(null);
    const data = await exportAllBackupData();
    const safetyFile = buildBackupFile(data);
    const result = await shareOrDownloadBackupTxt(
      safetyFile,
      'forge-backup-seguranca',
    );
    setSafetyOutcome(result);
    if (result.status === 'shared') {
      setSafetyConfirmed(true);
    } else {
      setSafetyConfirmed(false);
    }
  }

  function handleCancelImport() {
    setPendingBackup(null);
    setSafetyOutcome(null);
    setSafetyConfirmed(false);
    setImportError(null);
  }

  async function handleConfirmRestore() {
    if (!pendingBackup || !safetyConfirmed || importing || hasActiveSession) {
      return;
    }
    setImporting(true);
    setImportError(null);
    try {
      await replaceAllDataFromBackup(pendingBackup.data);
      setImportSuccess(
        `Dados restaurados (${pendingBackup.data.exercises.length} exercícios, ${pendingBackup.data.sessions.length} sessões).`,
      );
      setPendingBackup(null);
      setSafetyOutcome(null);
      setSafetyConfirmed(false);
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : 'Erro ao restaurar os dados no aparelho.',
      );
    } finally {
      setImporting(false);
    }
  }

  async function handleCheckUpdate() {
    setUpdateCheckStatus('checking');
    try {
      const status = await onCheckForUpdate();
      setUpdateCheckStatus(status);
    } catch {
      setUpdateCheckStatus('unavailable');
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section
        className="rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--outline-var)',
        }}
      >
        <h2 className="mb-3 text-base font-semibold">Tema do aparelho</h2>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['system', 'Sistema'],
              ['dark', 'Escuro'],
              ['light', 'Claro'],
            ] as const
          ).map(([mode, label]) => {
            const active = themeMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => void saveThemePreference(mode)}
                aria-pressed={active}
                className="min-h-[48px] rounded-xl border text-sm font-semibold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--primary-container)' : 'transparent',
                  color: active ? 'var(--on-primary-container)' : 'var(--on-surface)',
                  borderColor: active ? 'var(--primary)' : 'var(--outline)',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </section>

      <section
        className="rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--outline-var)',
        }}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Armazenamento local</h2>
          <span
            className="rounded-md px-2.5 py-1 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--surface-high)',
              color: appMeta?.storagePersisted ? 'var(--secondary)' : 'var(--tertiary)',
            }}
          >
            {appMeta?.storagePersisted ? 'Persistente' : 'Padrão'}
          </span>
        </div>
        <p className="mb-3 text-sm" style={{ color: 'var(--on-surface-var)' }}>
          Banco local <span className="num">forge_app_db</span> no aparelho.
        </p>
        <button
          type="button"
          onClick={() => void requestPersistentStorage()}
          className="min-h-[48px] w-full rounded-xl border px-4 text-sm font-semibold"
          style={{ borderColor: 'var(--outline)', color: 'var(--on-surface)' }}
        >
          Solicitar armazenamento persistente
        </button>
      </section>

      <section
        className="rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--outline-var)',
        }}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Tela ativa no treino</h2>
          <span
            className="rounded-md px-2.5 py-1 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--surface-high)',
              color: appMeta?.wakeLockEnabled ? 'var(--secondary)' : 'var(--on-surface-var)',
            }}
          >
            {appMeta?.wakeLockEnabled ? 'Ativo' : 'Desligado'}
          </span>
        </div>
        <p className="mb-3 text-sm" style={{ color: 'var(--on-surface-var)' }}>
          Mantém a tela acesa durante o treino (Wake Lock) e readquire ao voltar para o app.
        </p>
        <button
          type="button"
          aria-pressed={Boolean(appMeta?.wakeLockEnabled)}
          onClick={() => void saveWakeLockPreference(!appMeta?.wakeLockEnabled)}
          className="min-h-[48px] w-full rounded-xl border px-4 text-sm font-semibold"
          style={{
            backgroundColor: appMeta?.wakeLockEnabled
              ? 'var(--primary-container)'
              : 'transparent',
            borderColor: appMeta?.wakeLockEnabled ? 'var(--primary)' : 'var(--outline)',
            color: appMeta?.wakeLockEnabled
              ? 'var(--on-primary-container)'
              : 'var(--on-surface)',
          }}
        >
          {appMeta?.wakeLockEnabled ? 'Desativar tela ativa' : 'Manter tela acesa no treino'}
        </button>
      </section>

      <section
        className="rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: reminder.shouldWarn ? 'var(--tertiary)' : 'var(--outline-var)',
        }}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Backup e restauração</h2>
          <span
            className="rounded-md px-2.5 py-1 text-xs font-semibold"
            style={{
              backgroundColor: reminder.shouldWarn
                ? 'var(--tertiary-container)'
                : 'var(--surface-high)',
              color: reminder.shouldWarn
                ? 'var(--on-tertiary-container)'
                : 'var(--on-surface-var)',
            }}
          >
            {reminder.shouldWarn ? 'Backup recomendado' : 'Em dia'}
          </span>
        </div>

        <p className="mb-3 text-sm" style={{ color: 'var(--on-surface-var)' }}>
          {appMeta?.lastBackupAt ? (
            <>
              Último backup em{' '}
              <span className="num">{formatShortDatePtBr(appMeta.lastBackupAt)}</span> ·{' '}
            </>
          ) : (
            'Nenhum backup realizado ainda · '
          )}
          <span className="num">{appMeta?.sessionsSinceLastBackup ?? 0}</span>{' '}
          {(appMeta?.sessionsSinceLastBackup ?? 0) === 1
            ? 'treino desde o último'
            : 'treinos desde o último'}
          .
        </p>

        {reminder.shouldWarn && reminder.reason && (
          <p
            className="mb-3 rounded-xl border px-3 py-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--tertiary-container)',
              borderColor: 'var(--tertiary)',
              color: 'var(--on-tertiary-container)',
            }}
          >
            {reminder.reason} Exporte uma cópia para o Drive ou aparelho.
          </p>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportBackup()}
            className="min-h-[56px] w-full rounded-[14px] px-4 text-[15px] font-semibold disabled:opacity-60"
            style={{
              backgroundColor: 'var(--primary)',
              color: 'var(--on-primary)',
            }}
          >
            {exporting
              ? 'Gerando backup...'
              : 'Exportar / compartilhar backup (.txt)'}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.json,text/plain,application/json"
            onChange={(e) => void handleSelectImportFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[48px] w-full rounded-xl border px-4 text-sm font-semibold"
            style={{ borderColor: 'var(--outline)', color: 'var(--on-surface)' }}
          >
            Importar backup (.txt ou .json)
          </button>
        </div>

        {shareOutcome && (
          <div
            className="mt-3 rounded-xl border p-3 text-sm"
            style={{
              backgroundColor: 'var(--surface-low)',
              borderColor: 'var(--outline-var)',
            }}
          >
            {shareOutcome.status === 'shared' && (
              <p style={{ color: 'var(--secondary)' }}>
                Backup compartilhado: <span className="num">{shareOutcome.fileName}</span>.
              </p>
            )}
            {shareOutcome.status === 'cancelled' && (
              <p style={{ color: 'var(--tertiary)' }}>Compartilhamento cancelado.</p>
            )}
            {shareOutcome.status === 'downloaded_fallback' && (
              <p style={{ color: 'var(--on-surface)' }}>
                Backup salvo no aparelho como{' '}
                <span className="num">{shareOutcome.fileName}</span>.
              </p>
            )}
            {shareOutcome.status === 'error' && (
              <div className="flex flex-col gap-2">
                <p style={{ color: 'var(--error)' }}>
                  Falha ao compartilhar: {shareOutcome.message}
                </p>
                <button
                  type="button"
                  onClick={handleFallbackDownload}
                  className="min-h-[48px] rounded-xl border px-3 text-sm font-semibold"
                  style={{ borderColor: 'var(--outline)', color: 'var(--on-surface)' }}
                >
                  Baixar .txt no aparelho
                </button>
              </div>
            )}
          </div>
        )}

        {importError && (
          <div
            role="alert"
            className="mt-3 rounded-xl border p-3 text-sm font-medium"
            style={{
              backgroundColor: 'var(--surface-low)',
              borderColor: 'var(--error)',
              color: 'var(--error)',
            }}
          >
            {importError}
          </div>
        )}

        {importSuccess && (
          <div
            className="mt-3 rounded-xl border p-3 text-sm font-medium"
            style={{
              backgroundColor: 'var(--surface-low)',
              borderColor: 'var(--secondary)',
              color: 'var(--secondary)',
            }}
          >
            {importSuccess}
          </div>
        )}

        {pendingBackup && (
          <div
            className="mt-3 flex flex-col gap-3 rounded-xl border p-3.5"
            style={{
              backgroundColor: 'var(--surface-low)',
              borderColor: 'var(--outline)',
            }}
          >
            <div>
              <h3 className="text-sm font-semibold">Confirmar restauração</h3>
              <p className="mt-1 text-xs" style={{ color: 'var(--on-surface-var)' }}>
                Arquivo de{' '}
                <span className="num">
                  {formatShortDatePtBr(pendingBackup.exportedAt)}
                </span>
                :{' '}
                <span className="num">
                  {pendingBackup.data.exercises.length}
                </span>{' '}
                exercícios ·{' '}
                <span className="num">
                  {pendingBackup.data.workoutTemplates.length}
                </span>{' '}
                treinos ·{' '}
                <span className="num">{pendingBackup.data.sessions.length}</span>{' '}
                sessões ·{' '}
                <span className="num">{pendingBackup.data.setLogs.length}</span>{' '}
                séries.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleSafetyBackup()}
              className="min-h-[48px] w-full rounded-xl border px-3 text-sm font-semibold"
              style={{
                borderColor: 'var(--outline)',
                color: 'var(--on-surface)',
              }}
            >
              1. Salvar backup de segurança antes de substituir
            </button>

            {safetyOutcome?.status === 'cancelled' && (
              <p className="text-xs font-medium" style={{ color: 'var(--error)' }}>
                Backup de segurança cancelado. A substituição foi bloqueada para
                proteger seus dados.
              </p>
            )}

            {safetyOutcome?.status === 'error' && (
              <p className="text-xs font-medium" style={{ color: 'var(--error)' }}>
                Falha no backup de segurança ({safetyOutcome.message}). Nada foi
                substituído.
              </p>
            )}

            {safetyOutcome?.status === 'downloaded_fallback' && (
              <label
                className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-xs"
                style={{
                  borderColor: 'var(--outline-var)',
                  color: 'var(--on-surface)',
                }}
              >
                <input
                  type="checkbox"
                  checked={safetyConfirmed}
                  onChange={(e) => setSafetyConfirmed(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0"
                />
                <span>
                  Confirmo que o arquivo{' '}
                  <span className="num">{safetyOutcome.fileName}</span> foi salvo no
                  aparelho ou Drive.
                </span>
              </label>
            )}

            {safetyOutcome?.status === 'shared' && (
              <p className="text-xs font-medium" style={{ color: 'var(--secondary)' }}>
                Backup de segurança compartilhado ({' '}
                <span className="num">{safetyOutcome.fileName}</span>).
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleCancelImport}
                className="min-h-[48px] flex-1 rounded-xl border px-3 text-sm font-semibold"
                style={{
                  borderColor: 'var(--outline-var)',
                  color: 'var(--on-surface-var)',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!safetyConfirmed || importing}
                onClick={() => void handleConfirmRestore()}
                className="min-h-[48px] flex-1 rounded-xl border px-3 text-sm font-semibold disabled:opacity-40"
                style={{
                  borderColor: 'var(--error)',
                  color: 'var(--error)',
                }}
              >
                {importing ? 'Restaurando...' : '2. Substituir dados locais'}
              </button>
            </div>
          </div>
        )}
      </section>

      <section
        className="rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--outline-var)',
        }}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Versão do aplicativo</h2>
          <span
            className="num rounded-md px-2.5 py-1 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--surface-high)',
              color: 'var(--on-surface-var)',
            }}
          >
            Build {__APP_BUILD_ID__}
          </span>
        </div>
        <button
          type="button"
          disabled={updateCheckStatus === 'checking'}
          onClick={() => void handleCheckUpdate()}
          className="min-h-[48px] w-full rounded-xl border px-4 text-sm font-semibold disabled:opacity-60"
          style={{ borderColor: 'var(--outline)', color: 'var(--on-surface)' }}
        >
          {updateCheckStatus === 'checking'
            ? 'Verificando...'
            : 'Verificar atualização'}
        </button>
        {updateCheckStatus === 'update_found' && (
          <p className="mt-2 text-xs font-medium" style={{ color: 'var(--tertiary)' }}>
            Nova versão encontrada — toque em Atualizar no topo.
          </p>
        )}
        {updateCheckStatus === 'up_to_date' && (
          <p className="mt-2 text-xs font-medium" style={{ color: 'var(--secondary)' }}>
            Você já está na versão mais recente.
          </p>
        )}
        {updateCheckStatus === 'unavailable' && (
          <p className="mt-2 text-xs" style={{ color: 'var(--on-surface-var)' }}>
            Não foi possível verificar atualizações agora.
          </p>
        )}
      </section>
    </div>
  );
}
