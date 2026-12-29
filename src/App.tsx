import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { db, getOrCreateAppMeta, startSessionFromTemplate } from './db/database';
import { evaluateBackupReminder } from './domain/backup';
import type { WorkoutTemplate } from './domain/types';
import { useWakeLock } from './hooks/useWakeLock';
import { ActiveWorkoutPage } from './pages/ActiveWorkoutPage';
import { ExercisesPage } from './pages/ExercisesPage';
import { HistoryPage } from './pages/HistoryPage';
import { SettingsPage } from './pages/SettingsPage';
import { WorkoutsPage } from './pages/WorkoutsPage';
import {
  applyTheme,
  getInitialThemeMode,
  subscribeSystemTheme,
} from './theme';

type Tab = 'workouts' | 'exercises' | 'history' | 'settings';

interface NavState {
  tab: Tab;
  inWorkoutView: boolean;
  historyExerciseId: number | null;
}

const DEFAULT_NAV: NavState = {
  tab: 'workouts',
  inWorkoutView: false,
  historyExerciseId: null,
};

export default function App() {
  const [tab, setTab] = useState<Tab>('workouts');
  const [historyExerciseId, setHistoryExerciseId] = useState<number | null>(null);
  const [inWorkoutView, setInWorkoutView] = useState<boolean>(false);
  const [isUpdatingSw, setIsUpdatingSw] = useState<boolean>(false);
  const lastAutoOpenedSessionIdRef = useRef<number | null>(null);
  const navRef = useRef<NavState>(DEFAULT_NAV);
  const activeSessionRef = useRef<boolean>(false);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const appMeta = useLiveQuery(() => db.appMeta.get('default'), [], undefined);
  const completedSessionsCount = useLiveQuery(
    () => db.sessions.where('status').equals('completed').count(),
    [],
    0
  );
  const activeSession = useLiveQuery(
    () => db.sessions.where('status').equals('in_progress').first(),
    [],
    undefined
  );
  const activeTheme = appMeta?.theme ?? getInitialThemeMode();
  const backupReminder = evaluateBackupReminder(appMeta, completedSessionsCount);

  activeSessionRef.current = Boolean(activeSession);
  navRef.current = { tab, inWorkoutView, historyExerciseId };

  useWakeLock(Boolean(appMeta?.wakeLockEnabled), Boolean(activeSession));

  function navigate(next: NavState) {
    const cur = navRef.current;
    if (
      cur.tab === next.tab &&
      cur.inWorkoutView === next.inWorkoutView &&
      cur.historyExerciseId === next.historyExerciseId
    ) {
      return;
    }
    navRef.current = next;
    setTab(next.tab);
    setInWorkoutView(next.inWorkoutView);
    setHistoryExerciseId(next.historyExerciseId);
    window.history.pushState(next, '');
  }

  useEffect(() => {
    window.history.replaceState(DEFAULT_NAV, '');

    const handlePopState = (event: PopStateEvent) => {
      const raw = event.state as NavState | null;
      const target: NavState = raw && typeof raw === 'object' && 'tab' in raw
        ? {
            tab: raw.tab,
            inWorkoutView: Boolean(raw.inWorkoutView) && activeSessionRef.current,
            historyExerciseId: raw.historyExerciseId ?? null,
          }
        : DEFAULT_NAV;

      navRef.current = target;
      setTab(target.tab);
      setInWorkoutView(target.inWorkoutView);
      setHistoryExerciseId(target.historyExerciseId);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (activeSession?.id && lastAutoOpenedSessionIdRef.current !== activeSession.id) {
      lastAutoOpenedSessionIdRef.current = activeSession.id;
      const next: NavState = {
        tab: navRef.current.tab,
        inWorkoutView: true,
        historyExerciseId: navRef.current.historyExerciseId,
      };
      navRef.current = next;
      setInWorkoutView(true);
      window.history.pushState(next, '');
    } else if (!activeSession) {
      lastAutoOpenedSessionIdRef.current = null;
      if (navRef.current.inWorkoutView) {
        const next: NavState = {
          tab: navRef.current.tab,
          inWorkoutView: false,
          historyExerciseId: navRef.current.historyExerciseId,
        };
        navRef.current = next;
        setInWorkoutView(false);
        window.history.replaceState(next, '');
      }
    }
  }, [activeSession]);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        swRegRef.current = registration;
      }
    },
  });

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !activeSessionRef.current) {
        void swRegRef.current?.update().catch(() => undefined);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  async function handleApplyUpdate() {
    if (isUpdatingSw) return;
    setIsUpdatingSw(true);

    let reloaded = false;
    const reloadOnce = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, {
        once: true,
      });
      const reg =
        swRegRef.current ?? (await navigator.serviceWorker.getRegistration());
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      } else {
        await updateServiceWorker(true);
      }
      window.setTimeout(reloadOnce, 1500);
    } else {
      reloadOnce();
    }
  }

  async function handleCheckForUpdate(): Promise<
    'update_found' | 'up_to_date' | 'unavailable'
  > {
    if (!('serviceWorker' in navigator)) return 'unavailable';
    const reg =
      swRegRef.current ?? (await navigator.serviceWorker.getRegistration());
    if (!reg) return 'unavailable';
    swRegRef.current = reg;
    await reg.update();
    if (reg.waiting || reg.installing) {
      setNeedRefresh(true);
      return 'update_found';
    }
    return 'up_to_date';
  }

  useEffect(() => {
    void getOrCreateAppMeta();
  }, []);

  useEffect(() => {
    applyTheme(activeTheme);
    if (activeTheme !== 'system') return;
    return subscribeSystemTheme(() => {
      applyTheme('system');
    });
  }, [activeTheme]);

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

  async function handleStartWorkout(tpl: WorkoutTemplate) {
    const sessionId = await startSessionFromTemplate(tpl);
    lastAutoOpenedSessionIdRef.current = sessionId;
    navigate({
      tab: navRef.current.tab,
      inWorkoutView: true,
      historyExerciseId: navRef.current.historyExerciseId,
    });
  }

  function handleExitWorkoutView() {
    const state = window.history.state as NavState | null;
    if (state?.inWorkoutView) {
      window.history.back();
    } else {
      navigate({
        tab: navRef.current.tab,
        inWorkoutView: false,
        historyExerciseId: navRef.current.historyExerciseId,
      });
    }
  }

  if (activeSession && inWorkoutView) {
    return (
      <ActiveWorkoutPage
        session={activeSession}
        onExitView={handleExitWorkoutView}
      />
    );
  }

  return (
    <div
      className="flex min-h-screen w-full flex-col"
      style={{ backgroundColor: 'var(--surface)', color: 'var(--on-surface)' }}
    >
      <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col gap-4 px-4 pt-5 pb-24">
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

        {needRefresh && !activeSession && (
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
                disabled={isUpdatingSw}
                onClick={() => void handleApplyUpdate()}
                className="min-h-[48px] rounded-xl border px-3 text-sm font-semibold disabled:opacity-60"
                style={{ borderColor: 'currentColor' }}
              >
                {isUpdatingSw ? 'Atualizando...' : 'Atualizar'}
              </button>
            </div>
          </div>
        )}

        {backupReminder.shouldWarn && !activeSession && tab !== 'settings' && (
          <div
            className="flex items-center justify-between gap-3 rounded-xl border p-3"
            style={{
              backgroundColor: 'var(--tertiary-container)',
              color: 'var(--on-tertiary-container)',
              borderColor: 'var(--tertiary)',
            }}
          >
            <span className="text-xs font-medium">{backupReminder.reason}</span>
            <button
              type="button"
              onClick={() =>
                navigate({
                  tab: 'settings',
                  inWorkoutView: false,
                  historyExerciseId: null,
                })
              }
              className="min-h-[48px] shrink-0 rounded-xl border px-3 text-xs font-semibold"
              style={{ borderColor: 'currentColor' }}
            >
              Fazer backup
            </button>
          </div>
        )}

        <main className="flex-1">
          {tab === 'workouts' && (
            <WorkoutsPage
              onGoToExercises={() =>
                navigate({ tab: 'exercises', inWorkoutView: false, historyExerciseId: null })
              }
              activeSession={activeSession}
              onStartWorkout={(tpl) => void handleStartWorkout(tpl)}
              onResumeSession={() =>
                navigate({
                  tab: navRef.current.tab,
                  inWorkoutView: true,
                  historyExerciseId: navRef.current.historyExerciseId,
                })
              }
            />
          )}
          {tab === 'exercises' && (
            <ExercisesPage
              onOpenHistory={(exerciseId) =>
                navigate({
                  tab: 'history',
                  inWorkoutView: false,
                  historyExerciseId: exerciseId,
                })
              }
            />
          )}
          {tab === 'history' && (
            <HistoryPage
              initialExerciseId={historyExerciseId}
              onGoToExercises={() =>
                navigate({ tab: 'exercises', inWorkoutView: false, historyExerciseId: null })
              }
            />
          )}
          {tab === 'settings' && (
            <SettingsPage
              onCheckForUpdate={handleCheckForUpdate}
              hasActiveSession={Boolean(activeSession)}
            />
          )}
        </main>
      </div>

      <nav
        aria-label="Navegação principal"
        className="fixed right-0 bottom-0 left-0 border-t"
        style={{
          backgroundColor: 'var(--surface-low)',
          borderColor: 'var(--outline-var)',
        }}
      >
        <div className="mx-auto grid max-w-[420px] grid-cols-4 px-1 py-1.5">
          {(
            [
              ['workouts', 'Treinos'],
              ['exercises', 'Exercícios'],
              ['history', 'Histórico'],
              ['settings', 'Ajustes'],
            ] as const
          ).map(([id, label]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() =>
                  navigate({
                    tab: id,
                    inWorkoutView: false,
                    historyExerciseId: id === 'history' ? historyExerciseId : null,
                  })
                }
                aria-current={active ? 'page' : undefined}
                className="flex min-h-[48px] items-center justify-center text-xs font-semibold"
                style={{ color: active ? 'var(--on-surface)' : 'var(--on-surface-var)' }}
              >
                <span
                  className="rounded-full px-2.5 py-1.5 whitespace-nowrap"
                  style={{
                    backgroundColor: active ? 'var(--surface-high)' : 'transparent',
                  }}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
