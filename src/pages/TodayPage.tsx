import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Dumbbell,
  Flame,
  Scale,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { AnvilIcon } from '../components/AnvilIcon';
import { db } from '../db/database';
import {
  DAY_SCHEDULE,
  PHASE_LABELS,
  WORKOUT_ORDER,
  WORKOUT_TEMPLATES,
} from '../domain/program';
import { getPhaseForWeek, getTargetSets } from '../domain/progression';
import { computeWeeklySignal } from '../domain/signals';
import type {
  AppSettings,
  WeeklyCheckIn,
  WorkoutId,
  WorkoutSession,
} from '../domain/types';

interface TodayPageProps {
  settings: AppSettings;
  weekNumber: number;
  sessions: WorkoutSession[];
  checkIns: WeeklyCheckIn[];
  onStartWorkout: (workoutId: WorkoutId) => void;
  onNavigateTab: (tab: 'workouts' | 'evolution' | 'routine') => void;
}

export function TodayPage({
  settings,
  weekNumber,
  sessions,
  checkIns,
  onStartWorkout,
  onNavigateTab,
}: TodayPageProps) {
  const [weightInput, setWeightInput] = useState('');
  const [weightSavedMsg, setWeightSavedMsg] = useState<string | null>(null);
  const [showAllWorkouts, setShowAllWorkouts] = useState(false);

  const today = new Date();
  const dayIndex = today.getDay();
  const schedule =
    DAY_SCHEDULE.find((d) => d.dayIndex === dayIndex) ?? DAY_SCHEDULE[0];
  const phase = getPhaseForWeek(weekNumber);

  const weekSessions = sessions.filter((s) => s.weekNumber === weekNumber);
  const completedWorkoutIds = new Set(weekSessions.map((s) => s.workoutId));
  const uniqueWorkoutsDone = completedWorkoutIds.size;

  const suggestedTemplate = schedule.suggestedWorkoutId
    ? WORKOUT_TEMPLATES[schedule.suggestedWorkoutId]
    : null;

  const signal = computeWeeklySignal(
    weekNumber,
    checkIns,
    settings.baseWeightKg
  );

  const currentCheckIn = checkIns.find((c) => c.weekNumber === weekNumber);
  const filledWeightsCount = currentCheckIn
    ? currentCheckIn.weights.filter((w) => w !== null).length
    : 0;

  async function handleQuickWeighIn(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseFloat(weightInput.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed < 30 || parsed > 250) return;

    const existing: WeeklyCheckIn = currentCheckIn ?? {
      weekNumber,
      weights: [null, null, null, null],
      waistCm: null,
      dietAdherencePct: null,
      workoutsDone: uniqueWorkoutsDone,
      cardioDone: null,
      sleepHours: null,
      recoveryScore: null,
      hipPainScore: null,
      updatedAt: new Date().toISOString(),
    };

    const nextWeights: [
      number | null,
      number | null,
      number | null,
      number | null,
    ] = [...existing.weights];
    const emptyIdx = nextWeights.findIndex((w) => w === null);
    const targetIdx = emptyIdx === -1 ? 3 : emptyIdx;
    nextWeights[targetIdx] = Math.round(parsed * 10) / 10;

    await db.checkIns.put({
      ...existing,
      weights: nextWeights,
      updatedAt: new Date().toISOString(),
    });

    setWeightInput('');
    setWeightSavedMsg(
      `Peso ${nextWeights[targetIdx]} kg salvo em P${targetIdx + 1} (Sem ${weekNumber}).`
    );
    window.setTimeout(() => setWeightSavedMsg(null), 3500);
  }

  const signalStyles = {
    danger: 'border-red-500/40 bg-red-500/10 text-red-200',
    warning: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
    info: 'border-sky-500/40 bg-sky-500/10 text-sky-200',
    success: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
    neutral: 'border-zinc-800 bg-[#14171C] text-zinc-300',
  }[signal.severity];

  return (
    <div className="space-y-4 pb-24">
      <header className="flex items-center justify-between pt-safe">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/15 text-amber-400">
            <AnvilIcon className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-zinc-100">
              Forge
            </h1>
            <p className="text-xs text-zinc-400">
              Semana {weekNumber}/16 · {PHASE_LABELS[phase]}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('workouts')}
          className="rounded-xl border border-zinc-800 bg-[#14171C] px-3 py-1.5 text-right"
        >
          <p className="text-[11px] text-zinc-400">Treinos sem.</p>
          <p className="text-sm font-bold tabular-nums text-amber-400">
            {uniqueWorkoutsDone}/5
          </p>
        </button>
      </header>

      {signal.severity !== 'neutral' && (
        <div className={`rounded-2xl border p-3.5 ${signalStyles}`}>
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold">{signal.title}</p>
              <p className="mt-0.5 text-xs opacity-90">{signal.message}</p>
            </div>
          </div>
        </div>
      )}

      <section className="rounded-3xl border border-zinc-800 bg-[#14171C] p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-400">
            <Flame className="h-3.5 w-3.5" />
            {schedule.dayName}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
            <Clock className="h-3.5 w-3.5" />
            Pré-treino: {schedule.preWorkoutTime}
          </span>
        </div>

        {suggestedTemplate ? (
          <div className="mt-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-zinc-100">
                  {suggestedTemplate.name}
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  {suggestedTemplate.exercises.length} exercícios ·{' '}
                  {suggestedTemplate.exercises.reduce(
                    (acc, ex) => acc + getTargetSets(ex, phase),
                    0
                  )}{' '}
                  séries ({PHASE_LABELS[phase]}) ·{' '}
                  {suggestedTemplate.durationLabel}
                </p>
              </div>
              {completedWorkoutIds.has(suggestedTemplate.id) && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Feito
                </span>
              )}
            </div>

            {suggestedTemplate.warmupHipFocus && (
              <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                Aquecimento de quadril obrigatório antes de iniciar cargas.
              </div>
            )}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => onStartWorkout(suggestedTemplate.id)}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-3.5 text-sm font-bold text-zinc-950 transition active:scale-[0.98]"
              >
                <Dumbbell className="h-4 w-4" />
                Iniciar {suggestedTemplate.shortName}
              </button>
              <button
                type="button"
                onClick={() => setShowAllWorkouts((v) => !v)}
                className="rounded-2xl border border-zinc-700 bg-zinc-800/80 px-3.5 py-3.5 text-xs font-semibold text-zinc-200"
              >
                Trocar
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <h2 className="text-lg font-bold text-zinc-100">
              {schedule.activity}
            </h2>
            <p className="mt-1 text-xs text-zinc-400">{schedule.notes}</p>
            <button
              type="button"
              onClick={() => setShowAllWorkouts((v) => !v)}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-800/80 px-4 py-3 text-sm font-semibold text-zinc-100"
            >
              <Sparkles className="h-4 w-4 text-amber-400" />
              {showAllWorkouts
                ? 'Ocultar treinos'
                : 'Adiantar ou escolher um treino'}
            </button>
          </div>
        )}

        {showAllWorkouts && (
          <div className="mt-4 grid grid-cols-1 gap-2 border-t border-zinc-800 pt-4">
            {WORKOUT_ORDER.map((id) => {
              const tpl = WORKOUT_TEMPLATES[id];
              const done = completedWorkoutIds.has(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onStartWorkout(id)}
                  className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5 text-left hover:border-zinc-700"
                >
                  <div>
                    <p className="text-sm font-semibold text-zinc-100">
                      {tpl.name}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {tpl.suggestedDayLabel} · {tpl.durationLabel}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {done && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    )}
                    <ArrowRight className="h-4 w-4 text-zinc-400" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-zinc-800 bg-[#14171C] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-zinc-100">
              Pesagem Rápida (Jejum)
            </h3>
          </div>
          <span className="text-xs tabular-nums text-zinc-400">
            {filledWeightsCount}/4 na Sem {weekNumber}
          </span>
        </div>

        <form onSubmit={handleQuickWeighIn} className="mt-3 flex gap-2">
          <input
            type="text"
            inputMode="decimal"
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            placeholder="Ex: 77,9"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-sm tabular-nums text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-bold text-zinc-950 transition active:scale-95"
          >
            Salvar kg
          </button>
        </form>

        {weightSavedMsg && (
          <p className="mt-2 text-xs font-medium text-emerald-400">
            {weightSavedMsg}
          </p>
        )}
      </section>

      <section
        onClick={() => onNavigateTab('routine')}
        className="cursor-pointer rounded-3xl border border-zinc-800 bg-[#14171C] p-4"
      >
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Metas Diárias (Fase 1)
          </p>
          <span className="text-xs text-amber-400">Ver rotina →</span>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2 text-center tabular-nums">
          <div className="rounded-xl bg-zinc-900/80 py-2">
            <p className="text-sm font-bold text-zinc-100">
              {settings.targetCalories}
            </p>
            <p className="text-[10px] text-zinc-400">kcal</p>
          </div>
          <div className="rounded-xl bg-zinc-900/80 py-2">
            <p className="text-sm font-bold text-amber-400">
              {settings.targetProteinG}g
            </p>
            <p className="text-[10px] text-zinc-400">Proteína</p>
          </div>
          <div className="rounded-xl bg-zinc-900/80 py-2">
            <p className="text-sm font-bold text-zinc-100">
              {settings.targetCarbsG}g
            </p>
            <p className="text-[10px] text-zinc-400">Carbo</p>
          </div>
          <div className="rounded-xl bg-zinc-900/80 py-2">
            <p className="text-sm font-bold text-sky-400">
              {settings.targetWaterL.toFixed(1)}L
            </p>
            <p className="text-[10px] text-zinc-400">Água</p>
          </div>
        </div>
      </section>
    </div>
  );
}
