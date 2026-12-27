import { useEffect, useRef } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

/**
 * Mantém a tela ativa durante treino em andamento quando habilitado nas preferências.
 * Readquire automaticamente ao retornar para o app (`visibilitychange`).
 */
export function useWakeLock(enabled: boolean, active: boolean): void {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    if (!enabled || !active) {
      if (sentinelRef.current && !sentinelRef.current.released) {
        void sentinelRef.current.release().catch(() => undefined);
      }
      sentinelRef.current = null;
      return;
    }

    let cancelled = false;

    const acquire = async () => {
      const nav = navigator as unknown as NavigatorWithWakeLock;
      if (!nav.wakeLock || cancelled || document.visibilityState !== 'visible') {
        return;
      }
      try {
        const sentinel = await nav.wakeLock.request('screen');
        if (cancelled) {
          void sentinel.release().catch(() => undefined);
          return;
        }
        sentinelRef.current = sentinel;
      } catch {
        // Silencioso em navegadores sem suporte ou em modo economia de energia
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      }
    };

    void acquire();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (sentinelRef.current && !sentinelRef.current.released) {
        void sentinelRef.current.release().catch(() => undefined);
      }
      sentinelRef.current = null;
    };
  }, [enabled, active]);
}
