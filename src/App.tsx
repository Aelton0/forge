import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { BottomNav, type AppTab } from './components/BottomNav';
import { db } from './db/database';
import { ensureInitialized } from './db/seed';
import { DEFAULT_SETTINGS } from './domain/program';
import { getCurrentWeekNumber } from './domain/progression';
import type { WorkoutId } from './domain/types';
import { ActiveWorkoutPage } from './pages/ActiveWorkoutPage';
import { EvolutionPage } from './pages/EvolutionPage';
import { RoutinePage } from './pages/RoutinePage';
import { TodayPage } from './pages/TodayPage';
import { WorkoutsPage } from './pages/WorkoutsPage';

export function App() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [activeWorkoutId, setActiveWorkoutId] = useState<WorkoutId | null>(
    null
  );

  useEffect(() => {
    ensureInitialized().then(() => setReady(true));
  }, []);

  const settings =
    useLiveQuery(() => db.settings.get('default'), []) ?? DEFAULT_SETTINGS;
  const sessions = useLiveQuery(() => db.sessions.toArray(), []) ?? [];
  const checkIns = useLiveQuery(() => db.checkIns.toArray(), []) ?? [];

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0D10] text-sm text-zinc-400">
        Carregando Forge...
      </div>
    );
  }

  const weekNumber = getCurrentWeekNumber(
    settings.cycleStartDate,
    new Date(),
    settings.manualWeekOverride
  );

  return (
    <div className="min-h-screen bg-[#0B0D10] text-zinc-100">
      <main className="mx-auto max-w-lg px-4">
        {activeWorkoutId ? (
          <ActiveWorkoutPage
            workoutId={activeWorkoutId}
            weekNumber={weekNumber}
            settings={settings}
            previousSessions={sessions}
            onFinish={() => {
              setActiveWorkoutId(null);
              setActiveTab('today');
            }}
            onCancel={() => setActiveWorkoutId(null)}
          />
        ) : (
          <>
            {activeTab === 'today' && (
              <TodayPage
                settings={settings}
                weekNumber={weekNumber}
                sessions={sessions}
                checkIns={checkIns}
                onStartWorkout={(id) => setActiveWorkoutId(id)}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            )}
            {activeTab === 'workouts' && (
              <WorkoutsPage
                weekNumber={weekNumber}
                sessions={sessions}
                onStartWorkout={(id) => setActiveWorkoutId(id)}
              />
            )}
            {activeTab === 'evolution' && (
              <EvolutionPage
                settings={settings}
                currentWeekNumber={weekNumber}
                sessions={sessions}
                checkIns={checkIns}
              />
            )}
            {activeTab === 'routine' && (
              <RoutinePage settings={settings} weekNumber={weekNumber} />
            )}
          </>
        )}
      </main>

      {!activeWorkoutId && (
        <BottomNav activeTab={activeTab} onChange={setActiveTab} />
      )}
    </div>
  );
}

export default App;
