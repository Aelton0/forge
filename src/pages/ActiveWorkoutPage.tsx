import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  ShieldAlert,
  Sparkles,
  Timer,
  Trophy,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { IsometricTimerModal } from '../components/IsometricTimerModal';
import { RestTimerBar } from '../components/RestTimerBar';
import { db } from '../db/database';
import { PHASE_LABELS, WORKOUT_TEMPLATES } from '../domain/program';
import {
  computeNextStep,
  getPhaseForWeek,
  getTargetRir,
  getTargetSets,
} from '../domain/progression';
import type {
  AppSettings,
  ExerciseLog,
  ExerciseSpec,
  SetLog,
  WorkoutId,
  WorkoutSession,
} from '../domain/types';

interface ActiveWorkoutPageProps {
  workoutId: WorkoutId;
  weekNumber: number;
  settings: AppSettings;
  previousSessions: WorkoutSession[];
  onFinish: () => void;
  onCancel: () => void;
}

interface RestState {
  secondsLeft: number;
  totalSeconds: number;
  exerciseName: string;
}

export function ActiveWorkoutPage({
  workoutId,
  weekNumber,
  settings,
  previousSessions,
  onFinish,
  onCancel,
}: ActiveWorkoutPageProps) {
  const template = WORKOUT_TEMPLATES[workoutId];
  const phase = getPhaseForWeek(weekNumber);

  const [startedAt] = useState(() => new Date().toISOString());
  const [elapsedSec, setElapsedSec] = useState(0);
  const [warmupChecked, setWarmupChecked] = useState<boolean[]>(() =>
    template.warmupSteps.map(() => false)
  );
  const [warmupOpen, setWarmupOpen] = useState(true);
  const [openCues, setOpenCues] = useState<Record<string, boolean>>({});
  const [restTimer, setRestTimer] = useState<RestState | null>(null);
  const [isoTarget, setIsoTarget] = useState<{
    exercise: ExerciseSpec;
    setIndex: number;
  } | null>(null);
  const [summary, setSummary] = useState<{
    durationMin: number;
    completedSets: number;
    progressedNames: string[];
  } | null>(null);

  // Find last session for each exercise
  const lastExerciseLogs = useMemo(() => {
    const map = new Map<string, ExerciseLog>();
    const sorted = [...previousSessions].sort((a, b) =>
      b.finishedAt.localeCompare(a.finishedAt)
    );
    for (const session of sorted) {
      for (const exLog of session.exercises) {
        if (!map.has(exLog.exerciseId)) {
          map.set(exLog.exerciseId, exLog);
        }
      }
    }
    return map;
  }, [previousSessions]);

  const [exerciseLogs, setExerciseLogs] = useState<ExerciseLog[]>(() =>
    template.exercises.map((ex) => {
      const targetSets = getTargetSets(ex, phase);
      const lastLog = lastExerciseLogs.get(ex.id);
      const advice = computeNextStep(ex, lastLog, targetSets);
      const defaultWeight =
        advice.suggestedWeightKg ??
        advice.lastBestWeightKg ??
        (ex.isCalisthenics ? 0 : null);

      const sets: SetLog[] = Array.from({ length: targetSets }, (_, idx) => {
        const lastSet = lastLog?.sets[idx];
        return {
          setIndex: idx + 1,
          weightKg: lastSet?.weightKg ?? defaultWeight,
          repsOrSec: lastSet?.repsOrSec ?? null,
          completed: false,
        };
      });
      return { exerciseId: ex.id, sets };
    })
  );

  // Elapsed workout timer
  useEffect(() => {
    if (summary) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [summary]);

  // Rest countdown timer
  useEffect(() => {
    if (!restTimer || restTimer.secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setRestTimer((prev) =>
        prev ? { ...prev, secondsLeft: Math.max(0, prev.secondsLeft - 1) } : null
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [restTimer?.secondsLeft]);

  function updateSet(
    exerciseId: string,
    setIndex: number,
    patch: Partial<SetLog>
  ) {
    setExerciseLogs((prev) =>
      prev.map((exLog) => {
        if (exLog.exerciseId !== exerciseId) return exLog;
        return {
          ...exLog,
          sets: exLog.sets.map((s) =>
            s.setIndex === setIndex ? { ...s, ...patch } : s
          ),
        };
      })
    );
  }

  function toggleSetComplete(spec: ExerciseSpec, set: SetLog) {
    const nextCompleted = !set.completed;
    updateSet(spec.id, set.setIndex, {
      completed: nextCompleted,
      repsOrSec: set.repsOrSec ?? spec.repMin,
      weightKg: set.weightKg ?? (spec.isCalisthenics ? 0 : null),
    });

    if (nextCompleted) {
      setRestTimer({
        secondsLeft: spec.restSeconds,
        totalSeconds: spec.restSeconds,
        exerciseName: spec.name,
      });
    }
  }

  async function handleCompleteWorkout() {
    const finishedAt = new Date().toISOString();
    const warmupCompleted = warmupChecked.every(Boolean);
    const session: WorkoutSession = {
      workoutId,
      weekNumber,
      phase,
      startedAt,
      finishedAt,
      durationSeconds: elapsedSec,
      warmupCompleted,
      exercises: exerciseLogs,
    };

    await db.sessions.add(session);

    const completedSets = exerciseLogs.reduce(
      (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
      0
    );

    const progressedNames = template.exercises
      .filter((spec) => {
        const log = exerciseLogs.find((l) => l.exerciseId === spec.id);
        const advice = computeNextStep(
          spec,
          log,
          getTargetSets(spec, phase)
        );
        return (
          advice.status === 'increase_weight' ||
          advice.status === 'advance_calisthenics' ||
          advice.status === 'advance_isometric'
        );
      })
      .map((s) => s.name);

    setRestTimer(null);
    setSummary({
      durationMin: Math.max(1, Math.round(elapsedSec / 60)),
      completedSets,
      progressedNames,
    });
  }

  const elapsedMins = Math.floor(elapsedSec / 60);
  const elapsedRemSecs = elapsedSec % 60;
  const elapsedLabel = `${elapsedMins}:${elapsedRemSecs
    .toString()
    .padStart(2, '0')}`;

  if (summary) {
    return (
      <div className="flex min-h-[85vh] flex-col justify-center px-2 py-8">
        <div className="rounded-3xl border border-zinc-800 bg-[#14171C] p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
            <Trophy className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-zinc-100">
            Treino Concluído!
          </h2>
          <p className="mt-1 text-sm text-zinc-400">{template.name}</p>

          <div className="mt-6 grid grid-cols-2 gap-3 tabular-nums">
            <div className="rounded-2xl bg-zinc-900 p-3">
              <p className="text-2xl font-bold text-zinc-100">
                {summary.durationMin} min
              </p>
              <p className="text-xs text-zinc-400">Duração</p>
            </div>
            <div className="rounded-2xl bg-zinc-900 p-3">
              <p className="text-2xl font-bold text-amber-400">
                {summary.completedSets}
              </p>
              <p className="text-xs text-zinc-400">Séries feitas</p>
            </div>
          </div>

          {summary.progressedNames.length > 0 && (
            <div className="mt-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-left">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                <Sparkles className="h-4 w-4" />
                Teto atingido — prontos para progredir na próxima:
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-emerald-100">
                {summary.progressedNames.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="button"
            onClick={onFinish}
            className="mt-6 w-full rounded-2xl bg-amber-500 py-3.5 text-sm font-bold text-zinc-950"
          >
            Voltar para o Forge
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-32">
      {/* Top sticky bar */}
      <header className="sticky top-0 z-20 -mx-4 border-b border-zinc-800/80 bg-[#0B0D10]/95 px-4 py-3 backdrop-blur-md pt-safe">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex items-center gap-1 rounded-xl bg-zinc-800/80 px-2.5 py-1.5 text-xs font-medium text-zinc-300"
          >
            <ArrowLeft className="h-4 w-4" />
            Sair
          </button>

          <div className="text-center">
            <p className="text-sm font-bold text-zinc-100">
              {template.shortName}
            </p>
            <p className="text-[11px] tabular-nums text-amber-400">
              {elapsedLabel} · {PHASE_LABELS[phase]}
            </p>
          </div>

          <button
            type="button"
            onClick={handleCompleteWorkout}
            className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950"
          >
            Finalizar
          </button>
        </div>
      </header>

      {/* Warmup Checklist */}
      <section
        className={`rounded-3xl border p-4 ${
          template.warmupHipFocus
            ? 'border-amber-500/35 bg-amber-500/10'
            : 'border-zinc-800 bg-[#14171C]'
        }`}
      >
        <button
          type="button"
          onClick={() => setWarmupOpen((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            {template.warmupHipFocus && (
              <ShieldAlert className="h-4 w-4 text-amber-400" />
            )}
            <span className="text-sm font-bold text-zinc-100">
              {template.warmupTitle}
            </span>
          </div>
          {warmupOpen ? (
            <ChevronUp className="h-4 w-4 text-zinc-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-zinc-400" />
          )}
        </button>

        {warmupOpen && (
          <div className="mt-3 space-y-2">
            {template.warmupSteps.map((step, idx) => (
              <label
                key={step}
                className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-zinc-950/50 p-2.5 text-xs text-zinc-200"
              >
                <input
                  type="checkbox"
                  checked={warmupChecked[idx]}
                  onChange={() =>
                    setWarmupChecked((prev) =>
                      prev.map((val, i) => (i === idx ? !val : val))
                    )
                  }
                  className="mt-0.5 h-4 w-4 accent-amber-500"
                />
                <span className={warmupChecked[idx] ? 'line-through opacity-60' : ''}>
                  {step}
                </span>
              </label>
            ))}
          </div>
        )}
      </section>

      {/* Exercise Cards */}
      <div className="space-y-4">
        {template.exercises.map((spec) => {
          const targetSets = getTargetSets(spec, phase);
          const targetRir = getTargetRir(spec, phase);
          const lastLog = lastExerciseLogs.get(spec.id);
          const advice = computeNextStep(spec, lastLog, targetSets);
          const currentLog = exerciseLogs.find((l) => l.exerciseId === spec.id);
          const isCuesOpen = Boolean(openCues[spec.id]);

          const badgeColor =
            advice.status === 'increase_weight' ||
            advice.status === 'advance_calisthenics' ||
            advice.status === 'advance_isometric'
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : advice.status === 'maintain'
                ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                : 'border-zinc-700 bg-zinc-800 text-zinc-300';

          const repHeader =
            spec.unit === 'seconds'
              ? 'Seg'
              : spec.unit === 'reps_per_side'
                ? 'Reps/lado'
                : 'Reps';

          return (
            <section
              key={spec.id}
              className="rounded-3xl border border-zinc-800 bg-[#14171C] p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-amber-400">
                      #{spec.order} · {spec.muscleGroup}
                    </span>
                    {spec.supersetGroup && (
                      <span className="rounded-md bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-purple-300">
                        Super-série
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-base font-bold text-zinc-100">
                    {spec.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-400 tabular-nums">
                    {targetSets}×{spec.repMin}–{spec.repMax}
                    {spec.unit === 'seconds' ? 's' : ''} · Descanso{' '}
                    {spec.restLabel} · RIR {targetRir}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setOpenCues((prev) => ({
                      ...prev,
                      [spec.id]: !prev[spec.id],
                    }))
                  }
                  aria-label="Ver orientações de execução"
                  className="rounded-xl bg-zinc-800/80 p-2 text-zinc-400 hover:text-zinc-100"
                >
                  <Info className="h-4 w-4" />
                </button>
              </div>

              {/* Next Step Badge */}
              <div className={`mt-3 rounded-xl border px-3 py-2 text-xs ${badgeColor}`}>
                <span className="font-semibold">{advice.badgeText}:</span>{' '}
                <span className="opacity-90">{advice.detailText}</span>
              </div>

              {isCuesOpen && (
                <p className="mt-2.5 rounded-xl bg-zinc-900/90 p-3 text-xs text-zinc-300">
                  {spec.cues}
                </p>
              )}

              {/* Set rows */}
              <div className="mt-3.5 space-y-2">
                <div className="grid grid-cols-12 gap-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  <div className="col-span-2">Série</div>
                  <div className="col-span-4">Carga (kg)</div>
                  <div className="col-span-4">{repHeader}</div>
                  <div className="col-span-2 text-right">OK</div>
                </div>

                {currentLog?.sets.map((set) => (
                  <div
                    key={set.setIndex}
                    className={`grid grid-cols-12 items-center gap-2 rounded-2xl border p-2 transition ${
                      set.completed
                        ? 'border-emerald-500/30 bg-emerald-500/10'
                        : 'border-zinc-800 bg-zinc-900/70'
                    }`}
                  >
                    <div className="col-span-2 pl-1 text-xs font-bold tabular-nums text-zinc-300">
                      S{set.setIndex}
                    </div>

                    <div className="col-span-4">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={set.weightKg ?? ''}
                        placeholder={spec.isCalisthenics ? '0' : 'kg'}
                        onChange={(e) => {
                          const raw = e.target.value.replace(',', '.');
                          const val = raw === '' ? null : parseFloat(raw);
                          updateSet(spec.id, set.setIndex, {
                            weightKg:
                              val !== null && !Number.isNaN(val) ? val : null,
                          });
                        }}
                        className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-center text-sm font-semibold tabular-nums text-zinc-100 focus:border-amber-500 focus:outline-none"
                      />
                    </div>

                    <div className="col-span-4 flex items-center gap-1">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={set.repsOrSec ?? ''}
                        placeholder={`${spec.repMin}-${spec.repMax}`}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const val = raw === '' ? null : parseInt(raw, 10);
                          updateSet(spec.id, set.setIndex, {
                            repsOrSec:
                              val !== null && !Number.isNaN(val) ? val : null,
                          });
                        }}
                        className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-2 text-center text-sm font-semibold tabular-nums text-zinc-100 focus:border-amber-500 focus:outline-none"
                      />
                      {spec.unit === 'seconds' && (
                        <button
                          type="button"
                          onClick={() =>
                            setIsoTarget({
                              exercise: spec,
                              setIndex: set.setIndex,
                            })
                          }
                          aria-label="Abrir cronômetro de isometria"
                          className="shrink-0 rounded-xl bg-amber-500/20 p-2 text-amber-400"
                        >
                          <Timer className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="col-span-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => toggleSetComplete(spec, set)}
                        aria-label={`Concluir série ${set.setIndex}`}
                        className={`flex h-9 w-9 items-center justify-center rounded-xl transition active:scale-90 ${
                          set.completed
                            ? 'bg-emerald-500 text-zinc-950'
                            : 'border border-zinc-700 bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        <Check className="h-4 w-4" strokeWidth={2.8} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {restTimer && (
        <RestTimerBar
          secondsLeft={restTimer.secondsLeft}
          totalSeconds={restTimer.totalSeconds}
          exerciseName={restTimer.exerciseName}
          soundEnabled={settings.soundEnabled}
          vibrationEnabled={settings.vibrationEnabled}
          onAdjust={(delta) =>
            setRestTimer((prev) =>
              prev
                ? { ...prev, secondsLeft: Math.max(0, prev.secondsLeft + delta) }
                : null
            )
          }
          onDismiss={() => setRestTimer(null)}
        />
      )}

      {isoTarget && (
        <IsometricTimerModal
          exerciseName={isoTarget.exercise.name}
          targetMinSec={isoTarget.exercise.repMin}
          targetMaxSec={isoTarget.exercise.repMax}
          onSaveSeconds={(seconds) => {
            updateSet(isoTarget.exercise.id, isoTarget.setIndex, {
              repsOrSec: seconds,
              completed: true,
              weightKg: 0,
            });
            setRestTimer({
              secondsLeft: isoTarget.exercise.restSeconds,
              totalSeconds: isoTarget.exercise.restSeconds,
              exerciseName: isoTarget.exercise.name,
            });
            setIsoTarget(null);
          }}
          onClose={() => setIsoTarget(null)}
        />
      )}
    </div>
  );
}
