import { Activity, AlertTriangle, BarChart3, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { WeightChart } from '../components/WeightChart';
import { db } from '../db/database';
import { ALL_EXERCISES, PHASE_LABELS } from '../domain/program';
import { getBestSet, getPhaseForWeek } from '../domain/progression';
import {
  computeWeeklyAverageWeight,
  computeWeeklyMuscleVolume,
  computeWeeklySignal,
  computeWeightMetrics,
} from '../domain/signals';
import type {
  AppSettings,
  WeeklyCheckIn,
  WorkoutSession,
} from '../domain/types';

interface EvolutionPageProps {
  settings: AppSettings;
  currentWeekNumber: number;
  sessions: WorkoutSession[];
  checkIns: WeeklyCheckIn[];
}

function parseNullableNum(val: string): number | null {
  const cleaned = val.trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isNaN(num) ? null : num;
}

export function EvolutionPage({
  settings,
  currentWeekNumber,
  sessions,
  checkIns,
}: EvolutionPageProps) {
  const [selectedWeek, setSelectedWeek] = useState(currentWeekNumber);
  const [selectedExerciseId, setSelectedExerciseId] = useState(
    ALL_EXERCISES[0].id
  );
  const [savedFeedback, setSavedFeedback] = useState(false);

  const existingCheckIn = checkIns.find((c) => c.weekNumber === selectedWeek);
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [p3, setP3] = useState('');
  const [p4, setP4] = useState('');
  const [waist, setWaist] = useState('');
  const [dietPct, setDietPct] = useState('');
  const [sleepH, setSleepH] = useState('');
  const [recovery, setRecovery] = useState('');
  const [hipPain, setHipPain] = useState('');

  useEffect(() => {
    setP1(existingCheckIn?.weights[0]?.toString() ?? '');
    setP2(existingCheckIn?.weights[1]?.toString() ?? '');
    setP3(existingCheckIn?.weights[2]?.toString() ?? '');
    setP4(existingCheckIn?.weights[3]?.toString() ?? '');
    setWaist(existingCheckIn?.waistCm?.toString() ?? '');
    setDietPct(existingCheckIn?.dietAdherencePct?.toString() ?? '');
    setSleepH(existingCheckIn?.sleepHours?.toString() ?? '');
    setRecovery(existingCheckIn?.recoveryScore?.toString() ?? '');
    setHipPain(existingCheckIn?.hipPainScore?.toString() ?? '');
  }, [selectedWeek, existingCheckIn]);

  const metrics = useMemo(
    () => computeWeightMetrics(checkIns, settings.baseWeightKg),
    [checkIns, settings.baseWeightKg]
  );

  const latestWeightMetric = [...metrics]
    .reverse()
    .find((m) => m.averageKg !== null);
  const currentWeight = latestWeightMetric?.averageKg ?? settings.baseWeightKg;
  const cumulativeDelta = latestWeightMetric?.cumulativeDeltaKg ?? 0;

  const latestWaist = [...checkIns]
    .sort((a, b) => b.weekNumber - a.weekNumber)
    .find((c) => c.waistCm !== null)?.waistCm;

  const maxHipPain = checkIns.reduce(
    (max, c) => Math.max(max, c.hipPainScore ?? 0),
    0
  );

  const signal = computeWeeklySignal(
    selectedWeek,
    checkIns,
    settings.baseWeightKg
  );

  const weekSessions = sessions.filter((s) => s.weekNumber === selectedWeek);
  const muscleVolume = useMemo(
    () => computeWeeklyMuscleVolume(weekSessions),
    [weekSessions]
  );

  const exerciseHistory = useMemo(() => {
    return [...sessions]
      .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
      .map((s) => {
        const log = s.exercises.find((e) => e.exerciseId === selectedExerciseId);
        if (!log) return null;
        const best = getBestSet(log);
        if (best.repsOrSec === null) return null;
        return {
          sessionId: s.id,
          weekNumber: s.weekNumber,
          date: new Date(s.finishedAt).toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
          }),
          weightKg: best.weightKg,
          repsOrSec: best.repsOrSec,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .slice(0, 8);
  }, [sessions, selectedExerciseId]);

  const livePreviewAvg = computeWeeklyAverageWeight([
    parseNullableNum(p1),
    parseNullableNum(p2),
    parseNullableNum(p3),
    parseNullableNum(p4),
  ]);

  async function handleSaveCheckIn(e: React.FormEvent) {
    e.preventDefault();
    const payload: WeeklyCheckIn = {
      weekNumber: selectedWeek,
      weights: [
        parseNullableNum(p1),
        parseNullableNum(p2),
        parseNullableNum(p3),
        parseNullableNum(p4),
      ],
      waistCm: parseNullableNum(waist),
      dietAdherencePct: parseNullableNum(dietPct),
      workoutsDone: weekSessions.length,
      cardioDone: existingCheckIn?.cardioDone ?? null,
      sleepHours: parseNullableNum(sleepH),
      recoveryScore: parseNullableNum(recovery),
      hipPainScore: parseNullableNum(hipPain),
      updatedAt: new Date().toISOString(),
    };

    await db.checkIns.put(payload);
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2500);
  }

  return (
    <div className="space-y-5 pb-24">
      <header className="pt-safe">
        <h1 className="text-xl font-bold text-zinc-100">Evolução (16 Sem.)</h1>
        <p className="mt-0.5 text-xs text-zinc-400">
          Base inicial: {settings.baseWeightKg.toFixed(1)} kg · Ritmo ideal:
          −0,3 a −0,7 kg/sem
        </p>
      </header>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 tabular-nums">
        <div className="rounded-2xl border border-zinc-800 bg-[#14171C] p-3.5">
          <p className="text-[11px] text-zinc-400">Peso Atual (Média)</p>
          <p className="mt-1 text-xl font-bold text-zinc-100">
            {currentWeight.toFixed(2)} kg
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#14171C] p-3.5">
          <p className="text-[11px] text-zinc-400">Variação Acumulada</p>
          <p
            className={`mt-1 text-xl font-bold ${
              cumulativeDelta <= -0.3 ? 'text-emerald-400' : 'text-zinc-100'
            }`}
          >
            {cumulativeDelta > 0 ? '+' : ''}
            {cumulativeDelta.toFixed(2)} kg
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#14171C] p-3.5">
          <p className="text-[11px] text-zinc-400">Cintura Atual</p>
          <p className="mt-1 text-lg font-bold text-zinc-100">
            {latestWaist ? `${latestWaist} cm` : 'Medir'}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-[#14171C] p-3.5">
          <p className="text-[11px] text-zinc-400">Máx. Dor Quadril</p>
          <p
            className={`mt-1 text-lg font-bold ${
              maxHipPain >= 4
                ? 'text-red-400'
                : maxHipPain >= 1
                  ? 'text-amber-400'
                  : 'text-emerald-400'
            }`}
          >
            {maxHipPain}/10
          </p>
        </div>
      </div>

      {/* Weight Chart */}
      <WeightChart metrics={metrics} baseWeightKg={settings.baseWeightKg} />

      {/* Weekly Check-in Editor */}
      <section className="rounded-3xl border border-zinc-800 bg-[#14171C] p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-zinc-100">
              Check-in Semanal
            </h2>
            <p className="text-[11px] text-zinc-400">
              {PHASE_LABELS[getPhaseForWeek(selectedWeek)]}
            </p>
          </div>
          <select
            value={selectedWeek}
            onChange={(e) => setSelectedWeek(Number(e.target.value))}
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-100"
          >
            {Array.from({ length: 16 }, (_, i) => i + 1).map((wk) => (
              <option key={wk} value={wk}>
                Semana {wk}
              </option>
            ))}
          </select>
        </div>

        {/* Signal Banner for Selected Week */}
        <div className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            {signal.title}
          </p>
          <p className="mt-1 text-xs text-zinc-300">{signal.message}</p>
        </div>

        <form onSubmit={handleSaveCheckIn} className="mt-4 space-y-3">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-300">
                Pesagens em jejum (kg)
              </span>
              <span className="text-xs font-semibold tabular-nums text-amber-400">
                Média: {livePreviewAvg ? `${livePreviewAvg.toFixed(2)} kg` : '—'}
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-4 gap-2">
              {[
                { label: 'P1', val: p1, set: setP1 },
                { label: 'P2', val: p2, set: setP2 },
                { label: 'P3', val: p3, set: setP3 },
                { label: 'P4', val: p4, set: setP4 },
              ].map((slot) => (
                <input
                  key={slot.label}
                  type="text"
                  inputMode="decimal"
                  placeholder={slot.label}
                  value={slot.val}
                  onChange={(e) => slot.set(e.target.value)}
                  className="rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-2 text-center text-xs font-semibold tabular-nums text-zinc-100 focus:border-amber-500 focus:outline-none"
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="text-xs text-zinc-400">
              Cintura (cm)
              <input
                type="text"
                inputMode="decimal"
                value={waist}
                onChange={(e) => setWaist(e.target.value)}
                placeholder="Ex: 86,5"
                className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm tabular-nums text-zinc-100"
              />
            </label>
            <label className="text-xs text-zinc-400">
              Aderência Dieta (%)
              <input
                type="text"
                inputMode="numeric"
                value={dietPct}
                onChange={(e) => setDietPct(e.target.value)}
                placeholder="Ex: 90"
                className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm tabular-nums text-zinc-100"
              />
            </label>
            <label className="text-xs text-zinc-400">
              Sono médio (h)
              <input
                type="text"
                inputMode="decimal"
                value={sleepH}
                onChange={(e) => setSleepH(e.target.value)}
                placeholder="Ex: 7,5"
                className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm tabular-nums text-zinc-100"
              />
            </label>
            <label className="text-xs text-zinc-400">
              Recup. (1–10) / Quadril (0–10)
              <div className="mt-1 grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  value={recovery}
                  onChange={(e) => setRecovery(e.target.value)}
                  placeholder="Rec"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-2 text-center text-sm tabular-nums text-zinc-100"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={hipPain}
                  onChange={(e) => setHipPain(e.target.value)}
                  placeholder="Dor"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-2 text-center text-sm tabular-nums text-zinc-100"
                />
              </div>
            </label>
          </div>

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3 text-sm font-bold text-zinc-950 active:scale-[0.98]"
          >
            <Save className="h-4 w-4" />
            {savedFeedback
              ? 'Check-in salvo!'
              : `Salvar Semana ${selectedWeek}`}
          </button>
        </form>
      </section>

      {/* Exercise Load History */}
      <section className="rounded-3xl border border-zinc-800 bg-[#14171C] p-4">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-bold text-zinc-100">
            Histórico de Cargas por Exercício
          </h2>
        </div>
        <select
          value={selectedExerciseId}
          onChange={(e) => setSelectedExerciseId(e.target.value)}
          className="mt-3 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-100"
        >
          {ALL_EXERCISES.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.name}
            </option>
          ))}
        </select>

        {exerciseHistory.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-400">
            Nenhum registro para este exercício ainda.
          </p>
        ) : (
          <div className="mt-3 space-y-1.5">
            {exerciseHistory.map((item) => (
              <div
                key={`${item.sessionId}-${item.date}`}
                className="flex items-center justify-between rounded-xl bg-zinc-900/80 px-3 py-2 text-xs tabular-nums"
              >
                <span className="text-zinc-400">
                  Sem {item.weekNumber} · {item.date}
                </span>
                <span className="font-bold text-zinc-100">
                  {item.weightKg ?? 0} kg × {item.repsOrSec}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Weekly Muscle Volume */}
      <section className="rounded-3xl border border-zinc-800 bg-[#14171C] p-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-bold text-zinc-100">
            Volume Semanal (Sem {selectedWeek})
          </h2>
        </div>
        <div className="mt-3 space-y-2.5">
          {muscleVolume.map((item) => {
            const pct = Math.min(
              100,
              Math.round((item.completedSets / item.targetMax) * 100)
            );
            return (
              <div key={item.muscleGroup}>
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-300">{item.muscleGroup}</span>
                  <span className="tabular-nums text-zinc-400">
                    {item.completedSets} / {item.targetMin}–{item.targetMax}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-amber-500 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
