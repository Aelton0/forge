import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  downloadTestBackupTxt,
  shareTestBackupTxt,
  type BackupShareOutcome,
} from '../backupShareTest';
import {
  db,
  requestPersistentStorage,
  saveThemePreference,
  saveWakeLockPreference,
} from '../db/database';
import type { ThemeMode } from '../theme';

export type UpdateCheckResult = 'update_found' | 'up_to_date' | 'unavailable';

interface SettingsPageProps {
  onCheckForUpdate: () => Promise<UpdateCheckResult>;
}

export function SettingsPage({ onCheckForUpdate }: SettingsPageProps) {
  const appMeta = useLiveQuery(() => db.appMeta.get('default'), [], undefined);
  const themeMode: ThemeMode = appMeta?.theme ?? 'system';
  const [shareOutcome, setShareOutcome] = useState<BackupShareOutcome | null>(null);
  const [updateCheckStatus, setUpdateCheckStatus] = useState<
    UpdateCheckResult | 'checking' | null
  >(null);

  async function handleCheckUpdate() {
    setUpdateCheckStatus('checking');
    try {
      const status = await onCheckForUpdate();
      setUpdateCheckStatus(status);
    } catch {
      setUpdateCheckStatus('unavailable');
    }
  }

  async function handleTestShare() {
    const result = await shareTestBackupTxt();
    setShareOutcome(result);
  }

  function handleFallbackDownload() {
    const fileName = downloadTestBackupTxt();
    setShareOutcome({ status: 'downloaded_fallback', fileName });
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
          borderColor: 'var(--outline-var)',
        }}
      >
        <h2 className="mb-1 text-base font-semibold">Backup para o Drive</h2>
        <p className="mb-4 text-sm" style={{ color: 'var(--on-surface-var)' }}>
          Backup completo será ligado na Etapa <span className="num">5</span>. Você ainda pode testar o envio do{' '}
          <span className="num">.txt</span> abaixo.
        </p>

        <button
          type="button"
          onClick={handleTestShare}
          className="min-h-[56px] w-full rounded-[14px] px-4 text-[15px] font-semibold"
          style={{
            backgroundColor: 'var(--primary)',
            color: 'var(--on-primary)',
          }}
        >
          Testar envio de backup (.txt)
        </button>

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
                Compartilhamento concluído: <span className="num">{shareOutcome.fileName}</span>.
              </p>
            )}
            {shareOutcome.status === 'cancelled' && (
              <p style={{ color: 'var(--tertiary)' }}>Compartilhamento cancelado pelo usuário.</p>
            )}
            {shareOutcome.status === 'downloaded_fallback' && (
              <p style={{ color: 'var(--on-surface)' }}>
                Web Share indisponível neste navegador; arquivo baixado como{' '}
                <span className="num">{shareOutcome.fileName}</span>.
              </p>
            )}
            {shareOutcome.status === 'error' && (
              <div className="flex flex-col gap-2">
                <p style={{ color: 'var(--error)' }}>Falha ao compartilhar: {shareOutcome.message}</p>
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
