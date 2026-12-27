import {
  CheckCircle2,
  Clock,
  Dumbbell,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { db } from '../db/database';
import {
  PHASE_LABELS,
  WORKOUT_ORDER,
  WORKOUT_TEMPLATES,
} from '../domain/program';
import { getPhaseForWeek, getTargetSets } from '../domain/progression';
import type { WorkoutId, WorkoutSession } from '../domain/types';

interface WorkoutsPageProps {
  weekNumber: number;
  sessions: WorkoutSession[];
  onStartWorkout: (workoutId: WorkoutId) => void;
}

export function WorkoutsPage({
  weekNumber,
  sessions,
  onStartWorkout,
}: WorkoutsPageProps) {
  const phase = getPhaseForWeek(weekNumber);
  const weekSessions = sessions.filter((s) => s.weekNumber === weekNumber);
  const completedInWeek = new Set(weekSessions.map((s) => s.workoutId));

  const recentSessions = [...sessions]
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
    .slice(0, 8);

  async function handleDeleteSession(id?: number) {
    if (id === undefined) return;
    await db.sessions.delete(id);
  }

  return (
    <div className="space-y-5 pb-24">
      <header className="pt-safe">
        <h1 className="text-xl font-bold text-zinc-100">Treinos (ULPPL)</h1>
        <p className="mt-0.5 text-xs text-zinc-400">
          Semana {weekNumber} · {PHASE_LABELS[phase]} · Flexível: escolha
          qualquer treino abaixo
        </p>
      </header>

      <div className="space-y-3">
        {WORKOUT_ORDER.map((id) => {
          const tpl = WORKOUT_TEMPLATES[id];
          const isDoneThisWeek = completedInWeek.has(id);
          const totalSets = tpl.exercises.reduce(
            (acc, ex) => acc + getTargetSets(ex, phase),
            0
          );

          return (
            <div
              key={id}
              className="rounded-3xl border border-zinc-800 bg-[#14171C] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-amber-400">
                      {tpl.suggestedDayLabel}
                    </span>
                    {tpl.warmupHipFocus && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                        <ShieldAlert className="h-3 w-3" />
                        Aquec. Quadril
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1 text-base font-bold text-zinc-100">
                    {tpl.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {tpl.exercises.length} exercícios · {totalSets} séries ·{' '}
                    {tpl.durationLabel}
                  </p>
                </div>

                {isDoneThisWeek && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Sem {weekNumber}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => onStartWorkout(id)}
                className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-800 py-2.5 text-sm font-semibold text-zinc-100 transition hover:bg-amber-500 hover:text-zinc-950 active:scale-[0.98]"
              >
                <Dumbbell className="h-4 w-4" />
                Iniciar {tpl.shortName}
              </button>
            </div>
          );
        })}
      </div>

      {/* Recent sessions history */}
      <section className="space-y-2.5">
        <h3 className="text-sm font-semibold text-zinc-300">
          Sessões Recentes
        </h3>
        {recentSessions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-4 text-center text-xs text-zinc-400">
            Nenhum treino registrado ainda. Seu histórico aparecerá aqui.
          </div>
        ) : (
          <div className="space-y-2">
            {recentSessions.map((session) => {
              const tpl = WORKOUT_TEMPLATES[session.workoutId];
              const completedSets = session.exercises.reduce(
                (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
                0
              );
              const mins = Math.max(1, Math.round(session.durationSeconds / 60));
              const dateStr = new Date(session.finishedAt).toLocaleDateString(
                'pt-BR',
                { day: '2-digit', month: '2-digit' }
              );

              return (
                <div
                  key={session.id}
                  className="flex items-center justify-between rounded-2xl border border-zinc-800/80 bg-[#14171C] px-3.5 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-zinc-100">
                      {tpl.shortName}{' '}
                      <span className="text-xs font-normal text-zinc-400">
                        · Sem {session.weekNumber} ({dateStr})
                      </span>
                    </p>
                    <p className="mt-0.5 flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                      <span>{completedSets} séries</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {mins} min
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteSession(session.id)}
                    aria-label="Excluir sessão"
                    className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
