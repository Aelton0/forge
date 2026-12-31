import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { BottomNav, type AppModule } from './components/BottomNav';
import { ForgeLogoMark } from './components/ForgeIcons';
import { LiquidGlassBackdrop } from './components/LiquidGlassBackdrop';
import { ModuleSubNav, type SubNavItem } from './components/ModuleSubNav';
import { db, getOrCreateAppMeta, startSessionFromTemplate } from './db/database';
import { evaluateBackupReminder } from './domain/backup';
import type { WorkoutTemplate } from './domain/types';
import { useWakeLock } from './hooks/useWakeLock';
import { ActiveWorkoutPage } from './pages/ActiveWorkoutPage';
import { DietPage, type DietSubTab } from './pages/DietPage';
import { ExercisesPage } from './pages/ExercisesPage';
import { HistoryPage } from './pages/HistoryPage';
import { SettingsPage } from './pages/SettingsPage';
import { WorkoutsPage } from './pages/WorkoutsPage';

type WorkoutSubTab = 'dashboard' | 'exercises' | 'history';

const WORKOUT_SUB_TABS: ReadonlyArray<SubNavItem<WorkoutSubTab>> = [
  { id: 'dashboard', label: 'Painel' },
  { id: 'exercises', label: 'Exercícios' },
  { id: 'history', label: 'Histórico' },
];

const DIET_SUB_TABS: ReadonlyArray<SubNavItem<DietSubTab>> = [
  { id: 'today', label: 'Hoje' },
  { id: 'plan', label: 'Plano' },
  { id: 'goals', label: 'Metas' },
];

interface NavState {
  module: AppModule;
  workoutSubTab: WorkoutSubTab;
  dietSubTab: DietSubTab;
  inWorkoutView: boolean;
  historyExerciseId: number | null;
}

const DEFAULT_NAV: NavState = {
  module: 'workouts',
  workoutSubTab: 'dashboard',
  dietSubTab: 'today',
  inWorkoutView: false,
  historyExerciseId: null,
};

