import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { db, getOrCreateAppMeta, startSessionFromTemplate } from './db/database';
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

export default function App() {
  const [tab, setTab] = useState<Tab>('workouts');
  const [historyExerciseId, setHistoryExerciseId] = useState<number | null>(null);
  const [inWorkoutView, setInWorkoutView] = useState<boolean>(false);
  const lastAutoOpenedSessionIdRef = useRef<number | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const appMeta = useLiveQuery(() => db.appMeta.get('default'), [], undefined);
  const activeSession = useLiveQuery(
    () => db.sessions.where('status').equals('in_progress').first(),
    [],
    undefined
  );
  const activeTheme = appMeta?.theme ?? getInitialThemeMode();

  useWakeLock(Boolean(appMeta?.wakeLockEnabled), Boolean(activeSession));

  useEffect(() => {
    if (activeSession?.id && lastAutoOpenedSessionIdRef.current !== activeSession.id) {
      lastAutoOpenedSessionIdRef.current = activeSession.id;
      setInWorkoutView(true);
    } else if (!activeSession) {
      lastAutoOpenedSessionIdRef.current = null;
      setInWorkoutView(false);
    }
  }, [activeSession]);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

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
    setInWorkoutView(true);
  }

  if (activeSession && inWorkoutView) {
    return (
      <ActiveWorkoutPage
        session={activeSession}
        onExitView={() => setInWorkoutView(false)}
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
                onClick={() => updateServiceWorker(true)}
                className="min-h-[48px] rounded-xl border px-3 text-sm font-semibold"
                style={{ borderColor: 'currentColor' }}
              >
                Atualizar
              </button>
            </div>
          </div>
        )}

        <main className="flex-1">
          {tab === 'workouts' && (
            <WorkoutsPage
              onGoToExercises={() => setTab('exercises')}
              activeSession={activeSession}
              onStartWorkout={(tpl) => void handleStartWorkout(tpl)}
              onResumeSession={() => setInWorkoutView(true)}
            />
          )}
          {tab === 'exercises' && (
            <ExercisesPage
              onOpenHistory={(exerciseId) => {
                setHistoryExerciseId(exerciseId);
                setTab('history');
              }}
            />
          )}
          {tab === 'history' && (
            <HistoryPage
              initialExerciseId={historyExerciseId}
              onGoToExercises={() => setTab('exercises')}
            />
          )}
          {tab === 'settings' && <SettingsPage />}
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
                onClick={() => setTab(id)}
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
