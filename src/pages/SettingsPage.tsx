import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ForgeLogoMark } from '../components/ForgeIcons';
import {
  db,
  exportAllBackupData,
  markBackupCompleted,
  replaceAllDataFromBackup,
  requestPersistentStorage,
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

  const reminder = evaluateBackupReminder(appMeta, completedSessionsCount);
  const wakeLockOn = Boolean(appMeta?.wakeLockEnabled);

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