export default function App() {
  const [module, setModule] = useState<AppModule>('workouts');
  const [workoutSubTab, setWorkoutSubTab] =
    useState<WorkoutSubTab>('dashboard');
  const [dietSubTab, setDietSubTab] = useState<DietSubTab>('today');
  const [historyExerciseId, setHistoryExerciseId] = useState<number | null>(null);
  const [inWorkoutView, setInWorkoutView] = useState<boolean>(false);
  const [isUpdatingSw, setIsUpdatingSw] = useState<boolean>(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const lastAutoOpenedSessionIdRef = useRef<number | null>(null);
  const navRef = useRef<NavState>(DEFAULT_NAV);
  const activeSessionRef = useRef<boolean>(false);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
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
  const backupReminder = evaluateBackupReminder(appMeta, completedSessionsCount);

  activeSessionRef.current = Boolean(activeSession);
  navRef.current = {
    module,
    workoutSubTab,
    dietSubTab,
    inWorkoutView,
    historyExerciseId,
  };

  useWakeLock(Boolean(appMeta?.wakeLockEnabled), Boolean(activeSession));

  function navigate(next: NavState) {
    const cur = navRef.current;
    if (
      cur.module === next.module &&
      cur.workoutSubTab === next.workoutSubTab &&
      cur.dietSubTab === next.dietSubTab &&
      cur.inWorkoutView === next.inWorkoutView &&
      cur.historyExerciseId === next.historyExerciseId
    ) {
      return;
    }
    navRef.current = next;
    setModule(next.module);
    setWorkoutSubTab(next.workoutSubTab);
    setDietSubTab(next.dietSubTab);
    setInWorkoutView(next.inWorkoutView);
    setHistoryExerciseId(next.historyExerciseId);
    window.history.pushState(next, '');
  }

  useEffect(() => {
    window.history.replaceState(DEFAULT_NAV, '');

    const handlePopState = (event: PopStateEvent) => {
      const raw = event.state as NavState | null;
      const target: NavState =
        raw && typeof raw === 'object' && 'module' in raw
          ? {
              module: raw.module,
              workoutSubTab: raw.workoutSubTab ?? 'dashboard',
              dietSubTab: raw.dietSubTab ?? 'today',
              inWorkoutView:
                Boolean(raw.inWorkoutView) && activeSessionRef.current,
              historyExerciseId: raw.historyExerciseId ?? null,
            }
          : DEFAULT_NAV;

      navRef.current = target;
      setModule(target.module);
      setWorkoutSubTab(target.workoutSubTab);
      setDietSubTab(target.dietSubTab);
      setInWorkoutView(target.inWorkoutView);
      setHistoryExerciseId(target.historyExerciseId);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (
      activeSession?.id &&
      lastAutoOpenedSessionIdRef.current !== activeSession.id
    ) {
      lastAutoOpenedSessionIdRef.current = activeSession.id;
      const next: NavState = {
        ...navRef.current,
        inWorkoutView: true,
      };
      navRef.current = next;
      setInWorkoutView(true);
      window.history.pushState(next, '');
    } else if (!activeSession) {
      lastAutoOpenedSessionIdRef.current = null;
      if (navRef.current.inWorkoutView) {
        const next: NavState = {
          ...navRef.current,
          inWorkoutView: false,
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
        if (!activeSessionRef.current) {
          void registration.update().catch(() => undefined);
        }
      }
    },
  });

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;

    const handleControllerChange = () => {
      if (!hadController || reloading) return;
      if (activeSessionRef.current) {
        setNeedRefresh(true);
        return;
      }
      reloading = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener(
      'controllerchange',
      handleControllerChange
    );
    return () => {
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        handleControllerChange
      );
    };
  }, [setNeedRefresh]);

  useEffect(() => {
    const handleVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        !activeSessionRef.current
      ) {
        void swRegRef.current?.update().catch(() => undefined);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () =>
      document.removeEventListener('visibilitychange', handleVisibility);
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
      } else if (reg?.installing) {
        const installing = reg.installing;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed') {
            installing.postMessage({ type: 'SKIP_WAITING' });
          }
        });
      } else {
        await updateServiceWorker(true);
      }
      window.setTimeout(reloadOnce, 5000);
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
      ...navRef.current,
      inWorkoutView: true,
    });
  }

  function handleExitWorkoutView() {
    const state = window.history.state as NavState | null;
    if (state?.inWorkoutView) {
      window.history.back();
    } else {
      navigate({
        ...navRef.current,
        inWorkoutView: false,
      });
    }
  }

  function showBriefStatus() {
    const msg = isOnline
      ? 'Online · Dados locais sincronizados'
      : 'Modo Offline ativo · Dados locais';
    setStatusToast(msg);
    window.setTimeout(() => {
      setStatusToast((cur) => (cur === msg ? null : cur));
    }, 2200);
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
      ref={shellRef}
      className="relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col overflow-x-hidden"
      style={{ backgroundColor: 'var(--bg-obsidian)', color: 'var(--text-primary)' }}
    >
      <LiquidGlassBackdrop
        containerRef={shellRef}
        refreshKey={`${module}-${workoutSubTab}-${dietSubTab}-${Boolean(needRefresh)}-${Boolean(backupReminder.shouldWarn)}-${Boolean(activeSession)}`}
      />

      {statusToast && (
        <div className="fixed top-4 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/20 bg-[#121613]/95 px-4 py-2 text-xs font-semibold whitespace-nowrap text-white shadow-xl backdrop-blur-md">
          {statusToast}
        </div>
      )}

      <div className="relative z-[2] flex flex-1 flex-col gap-4 px-[18px] pt-[max(20px,env(safe-area-inset-top))] pb-28">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ForgeLogoMark className="h-6 w-6" />
            <span className="text-[24px] leading-[1.15] font-bold tracking-[-0.025em] text-white">
              Forge
            </span>
          </div>

          <button
            type="button"
            onClick={showBriefStatus}
            data-gl-glass="circle"
            aria-label={isOnline ? 'Status: Online' : 'Status: Offline'}
            className="liquid-circle flex h-[46px] w-[46px] items-center justify-center text-white"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="h-5 w-5"
            >
              <circle cx="12" cy="8" r="3.6" />
              <path d="M5.5 19.5c1.3-3 3.7-4.5 6.5-4.5s5.2 1.5 6.5 4.5" />
            </svg>
          </button>
        </header>

        {needRefresh && !activeSession && (
          <div
            data-gl-glass="card"
            className="frosted-card flex items-center justify-between gap-3 p-3.5"
          >
            <span className="text-sm font-medium text-white">
              Nova versão disponível.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNeedRefresh(false)}
                className="min-h-[42px] rounded-full px-3 text-xs font-semibold text-white/70 hover:text-white"
              >
                Depois
              </button>
              <button
                type="button"
                disabled={isUpdatingSw}
                onClick={() => void handleApplyUpdate()}
                data-gl-glass="pill"
                className="liquid-pill min-h-[42px] px-4 text-xs font-semibold text-white disabled:opacity-60"
              >
                {isUpdatingSw ? 'Atualizando...' : 'Atualizar'}
              </button>
            </div>
          </div>
        )}

        {backupReminder.shouldWarn && !activeSession && module !== 'settings' && (
          <div
            data-gl-glass="card"
            className="frosted-card flex items-center justify-between gap-3 p-3.5"
          >
            <span className="text-xs leading-snug font-medium text-[var(--text-secondary)]">
              {backupReminder.reason}
            </span>
            <button
              type="button"
              data-gl-glass="pill"
              onClick={() =>
                navigate({
                  ...navRef.current,
                  module: 'settings',
                  inWorkoutView: false,
                })
              }
              className="liquid-pill min-h-[42px] shrink-0 px-4 text-xs font-semibold text-white"
            >
              Backup
            </button>
          </div>
        )}

        {module === 'workouts' && (
          <ModuleSubNav
            items={WORKOUT_SUB_TABS}
            activeId={workoutSubTab}
            ariaLabel="Sub-abas de Treino"
            onSelect={(nextSub) =>
              navigate({
                ...navRef.current,
                module: 'workouts',
                workoutSubTab: nextSub,
                inWorkoutView: false,
                historyExerciseId:
                  nextSub === 'history' ? historyExerciseId : null,
              })
            }
          />
        )}

        {module === 'diet' && (
          <ModuleSubNav
            items={DIET_SUB_TABS}
            activeId={dietSubTab}
            ariaLabel="Sub-abas de Dieta"
            onSelect={(nextSub) =>
              navigate({
                ...navRef.current,
                module: 'diet',
                dietSubTab: nextSub,
                inWorkoutView: false,
              })
            }
          />
        )}

        <main className="flex-1">
          {module === 'workouts' && workoutSubTab === 'dashboard' && (
            <WorkoutsPage
              onGoToExercises={() =>
                navigate({
                  ...navRef.current,
                  module: 'workouts',
                  workoutSubTab: 'exercises',
                  inWorkoutView: false,
                  historyExerciseId: null,
                })
              }
              activeSession={activeSession}
              onStartWorkout={(tpl) => void handleStartWorkout(tpl)}
              onResumeSession={() =>
                navigate({
                  ...navRef.current,
                  inWorkoutView: true,
                })
              }
            />
          )}
          {module === 'workouts' && workoutSubTab === 'exercises' && (
            <ExercisesPage
              onOpenHistory={(exerciseId) =>
                navigate({
                  ...navRef.current,
                  module: 'workouts',
                  workoutSubTab: 'history',
                  inWorkoutView: false,
                  historyExerciseId: exerciseId,
                })
              }
            />
          )}
          {module === 'workouts' && workoutSubTab === 'history' && (
            <HistoryPage
              initialExerciseId={historyExerciseId}
              onGoToExercises={() =>
                navigate({
                  ...navRef.current,
                  module: 'workouts',
                  workoutSubTab: 'exercises',
                  inWorkoutView: false,
                  historyExerciseId: null,
                })
              }
            />
          )}
          {module === 'diet' && (
            <DietPage
              subTab={dietSubTab}
              onSelectSubTab={(nextSub) =>
                navigate({
                  ...navRef.current,
                  module: 'diet',
                  dietSubTab: nextSub,
                  inWorkoutView: false,
                })
              }
            />
          )}
          {module === 'settings' && (
            <SettingsPage
              onCheckForUpdate={handleCheckForUpdate}
              hasActiveSession={Boolean(activeSession)}
            />
          )}
        </main>
      </div>

      <BottomNav
        activeModule={module}
        onSelectModule={(nextMod) =>
          navigate({
            ...navRef.current,
            module: nextMod,
            inWorkoutView: false,
          })
        }
      />
    </div>
  );
}
