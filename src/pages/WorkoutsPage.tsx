import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BottomSheet } from '../components/BottomSheet';
import {
  MiniClockIcon,
  MiniDumbbellIcon,
  MiniLayersIcon,
} from '../components/ForgeIcons';
import {
  db,
} from '../db/database';
import {
  buildCurrentWeekDays,
  computeDashboardMetrics,
  formatLastPerformedLabel,
  pickSuggestedWorkout,
} from '../domain/dashboardLogic';
import {
  resolveExercisePrescription,
} from '../domain/exerciseMeta';
import { formatDurationMmSs, splitTitleSubtitle } from '../domain/format';
import type {
  Exercise,
  Session,
  SetLog,
  WorkoutTemplate,
} from '../domain/types';

interface WorkoutsPageProps {
  onGoToSettings: () => void;
  activeSession?: Session;
  onStartWorkout: (tpl: WorkoutTemplate) => void;
  onResumeSession: () => void;
}

const BADGE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function WorkoutsPage({
  onGoToSettings,
  activeSession,
  onStartWorkout,
  onResumeSession,
}: WorkoutsPageProps) {
  const templates = useLiveQuery(
    () => db.workoutTemplates.toArray(),
    [],
    [] as WorkoutTemplate[]
  );
  const exercises = useLiveQuery(
    () => db.exercises.filter((e) => !e.archived).toArray(),
    [],
    [] as Exercise[]
  );
  const sessions = useLiveQuery(
    () => db.sessions.toArray(),
    [],
    [] as Session[]
  );
  const setLogs = useLiveQuery(
    () => db.setLogs.toArray(),
    [],
    [] as SetLog[]
  );

  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<WorkoutTemplate | null>(
    null,
  );

  const exerciseMap = useMemo(
    () => new Map(exercises.map((e) => [e.id!, e])),
    [exercises]
  );

  const weekDays = useMemo(() => buildCurrentWeekDays(sessions), [sessions]);
  const activeDayKey =
    selectedDayKey ??
    weekDays.find((d) => d.isToday)?.key ??
    weekDays[0]?.key ??
    '';

  const metrics = useMemo(
    () => computeDashboardMetrics(sessions, setLogs),
    [sessions, setLogs]
  );

  const setsProgressPct = Math.min(
    100,
    Math.round(
      (metrics.weeklySets / Math.max(1, metrics.weeklySetsTarget)) * 100
    )
  );
  const prsProgressPct = Math.min(100, Math.round((metrics.monthlyPrCount / 6) * 100));
  const suggestedWorkout = useMemo(
    () => pickSuggestedWorkout(templates, sessions),
    [templates, sessions]
  );
  const trainedToday = Boolean(
    weekDays.find((d) => d.isToday)?.hasCompletedWorkout
  );
  const activeSessionParts = activeSession
    ? splitTitleSubtitle(activeSession.name)
    : null;
  const suggestedParts = suggestedWorkout
    ? splitTitleSubtitle(suggestedWorkout.name)
    : null;
  const suggestedTotalSets = suggestedWorkout
    ? suggestedWorkout.items.reduce((acc, item) => acc + item.targetSets, 0)
    : 0;
  const suggestedEstMin = suggestedWorkout
    ? Math.max(15, suggestedTotalSets * 3)
    : 0;

  return (
    <div className="flex flex-col">
      <div className="-mx-1.5 mb-3 grid grid-cols-7 items-center justify-items-center gap-1">
        {weekDays.map((d) => {
          const active = activeDayKey === d.key;
          const dotColor = d.hasCompletedWorkout
            ? '#9EE838'
            : active
              ? '#ffffff'
              : 'transparent';
          const dotShadow = d.hasCompletedWorkout
            ? '0 0 8px rgba(158, 232, 56, 0.85)'
            : active
              ? '0 0 8px rgba(255,255,255,0.95)'
              : 'none';
          return (
            <button
              key={d.key}
              type="button"
              onClick={() => setSelectedDayKey(d.key)}
              data-gl-glass={active ? 'capsule' : undefined}
              className={`flex min-h-[82px] flex-col items-center justify-center gap-1.5 rounded-[19px] px-0.5 pt-[11px] pb-[9px] transition-colors ${
                active ? 'day-capsule w-[50px] text-white' : 'w-full text-[rgba(245,247,245,0.48)]'
              }`}
            >
              <span className="text-[13.5px] font-normal">{d.dow}</span>
              <span
                className={`num text-[18px] ${
                  active ? 'font-bold text-white' : 'font-medium text-[rgba(245,247,245,0.52)]'
                }`}
              >
                {d.dom}
              </span>
              <span
                className="mt-0.5 h-[5px] w-[5px] rounded-full"
                style={{
                  backgroundColor: dotColor,
                  boxShadow: dotShadow,
                }}
              />
            </button>
          );
        })}
      </div>

      {activeSession && activeSessionParts ? (
        <section
          data-gl-glass="card"
          className="frosted-card mb-3.5 flex flex-col gap-3 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold tracking-[0.08em] text-[#9EE838] uppercase">
              Em andamento
            </span>
            <span className="num text-[12px] text-[var(--text-muted)]">
              {metrics.weeklyWorkouts}/{metrics.weeklyWorkoutTarget} na semana
            </span>
          </div>
          <div>
            <h2 className="text-[22px] leading-[1.15] font-bold tracking-[-0.02em] text-white">
              {activeSessionParts.title}
            </h2>
            {activeSessionParts.subtitle && (
              <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
                {activeSessionParts.subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            data-gl-glass="pill"
            onClick={onResumeSession}
            className="liquid-pill flex min-h-[50px] w-full items-center justify-center gap-2 px-5 text-[14px] font-semibold text-white"
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              className="h-4 w-4 translate-x-[1px]"
            >
              <path d="M8 5.5v13l10-6.5-10-6.5z" />
            </svg>
            <span>Retomar Treino</span>
          </button>
        </section>
      ) : suggestedWorkout && suggestedParts ? (
        <section
          data-gl-glass="card"
          className="frosted-card mb-3.5 flex flex-col gap-3 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[11px] font-bold tracking-[0.08em] uppercase ${
                trainedToday ? 'text-[#9EE838]' : 'text-[var(--text-muted)]'
              }`}
            >
              {trainedToday ? 'Concluído hoje · Próximo' : 'Próximo treino'}
            </span>
            <span className="num text-[12px] text-[var(--text-muted)]">
              {metrics.weeklyWorkouts}/{metrics.weeklyWorkoutTarget} na semana
            </span>
          </div>

          <div>
            <h2 className="text-[22px] leading-[1.15] font-bold tracking-[-0.02em] text-white">
              {suggestedParts.title}
            </h2>
            {suggestedParts.subtitle && (
              <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
                {suggestedParts.subtitle}
              </p>
            )}
          </div>

          <div className="num flex flex-wrap items-center gap-3 text-[12px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <MiniDumbbellIcon />
              {suggestedWorkout.items.length} exerc.
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MiniLayersIcon />
              {suggestedTotalSets} séries
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MiniClockIcon />
              ~{suggestedEstMin} min
            </span>
          </div>

          <button
            type="button"
            data-gl-glass="pill"
            onClick={() => onStartWorkout(suggestedWorkout)}
            className="liquid-pill flex min-h-[50px] w-full items-center justify-center gap-2 px-5 text-[14px] font-semibold text-white"
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              className="h-4 w-4 translate-x-[1px]"
            >
              <path d="M8 5.5v13l10-6.5-10-6.5z" />
            </svg>
            <span>Iniciar Treino</span>
          </button>
        </section>
      ) : null}

      <div className="mb-5 grid grid-cols-3 gap-2.5">
        <div
          data-gl-glass="frosted"
          className="frosted-tile flex min-h-[104px] flex-col justify-between gap-2 px-3 py-3.5 text-center"
        >
          <div className="text-[12px] font-medium text-[var(--text-muted)]">
            Volume
          </div>
          <div className="num text-[18px] font-bold text-white">
            {metrics.weeklyVolumeLabel}
          </div>
          <div className="num text-[11px] text-[var(--text-secondary)]">
            Seq. {metrics.streakDays} d
          </div>
        </div>

        <div
          data-gl-glass="frosted"
          className="frosted-tile flex min-h-[104px] flex-col justify-between gap-2 px-3 py-3.5 text-center"
        >
          <div className="text-[12px] font-medium text-[var(--text-muted)]">
            Séries
          </div>
          <div className="h-[5px] w-full overflow-hidden rounded-full bg-[var(--track-empty)]">
            <span
              className="block h-full rounded-full transition-[width,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: `${setsProgressPct}%`,
                backgroundColor: setsProgressPct >= 100 ? '#9EE838' : '#ffffff',
              }}
            />
          </div>
          <div className="num text-[12px] text-[var(--text-secondary)]">
            {metrics.weeklySets} / {metrics.weeklySetsTarget}
          </div>
        </div>

        <div
          data-gl-glass="frosted"
          className="frosted-tile flex min-h-[104px] flex-col justify-between gap-2 px-3 py-3.5 text-center"
        >
          <div className="text-[12px] font-medium text-[var(--text-muted)]">
            PRs mês
          </div>
          <div className="h-[5px] w-full overflow-hidden rounded-full bg-[var(--track-empty)]">
            <span
              className="block h-full rounded-full transition-[width,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: `${prsProgressPct}%`,
                backgroundColor: metrics.monthlyPrCount > 0 ? '#9EE838' : '#ffffff',
              }}
            />
          </div>
          <div className="num text-[12px] text-[var(--text-secondary)]">
            {metrics.monthlyPrCount}{' '}
            {metrics.monthlyPrCount === 1 ? 'recorde' : 'recordes'}
          </div>
        </div>
      </div>

      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[19px] font-bold tracking-[-0.02em] text-white">
          Seus Treinos
        </h2>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          Via planilha
        </span>
      </div>

      {templates.length === 0 ? (
        <div
          data-gl-glass="card"
          className="frosted-card flex flex-col items-start gap-3 p-4 text-sm text-[var(--text-muted)]"
        >
          <p className="m-0">
            Nenhum treino sincronizado ainda. Vá em{' '}
            <strong className="text-white">Ajustes → Puxar plano</strong> para
            carregar seus treinos da planilha.
          </p>
          <button
            type="button"
            data-gl-glass="pill"
            onClick={onGoToSettings}
            className="liquid-pill min-h-[42px] px-4 text-xs font-semibold text-white"
          >
            Ir para Ajustes
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {templates.map((tpl, index) => {
            const totalSets = tpl.items.reduce(
              (acc, item) => acc + item.targetSets,
              0
            );
            const estMinutes = Math.max(15, totalSets * 3);
            const lastLabel = formatLastPerformedLabel(sessions, tpl.id);
            const badgeLetter =
              BADGE_LETTERS[index % BADGE_LETTERS.length] ?? 'T';
            const parts = splitTitleSubtitle(tpl.name);
            const doneToday = lastLabel === 'Hoje';

            return (
              <div
                key={tpl.id}
                data-gl-glass="card"
                className="frosted-card flex items-center gap-3.5 px-4 py-3.5"
              >
                <button
                  type="button"
                  onClick={() => setPreviewTarget(tpl)}
                  title="Ver exercícios do treino"
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[16px] font-bold ${
                    doneToday
                      ? 'bg-[#9EE838]/15 text-[#9EE838]'
                      : 'bg-white/[0.07] text-[rgba(245,247,245,0.9)]'
                  }`}
                >
                  {badgeLetter}
                </button>

                <div
                  onClick={() => setPreviewTarget(tpl)}
                  className="min-w-0 flex-1 cursor-pointer"
                >
                  <div
                    className={`mb-0.5 text-[11px] font-medium ${
                      doneToday ? 'text-[#9EE838]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {lastLabel}
                  </div>
                  <div className="truncate text-[15px] font-semibold text-white">
                    {parts.title}
                  </div>
                  {parts.subtitle && (
                    <div className="truncate text-[12px] text-[var(--text-muted)]">
                      {parts.subtitle}
                    </div>
                  )}
                  <div className="num mt-1.5 flex flex-wrap items-center gap-3 text-[12px] text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <MiniDumbbellIcon />
                      {tpl.items.length} exerc.
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MiniLayersIcon />
                      {totalSets} séries
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MiniClockIcon />
                      {estMinutes} min
                    </span>
                  </div>
                </div>

                {!activeSession && (
                  <button
                    type="button"
                    data-gl-glass="circle"
                    onClick={() => onStartWorkout(tpl)}
                    title={`Iniciar ${tpl.name}`}
                    aria-label={`Iniciar ${tpl.name}`}
                    className="liquid-circle flex h-[46px] w-[46px] shrink-0 items-center justify-center text-white"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                      className="h-4 w-4 translate-x-[1px]"
                    >
                      <path d="M8 5.5v13l10-6.5-10-6.5z" />
                    </svg>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={Boolean(previewTarget)}
        title={previewTarget?.name ?? 'Detalhes do treino'}
        onClose={() => setPreviewTarget(null)}
      >
        {previewTarget && (
          <div className="flex flex-col gap-3.5">
            <p className="m-0 text-xs text-[var(--text-muted)]">
              Plano gerenciado pela planilha (Ajustes → Puxar plano).
            </p>

            <div className="flex flex-col gap-2">
              {previewTarget.items.map((item, idx) => {
                const ex = exerciseMap.get(item.exerciseId);
                const prescription = resolveExercisePrescription(ex, item);
                const extraEntries = Object.entries(prescription.extraFields);
                const metaParts = [
                  `${item.targetSets} ${item.targetSets === 1 ? 'série' : 'séries'}`,
                  prescription.targetRepRange
                    ? `${prescription.targetRepRange} reps`
                    : null,
                  prescription.restSec > 0
                    ? formatDurationMmSs(prescription.restSec)
                    : null,
                  prescription.targetRir ? `RIR ${prescription.targetRir}` : null,
                  prescription.technique !== 'normal'
                    ? prescription.techniqueLabel
                    : null,
                ].filter(Boolean);

                return (
                  <div
                    key={`${item.exerciseId}-${idx}`}
                    className="flex flex-col gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] p-3"
                  >
                    <div className="text-sm font-semibold text-white">
                      {idx + 1}. {ex?.name ?? 'Exercício'}
                    </div>
                    <div className="num text-xs text-[var(--text-secondary)]">
                      {metaParts.join(' · ')}
                    </div>
                    {(prescription.workoutNotes || prescription.executionNotes) && (
                      <p className="m-0 text-[11px] leading-snug text-[var(--text-muted)]">
                        {prescription.workoutNotes ?? prescription.executionNotes}
                      </p>
                    )}
                    {extraEntries.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {extraEntries.map(([k, v]) => (
                          <span
                            key={k}
                            className="rounded-lg border border-white/10 bg-black/25 px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                          >
                            <strong className="text-white">{k}:</strong> {v}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {!activeSession && (
              <button
                type="button"
                data-gl-glass="pill"
                onClick={() => {
                  const target = previewTarget;
                  setPreviewTarget(null);
                  onStartWorkout(target);
                }}
                className="liquid-pill min-h-[50px] w-full text-sm font-semibold text-white"
              >
                Iniciar Treino
              </button>
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
