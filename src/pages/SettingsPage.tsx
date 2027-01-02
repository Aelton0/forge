import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ForgeLogoMark } from '../components/ForgeIcons';
import {
  clearExecutionLogs,
  db,
  exportAllBackupData,
  markBackupCompleted,
  replaceAllDataFromBackup,
  requestPersistentStorage,
  saveSheetsSyncConfig,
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
import {
  isValidSheetsWebAppUrl,
  pullFromGoogleSheets,
  pushToGoogleSheets,
} from '../services/sheetsSync';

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
    0
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [shareOutcome, setShareOutcome] = useState<BackupShareOutcome | null>(
    null
  );
  const [exporting, setExporting] = useState(false);

  const [pendingBackup, setPendingBackup] = useState<ForgeBackupFile | null>(
    null
  );
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [safetyOutcome, setSafetyOutcome] =
    useState<BackupShareOutcome | null>(null);
  const [safetyConfirmed, setSafetyConfirmed] = useState(false);
  const [importing, setImporting] = useState(false);

  const [updateCheckStatus, setUpdateCheckStatus] = useState<
    UpdateCheckResult | 'checking' | null
  >(null);

  const [confirmClearLogs, setConfirmClearLogs] = useState(false);
  const [clearingLogs, setClearingLogs] = useState(false);
  const [clearLogsDone, setClearLogsDone] = useState(false);

  const [sheetsUrlInput, setSheetsUrlInput] = useState('');
  const [sheetsTokenInput, setSheetsTokenInput] = useState('');
  const [showSheetsToken, setShowSheetsToken] = useState(false);
  const [sheetsConfigDirty, setSheetsConfigDirty] = useState(false);
  const [sheetsFeedback, setSheetsFeedback] = useState<{
    kind: 'ok' | 'error';
    message: string;
  } | null>(null);
  const [pushingSheets, setPushingSheets] = useState(false);
  const [pullingSheets, setPullingSheets] = useState(false);

  const reminder = evaluateBackupReminder(appMeta, completedSessionsCount);
  const wakeLockOn = Boolean(appMeta?.wakeLockEnabled);
  const autoSyncOn = Boolean(appMeta?.sheetsAutoSyncEnabled);
  const hasValidSheetsConfig =
    isValidSheetsWebAppUrl(appMeta?.sheetsWebAppUrl) &&
    Boolean(appMeta?.sheetsSyncToken?.trim());
  const hasSyncedSheets = Boolean(
    appMeta?.sheetsLastPushAt || appMeta?.sheetsLastPullAt
  );

  const displayedSheetsUrl = sheetsConfigDirty
    ? sheetsUrlInput
    : (appMeta?.sheetsWebAppUrl ?? sheetsUrlInput);
  const displayedSheetsToken = sheetsConfigDirty
    ? sheetsTokenInput
    : (appMeta?.sheetsSyncToken ?? sheetsTokenInput);

  async function handleSaveSheetsConfig(e: React.FormEvent) {
    e.preventDefault();
    const url = displayedSheetsUrl.trim();
    const token = displayedSheetsToken.trim();
    if (url && !isValidSheetsWebAppUrl(url)) {
      setSheetsFeedback({
        kind: 'error',
        message: 'A URL do Web App deve começar com https://.',
      });
      return;
    }
    await saveSheetsSyncConfig({
      sheetsWebAppUrl: url || undefined,
      sheetsSyncToken: token || undefined,
      sheetsLastError: undefined,
    });
    setSheetsConfigDirty(false);
    setSheetsFeedback({
      kind: 'ok',
      message: 'Configuração do Google Sheets salva.',
    });
  }

  async function handleToggleAutoSync() {
    await saveSheetsSyncConfig({
      sheetsAutoSyncEnabled: !autoSyncOn,
    });
  }

  async function handlePushNow() {
    if (pushingSheets || pullingSheets) return;
    setPushingSheets(true);
    setSheetsFeedback(null);
    try {
      const outcome = await pushToGoogleSheets();
      if (outcome.ok) {
        setSheetsFeedback({
          kind: 'ok',
          message: 'Dados enviados para a planilha.',
        });
      } else {
        setSheetsFeedback({
          kind: 'error',
          message: outcome.error,
        });
      }
    } finally {
      setPushingSheets(false);
    }
  }

  async function handlePullNow() {
    if (pullingSheets || pushingSheets || hasActiveSession) return;
    setPullingSheets(true);
    setSheetsFeedback(null);
    try {
      const outcome = await pullFromGoogleSheets();
      if (outcome.ok) {
        const warnText =
          outcome.warnings && outcome.warnings.length > 0
            ? ` (${outcome.warnings[0]})`
            : '';
        setSheetsFeedback({
          kind: 'ok',
          message: `Plano atualizado: ${outcome.summaryText}${warnText}`,
        });
      } else {
        setSheetsFeedback({
          kind: 'error',
          message: outcome.error,
        });
      }
    } finally {
      setPullingSheets(false);
    }
  }

  async function handleExportBackup() {
    if (exporting) return;
    setExporting(true);
    try {
      const data = await exportAllBackupData();
      const backupFile = buildBackupFile(data);
      const result = await shareOrDownloadBackupTxt(backupFile);
      setShareOutcome(result);
      if (
        result.status === 'shared' ||
        result.status === 'downloaded_fallback'
      ) {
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
    e: React.ChangeEvent<HTMLInputElement>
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
        'Conclua ou descarte o treino em andamento antes de importar um backup.'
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
      'forge-backup-seguranca'
    );
    setSafetyOutcome(result);
    setSafetyConfirmed(result.status === 'shared');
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
      const mealsCount = pendingBackup.data.mealLogs?.length ?? 0;
      setImportSuccess(
        `Dados restaurados (${pendingBackup.data.exercises.length} exercícios, ${pendingBackup.data.sessions.length} sessões${mealsCount > 0 ? `, ${mealsCount} refeições` : ''}).`
      );
      setPendingBackup(null);
      setSafetyOutcome(null);
      setSafetyConfirmed(false);
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : 'Erro ao restaurar os dados no aparelho.'
      );
    } finally {
      setImporting(false);
    }
  }

  async function handleConfirmClearLogs() {
    if (clearingLogs || hasActiveSession) return;
    setClearingLogs(true);
    try {
      await clearExecutionLogs();
      setConfirmClearLogs(false);
      setClearLogsDone(true);
    } finally {
      setClearingLogs(false);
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
    <div className="flex flex-col gap-3">
      <h1 className="text-[19px] font-bold tracking-[-0.02em] text-white">
        Ajustes
      </h1>

      <section data-gl-glass="card" className="frosted-card p-[18px]">
        <div className="mb-3 text-[11px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
          Treino
        </div>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[15px] font-semibold text-white">
              Manter tela ligada
            </div>
            <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">
              Evita bloqueio durante o treino ativo (Wake Lock)
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={wakeLockOn}
            aria-label="Alternar manter tela ligada"
            onClick={() => void saveWakeLockPreference(!wakeLockOn)}
            className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${
              wakeLockOn
                ? 'border-white/50 bg-white/30'
                : 'border-white/20 bg-white/15'
            }`}
          >
            <span
              className={`absolute top-[3px] left-[3px] h-5 w-5 rounded-full bg-white transition-transform ${
                wakeLockOn ? 'translate-x-5 shadow-[0_0_8px_rgba(255,255,255,0.7)]' : ''
              }`}
            />
          </button>
        </div>
      </section>

      <section data-gl-glass="card" className="frosted-card p-[18px]">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
            Dados & Backup
          </span>
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            {appMeta?.storagePersisted ? 'Armazenamento persistente' : 'Padrão'}
          </span>
        </div>

        <p className="mb-3 text-[13px] text-[var(--text-muted)]">
          {appMeta?.lastBackupAt ? (
            <>
              Último backup:{' '}
              <span className="num font-semibold text-white">
                {formatShortDatePtBr(appMeta.lastBackupAt)}
              </span>{' '}
              · Sessões desde então:{' '}
              <span className="num text-white">
                {appMeta.sessionsSinceLastBackup ?? 0}
              </span>
            </>
          ) : (
            'Nenhum backup realizado ainda.'
          )}
        </p>

        {reminder.shouldWarn && (
          <p className="mb-3 rounded-xl bg-white/[0.05] px-3 py-2 text-xs text-[var(--text-secondary)]">
            {reminder.reason}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={exporting}
            data-gl-glass="pill"
            onClick={() => void handleExportBackup()}
            className="liquid-pill min-h-[48px] text-[14px] font-semibold text-white disabled:opacity-50"
          >
            {exporting ? 'Gerando...' : 'Exportar'}
          </button>
          <button
            type="button"
            disabled={hasActiveSession}
            data-gl-glass="pill"
            onClick={() => fileInputRef.current?.click()}
            className="liquid-pill min-h-[48px] text-[14px] font-semibold text-white disabled:opacity-50"
          >
            Importar
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.json,text/plain,application/json"
          onChange={(e) => void handleSelectImportFile(e)}
          className="hidden"
        />

        {shareOutcome && (
          <div className="mt-3 rounded-2xl bg-white/[0.05] p-3 text-xs text-[var(--text-secondary)]">
            {shareOutcome.status === 'shared' &&
              'Backup compartilhado com sucesso.'}
            {shareOutcome.status === 'downloaded_fallback' &&
              `Backup baixado (${shareOutcome.fileName}).`}
            {shareOutcome.status === 'cancelled' && (
              <div className="flex flex-col gap-2">
                <span>Compartilhamento cancelado.</span>
                <button
                  type="button"
                  onClick={handleFallbackDownload}
                  className="text-left font-semibold text-white underline"
                >
                  Baixar arquivo .txt no aparelho
                </button>
              </div>
            )}
          </div>
        )}

        {importError && (
          <p className="mt-3 text-xs font-medium text-[var(--danger)]">
            {importError}
          </p>
        )}
        {importSuccess && (
          <p className="mt-3 text-xs font-medium text-white">{importSuccess}</p>
        )}

        {pendingBackup && (
          <div className="mt-3 flex flex-col gap-3 rounded-2xl bg-white/[0.06] p-3.5 text-xs">
            <div className="font-semibold text-white">
              Backup pronto para restaurar
            </div>
            <div className="num text-[var(--text-muted)]">
              {pendingBackup.data.exercises.length} exercícios ·{' '}
              {pendingBackup.data.workoutTemplates.length} treinos ·{' '}
              {pendingBackup.data.sessions.length} sessões ·{' '}
              {pendingBackup.data.setLogs.length} séries
            </div>
            <p className="m-0 text-[var(--text-secondary)]">
              Antes de substituir os dados atuais, gere um backup de segurança:
            </p>
            <button
              type="button"
              onClick={() => void handleSafetyBackup()}
              className="min-h-[44px] w-full rounded-full border border-white/25 bg-white/10 text-xs font-semibold text-white"
            >
              1. Gerar backup de segurança
            </button>
            {safetyOutcome && !safetyConfirmed && (
              <button
                type="button"
                onClick={() => setSafetyConfirmed(true)}
                className="text-left font-semibold text-white underline"
              >
                Confirmar que salvei o backup de segurança
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCancelImport}
                className="min-h-[44px] rounded-full border border-white/20 text-xs font-semibold text-white/80"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!safetyConfirmed || importing}
                onClick={() => void handleConfirmRestore()}
                className="min-h-[44px] rounded-full border border-[var(--danger)]/60 bg-[var(--danger)]/15 text-xs font-semibold text-[var(--danger)] disabled:opacity-40"
              >
                {importing ? 'Restaurando...' : '2. Substituir tudo'}
              </button>
            </div>
          </div>
        )}

        {!appMeta?.storagePersisted && (
          <button
            type="button"
            onClick={() => void requestPersistentStorage()}
            className="mt-3 text-xs font-semibold text-[var(--text-muted)] underline hover:text-white"
          >
            Solicitar armazenamento persistente
          </button>
        )}

        <div className="mt-4 border-t border-white/10 pt-3.5">
          {!confirmClearLogs ? (
            <button
              type="button"
              disabled={hasActiveSession}
              onClick={() => {
                setConfirmClearLogs(true);
                setClearLogsDone(false);
              }}
              className="min-h-[44px] w-full rounded-full border border-[var(--danger)]/40 bg-[var(--danger)]/10 text-xs font-semibold text-[var(--danger)] disabled:opacity-40"
            >
              Limpar registros de execução
            </button>
          ) : (
            <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger)]/10 p-3 text-xs">
              <p className="m-0 leading-relaxed text-[var(--text-secondary)]">
                Isso apaga apenas treinos feitos, séries, refeições consumidas e
                água. Seu plano, URL e token da planilha serão mantidos.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClearLogs(false)}
                  className="min-h-[42px] rounded-full border border-white/20 text-xs font-semibold text-white/80"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={clearingLogs || hasActiveSession}
                  onClick={() => void handleConfirmClearLogs()}
                  className="min-h-[42px] rounded-full border border-[var(--danger)]/60 bg-[var(--danger)]/20 text-xs font-semibold text-[var(--danger)] disabled:opacity-40"
                >
                  {clearingLogs ? 'Limpando...' : 'Confirmar limpeza'}
                </button>
              </div>
            </div>
          )}

          {clearLogsDone && (
            <p className="mt-2.5 mb-0 text-xs font-medium text-[#9EE838]">
              Registros de execução limpos. Plano e configuração mantidos.
            </p>
          )}
        </div>
      </section>

      <section data-gl-glass="card" className="frosted-card p-[18px]">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
            Sincronização Google Sheets
          </span>
          <span
            className={`text-[11px] font-semibold ${
              appMeta?.sheetsSyncDirty
                ? 'text-[#F5B749]'
                : hasSyncedSheets
                  ? 'text-[#9EE838]'
                  : hasValidSheetsConfig
                    ? 'text-white'
                    : 'text-[var(--text-muted)]'
            }`}
          >
            {appMeta?.sheetsSyncDirty
              ? 'Pendente'
              : hasSyncedSheets
                ? 'Sincronizado'
                : hasValidSheetsConfig
                  ? 'Configurado'
                  : 'Não configurado'}
          </span>
        </div>

        <form onSubmit={(e) => void handleSaveSheetsConfig(e)} className="flex flex-col gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              URL do Web App (Apps Script)
            </span>
            <input
              type="url"
              value={displayedSheetsUrl}
              onChange={(e) => {
                setSheetsUrlInput(e.target.value);
                if (!sheetsConfigDirty) {
                  setSheetsTokenInput(appMeta?.sheetsSyncToken ?? '');
                  setSheetsConfigDirty(true);
                }
              }}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="min-h-[42px] rounded-xl border border-white/15 bg-black/30 px-3 text-[13px] text-white placeholder:text-white/30 focus:border-white/40 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              Token secreto
            </span>
            <div className="flex gap-2">
              <input
                type={showSheetsToken ? 'text' : 'password'}
                value={displayedSheetsToken}
                onChange={(e) => {
                  setSheetsTokenInput(e.target.value);
                  if (!sheetsConfigDirty) {
                    setSheetsUrlInput(appMeta?.sheetsWebAppUrl ?? '');
                    setSheetsConfigDirty(true);
                  }
                }}
                placeholder="Seu token configurado no Apps Script"
                className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-black/30 px-3 text-[13px] text-white placeholder:text-white/30 focus:border-white/40 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowSheetsToken((v) => !v)}
                className="min-h-[42px] rounded-xl border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-[var(--text-secondary)]"
              >
                {showSheetsToken ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </label>

          <button
            type="submit"
            className="min-h-[42px] w-full rounded-full border border-white/20 bg-white/10 text-xs font-semibold text-white"
          >
            Salvar configuração
          </button>
        </form>

        <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
          <div>
            <div className="text-[14px] font-semibold text-white">
              Sincronização automática
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Envia alterações ao concluir treinos, refeições ou água
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoSyncOn}
            aria-label="Alternar sincronização automática"
            onClick={() => void handleToggleAutoSync()}
            className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${
              autoSyncOn
                ? 'border-white/50 bg-white/30'
                : 'border-white/20 bg-white/15'
            }`}
          >
            <span
              className={`absolute top-[3px] left-[3px] h-5 w-5 rounded-full bg-white transition-transform ${
                autoSyncOn ? 'translate-x-5 shadow-[0_0_8px_rgba(255,255,255,0.7)]' : ''
              }`}
            />
          </button>
        </div>

        <div className="mt-3 flex flex-col gap-1 rounded-2xl bg-white/[0.04] p-3 text-[12px] text-[var(--text-muted)]">
          <div>
            Último envio:{' '}
            <span className="num font-semibold text-white">
              {appMeta?.sheetsLastPushAt
                ? formatShortDatePtBr(appMeta.sheetsLastPushAt)
                : '—'}
            </span>
          </div>
          <div>
            Último plano puxado:{' '}
            <span className="num font-semibold text-white">
              {appMeta?.sheetsLastPullAt
                ? formatShortDatePtBr(appMeta.sheetsLastPullAt)
                : '—'}
            </span>
          </div>
          {appMeta?.sheetsLastPullSummary && (
            <div className="text-[11px] text-[var(--text-secondary)]">
              {appMeta.sheetsLastPullSummary}
            </div>
          )}
          {appMeta?.sheetsLastError && !sheetsFeedback && (
            <div className="mt-1 text-[11px] font-medium text-[var(--danger)]">
              {appMeta.sheetsLastError}
            </div>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={pushingSheets || pullingSheets}
            data-gl-glass="pill"
            onClick={() => void handlePushNow()}
            className="liquid-pill min-h-[48px] text-[13px] font-semibold text-white disabled:opacity-50"
          >
            {pushingSheets ? 'Enviando...' : 'Enviar agora'}
          </button>
          <button
            type="button"
            disabled={pullingSheets || pushingSheets || hasActiveSession}
            data-gl-glass="pill"
            onClick={() => void handlePullNow()}
            className="liquid-pill min-h-[48px] text-[13px] font-semibold text-white disabled:opacity-50"
          >
            {pullingSheets ? 'Puxando...' : 'Puxar plano'}
          </button>
        </div>

        {hasActiveSession && (
          <p className="mt-2 mb-0 text-[11px] text-[var(--text-muted)]">
            Conclua o treino em andamento para atualizar o plano da planilha.
          </p>
        )}

        {sheetsFeedback && (
          <p
            className={`mt-2.5 mb-0 text-xs font-medium ${
              sheetsFeedback.kind === 'error'
                ? 'text-[var(--danger)]'
                : 'text-[#9EE838]'
            }`}
          >
            {sheetsFeedback.message}
          </p>
        )}
      </section>

      <section data-gl-glass="card" className="frosted-card p-[18px]">
        <div className="mb-3.5 flex items-center gap-3">
          <ForgeLogoMark className="h-6 w-6" />
          <div>
            <div className="text-[16px] font-bold text-white">Forge</div>
            <div className="num text-[12px] text-[var(--text-muted)]">
              PWA Offline-first · {__APP_BUILD_ID__}
            </div>
          </div>
        </div>

        <button
          type="button"
          data-gl-glass="pill"
          disabled={updateCheckStatus === 'checking'}
          onClick={() => void handleCheckUpdate()}
          className="liquid-pill min-h-[48px] w-full text-[14px] font-semibold text-white disabled:opacity-60"
        >
          {updateCheckStatus === 'checking'
            ? 'Verificando...'
            : 'Verificar atualizações'}
        </button>

        {updateCheckStatus && updateCheckStatus !== 'checking' && (
          <p className="mt-2.5 text-center text-xs text-[var(--text-muted)]">
            {updateCheckStatus === 'up_to_date' &&
              'Você já está na versão mais recente.'}
            {updateCheckStatus === 'update_found' &&
              'Nova versão encontrada — toque em Atualizar no aviso acima.'}
            {updateCheckStatus === 'unavailable' &&
              'Service Worker indisponível neste ambiente.'}
          </p>
        )}
      </section>
    </div>
  );
}
