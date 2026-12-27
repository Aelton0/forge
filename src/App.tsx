import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  downloadTestBackupTxt,
  shareTestBackupTxt,
  type BackupShareOutcome,
} from './backupShareTest';
import {
  applyTheme,
  getInitialThemeMode,
  subscribeSystemTheme,
  type ThemeMode,
} from './theme';

export default function App() {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getInitialThemeMode());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [shareOutcome, setShareOutcome] = useState<BackupShareOutcome | null>(null);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    applyTheme(themeMode);
    if (themeMode !== 'system') return;
    return subscribeSystemTheme(() => {
      applyTheme('system');
    });
  }, [themeMode]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  async function handleTestShare() {
    const result = await shareTestBackupTxt();
    setShareOutcome(result);
  }

  function handleFallbackDownload() {
    const fileName = downloadTestBackupTxt();
    setShareOutcome({ status: 'downloaded_fallback', fileName });
  }

  return (
    <div
      className="min-h-screen w-full"
      style={{ backgroundColor: 'var(--surface)', color: 'var(--on-surface)' }}
    >
      <div className="mx-auto flex w-full max-w-[420px] flex-col gap-4 px-4 py-5">
        <header
          className="flex items-center justify-between border-b pb-4"
          style={{ borderColor: 'var(--outline-var)' }}
        >
          <div className="flex items-center gap-3">
            <svg
              width="28"
              height="28"
              viewBox="0 0 64 64"
              fill="none"
              aria-hidden="true"
              style={{ color: 'var(--on-surface)' }}
            >
              <rect x="29.5" y="10" width="5" height="44" fill="currentColor" />
              <path d="M10 14H20L26 32L20 50H10L17 32L10 14Z" fill="currentColor" />
              <path d="M54 14H44L38 32L44 50H54L47 32L54 14Z" fill="currentColor" />
            </svg>
            <span className="text-[22px] font-semibold tracking-[-0.02em]">Forge</span>
          </div>

          <span
            className="rounded-md px-2.5 py-1 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--surface-high)',
              color: isOnline ? 'var(--secondary)' : 'var(--tertiary)',
            }}
          >
            {isOnline ? 'Online' : 'Offline'}
          </span>
        </header>

        {needRefresh && (
          <div
            className="flex items-center justify-between gap-3 rounded-xl border p-3"
            style={{
              backgroundColor: 'var(--tertiary-container)',
              color: 'var(--on-tertiary-container)',
              borderColor: 'var(--outline)',
            }}
          >
            <span className="text-sm font-medium">Nova versão disponível.</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNeedRefresh(false)}
                className="min-h-[48px] rounded-xl px-3 text-sm font-semibold"
              >
                Depois
              </button>
              <button
                type="button"
                onClick={() => updateServiceWorker(true)}
                className="min-h-[48px] rounded-xl border px-3 text-sm font-semibold"
                style={{ borderColor: 'currentColor' }}
              >
                Atualizar
              </button>
            </div>
          </div>
        )}

        <section
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--outline-var)',
          }}
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold">Tema do aparelho</h2>
            <span className="text-xs" style={{ color: 'var(--on-surface-var)' }}>
              Etapa <span className="num">1</span>
            </span>
          </div>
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
                  onClick={() => setThemeMode(mode)}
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
          <h2 className="mb-2 text-base font-semibold">Conferência no celular</h2>
          <p className="mb-3 text-sm" style={{ color: 'var(--on-surface-var)' }}>
            Palavras em Instrument Sans e números em IBM Plex Mono (zero com ponto no centro e vírgula decimal).
          </p>
          <div
            className="flex flex-col gap-2 rounded-xl border p-3 text-sm"
            style={{
              backgroundColor: 'var(--surface-low)',
              borderColor: 'var(--outline-var)',
            }}
          >
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--on-surface-var)' }}>Carga exemplo</span>
              <span className="num font-semibold">102,5 kg × 6</span>
            </div>
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--on-surface-var)' }}>Descanso</span>
              <span className="num font-semibold" style={{ color: 'var(--tertiary)' }}>
                01:30
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--on-surface-var)' }}>Ritmo indivisível</span>
              <span className="num nowrap font-semibold">04:52 /km</span>
            </div>
          </div>
        </section>

        <section
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--outline-var)',
          }}
        >
          <h2 className="mb-1 text-base font-semibold">Teste de backup para o Drive</h2>
          <p className="mb-4 text-sm" style={{ color: 'var(--on-surface-var)' }}>
            Gera <span className="num">forge-backup-AAAA-MM-DD.txt</span> (<span className="num">text/plain</span>) com JSON de exemplo dentro.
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
                <p style={{ color: 'var(--tertiary)' }}>
                  Compartilhamento cancelado pelo usuário.
                </p>
              )}
              {shareOutcome.status === 'downloaded_fallback' && (
                <p style={{ color: 'var(--on-surface)' }}>
                  Web Share indisponível neste navegador; arquivo baixado como{' '}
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
        </section>
      </div>
    </div>
  );
}
