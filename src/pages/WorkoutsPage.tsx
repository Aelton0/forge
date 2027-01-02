import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BottomSheet } from '../components/BottomSheet';
import {
  MiniClockIcon,
  MiniDumbbellIcon,
  MiniLayersIcon,
} from '../components/ForgeIcons';
import {
  createWorkoutTemplate,
  db,
  deleteWorkoutTemplate,
  updateWorkoutTemplate,
} from '../db/database';
import {
  buildCurrentWeekDays,
  computeDashboardMetrics,
  formatLastPerformedLabel,
  pickSuggestedWorkout,
} from '../domain/dashboardLogic';
import {
  resolveExercisePrescription,
  TRAINING_TECHNIQUES,
  type TrainingTechnique,
} from '../domain/exerciseMeta';
import { formatDurationMmSs, splitTitleSubtitle } from '../domain/format';
import type {
  Exercise,
  Session,
  SetLog,
  WorkoutItem,
  WorkoutTemplate,
} from '../domain/types';

interface WorkoutsPageProps {
  onGoToExercises: () => void;
  activeSession?: Session;
  onStartWorkout: (tpl: WorkoutTemplate) => void;
  onResumeSession: () => void;
}

const BADGE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function WorkoutsPage({
  onGoToExercises,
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
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [items, setItems] = useState<WorkoutItem[]>([]);
  const [expandedItemIndex, setExpandedItemIndex] = useState<number | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkoutTemplate | null>(null);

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

  function openNew() {
    setEditingId(null);
    setName('');
    setItems([]);
    setExpandedItemIndex(null);
    setErrorMsg(null);
    setSheetOpen(true);
  }

  function openEdit(tpl: WorkoutTemplate) {
    setEditingId(tpl.id ?? null);
    setName(tpl.name);
    setItems(tpl.items.map((item) => ({ ...item })));
    setExpandedItemIndex(null);
    setErrorMsg(null);
    setSheetOpen(true);
  }

  function addExerciseToWorkout(exerciseId: number) {
    setItems((prev) => [...prev, { exerciseId, targetSets: 3 }]);
  }

  function updateItemSets(index: number, delta: number) {
    setItems((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? {
              ...item,
              targetSets: Math.max(1, Math.min(20, item.targetSets + delta)),
            }
          : item
      )
    );
  }

  function moveItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const [removed] = next.splice(index, 1);
      next.splice(target, 0, removed);
      return next;
    });
  }

  function updateItemPatch(index: number, patch: Partial<WorkoutItem>) {
    setItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
    setExpandedItemIndex((prev) => {
      if (prev === null) return null;
      if (prev === index) return null;
      return prev > index ? prev - 1 : prev;
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg('Informe o nome do treino.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Adicione pelo menos um exercício ao treino.');
      return;
    }

    const sanitizedItems: WorkoutItem[] = items.map((item) => ({
      ...item,
      targetRepRange: item.targetRepRange?.trim() || undefined,
      targetRir: item.targetRir?.trim() || undefined,
      notes: item.notes?.trim() || undefined,
    }));

    if (editingId !== null) {
      await updateWorkoutTemplate(editingId, {
        name: trimmed,
        items: sanitizedItems,
      });
    } else {
      await createWorkoutTemplate({ name: trimmed, items: sanitizedItems });
    }
    setSheetOpen(false);
    setEditingId(null);
  }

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
        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-white/90 hover:bg-white/10"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            className="h-3.5 w-3.5"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          <span>Novo</span>
        </button>
      </div>

      {templates.length === 0 ? (
        <div
          data-gl-glass="card"
          className="frosted-card flex flex-col gap-3 p-4 text-sm text-[var(--text-muted)]"
        >
          <p className="m-0">
            Nenhum treino montado ainda. Crie um treino acima ou cadastre seus
            exercícios primeiro.
          </p>
          {exercises.length === 0 && (
            <button
              type="button"
              data-gl-glass="pill"
              onClick={onGoToExercises}
              className="liquid-pill min-h-[48px] px-4 text-sm font-semibold text-white"
            >
              Ir para Exercícios
            </button>
          )}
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
                  onClick={() => openEdit(tpl)}
                  title="Editar treino"
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[16px] font-bold ${
                    doneToday
                      ? 'bg-[#9EE838]/15 text-[#9EE838]'
                      : 'bg-white/[0.07] text-[rgba(245,247,245,0.9)]'
                  }`}
                >
                  {badgeLetter}
                </button>

                <div
                  onClick={() => openEdit(tpl)}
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
        open={sheetOpen}
        title={editingId !== null ? 'Editar treino' : 'Novo treino'}
        onClose={() => setSheetOpen(false)}
      >
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Nome do treino
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Treino A · Peito & Tríceps"
              className="min-h-[48px] rounded-2xl border border-white/15 bg-white/[0.05] px-4 text-base text-white outline-none placeholder:text-white/35 focus:border-white/35"
            />
          </label>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Exercícios no treino ({items.length})
            </span>

            {items.length === 0 ? (
              <div className="rounded-2xl bg-white/[0.04] p-3.5 text-xs text-[var(--text-muted)]">
                Selecione abaixo os exercícios que fazem parte deste treino.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {items.map((item, index) => {
                  const ex = exerciseMap.get(item.exerciseId);
                  const prescription = resolveExercisePrescription(ex, item);
                  const isExpanded = expandedItemIndex === index;
                  const summaryParts = [
                    `${item.targetSets} ${item.targetSets === 1 ? 'série' : 'séries'}`,
                    prescription.targetRepRange
                      ? `${prescription.targetRepRange} reps`
                      : null,
                    prescription.technique !== 'normal'
                      ? prescription.techniqueLabel
                      : null,
                    item.restSec !== undefined
                      ? formatDurationMmSs(item.restSec)
                      : null,
                  ].filter(Boolean);

                  return (
                    <div
                      key={`${item.exerciseId}-${index}`}
                      className="flex flex-col gap-2.5 rounded-2xl bg-white/[0.05] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-white">
                            {ex?.name ?? 'Exercício removido'}
                          </div>
                          <div className="num truncate text-xs text-[var(--text-muted)]">
                            {summaryParts.join(' · ')}
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateItemSets(index, -1)}
                            aria-label="Diminuir séries"
                            className="h-9 w-9 rounded-full border border-white/15 bg-white/[0.06] text-sm font-semibold text-white"
                          >
                            −
                          </button>
                          <button
                            type="button"
                            onClick={() => updateItemSets(index, 1)}
                            aria-label="Aumentar séries"
                            className="h-9 w-9 rounded-full border border-white/15 bg-white/[0.06] text-sm font-semibold text-white"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItem(index, -1)}
                            disabled={index === 0}
                            aria-label="Mover para cima"
                            className="h-9 w-9 rounded-full bg-white/[0.04] text-xs text-white/75 disabled:opacity-30"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItem(index, 1)}
                            disabled={index === items.length - 1}
                            aria-label="Mover para baixo"
                            className="h-9 w-9 rounded-full bg-white/[0.04] text-xs text-white/75 disabled:opacity-30"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(index)}
                            aria-label="Remover exercício"
                            className="h-9 w-9 rounded-full text-xs font-semibold text-[var(--danger)]"
                          >
                            ✕
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-white/8 pt-2">
                        <span className="text-[11px] text-[var(--text-subtle)]">
                          {item.technique ||
                          item.targetRepRange ||
                          item.targetRir ||
                          item.restSec !== undefined ||
                          item.notes
                            ? 'Personalizado neste treino'
                            : 'Usando padrão do exercício'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedItemIndex(isExpanded ? null : index)
                          }
                          className="rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 text-[11px] font-semibold text-white/85"
                        >
                          {isExpanded ? 'Fechar detalhes' : 'Detalhes'}
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="flex flex-col gap-3 border-t border-white/10 pt-2.5">
                          <div className="flex flex-col gap-1.5">
                            <span className="text-[11px] font-medium text-[var(--text-muted)]">
                              Técnica neste treino
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateItemPatch(index, {
                                    technique: undefined,
                                  })
                                }
                                className={`min-h-[32px] rounded-full border px-2.5 text-[11px] font-semibold ${
                                  item.technique === undefined
                                    ? 'border-white/40 bg-white/15 text-white'
                                    : 'border-white/10 bg-white/[0.03] text-white/65'
                                }`}
                              >
                                Padrão
                              </button>
                              {TRAINING_TECHNIQUES.map((tech) => {
                                const active = item.technique === tech.id;
                                return (
                                  <button
                                    key={tech.id}
                                    type="button"
                                    onClick={() =>
                                      updateItemPatch(index, {
                                        technique: tech.id as TrainingTechnique,
                                      })
                                    }
                                    className={`min-h-[32px] rounded-full border px-2.5 text-[11px] font-semibold ${
                                      active
                                        ? tech.id !== 'normal'
                                          ? 'border-[#9EE838]/50 bg-[#9EE838]/15 text-[#9EE838]'
                                          : 'border-white/40 bg-white/15 text-white'
                                        : 'border-white/10 bg-white/[0.03] text-white/65'
                                    }`}
                                  >
                                    {tech.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <label className="flex flex-col gap-1 text-[11px]">
                              <span className="text-[var(--text-muted)]">
                                Reps alvo
                              </span>
                              <input
                                type="text"
                                value={item.targetRepRange ?? ''}
                                onChange={(e) =>
                                  updateItemPatch(index, {
                                    targetRepRange: e.target.value,
                                  })
                                }
                                placeholder={ex?.defaultRepRange ?? '8-12'}
                                className="num min-h-[38px] rounded-xl border border-white/15 bg-black/25 px-2.5 text-xs text-white outline-none placeholder:text-white/30"
                              />
                            </label>
                            <label className="flex flex-col gap-1 text-[11px]">
                              <span className="text-[var(--text-muted)]">
                                RIR
                              </span>
                              <input
                                type="text"
                                value={item.targetRir ?? ''}
                                onChange={(e) =>
                                  updateItemPatch(index, {
                                    targetRir: e.target.value,
                                  })
                                }
                                placeholder={ex?.defaultRir ?? '1-2'}
                                className="num min-h-[38px] rounded-xl border border-white/15 bg-black/25 px-2.5 text-xs text-white outline-none placeholder:text-white/30"
                              />
                            </label>
                            <label className="flex flex-col gap-1 text-[11px]">
                              <span className="text-[var(--text-muted)]">
                                Descanso (s)
                              </span>
                              <input
                                type="number"
                                min={0}
                                step={15}
                                value={item.restSec ?? ''}
                                onChange={(e) => {
                                  const raw = e.target.value.trim();
                                  updateItemPatch(index, {
                                    restSec:
                                      raw === ''
                                        ? undefined
                                        : Math.max(0, Number(raw)),
                                  });
                                }}
                                placeholder={String(ex?.defaultRestSec ?? 90)}
                                className="num min-h-[38px] rounded-xl border border-white/15 bg-black/25 px-2.5 text-xs text-white outline-none placeholder:text-white/30"
                              />
                            </label>
                          </div>

                          <label className="flex flex-col gap-1 text-[11px]">
                            <span className="text-[var(--text-muted)]">
                              Nota específica deste treino
                            </span>
                            <textarea
                              rows={2}
                              value={item.notes ?? ''}
                              onChange={(e) =>
                                updateItemPatch(index, {
                                  notes: e.target.value,
                                })
                              }
                              placeholder="Ex.: Última série com drop-set até a falha..."
                              className="rounded-xl border border-white/15 bg-black/25 px-3 py-2 text-xs text-white outline-none placeholder:text-white/30"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Adicionar exercício
              </span>
              {exercises.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSheetOpen(false);
                    onGoToExercises();
                  }}
                  className="text-xs font-semibold text-white underline"
                >
                  Cadastrar exercícios
                </button>
              )}
            </div>

            {exercises.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {exercises.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => ex.id && addExerciseToWorkout(ex.id)}
                    className="min-h-[40px] rounded-full border border-white/15 bg-white/[0.05] px-3.5 text-xs font-semibold text-white/85 hover:text-white"
                  >
                    + {ex.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {errorMsg && (
            <p className="m-0 text-sm font-medium text-[var(--danger)]">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              className="min-h-[50px] w-full rounded-full border border-white/30 bg-white/15 text-sm font-semibold text-white"
            >
              Salvar treino
            </button>

            {editingId !== null && (
              <button
                type="button"
                onClick={() => {
                  const target = templates.find((t) => t.id === editingId);
                  if (target) {
                    setSheetOpen(false);
                    setDeleteTarget(target);
                  }
                }}
                className="min-h-[44px] w-full rounded-full text-sm font-semibold text-[var(--danger)]"
              >
                Excluir treino
              </button>
            )}
          </div>
        </form>
      </BottomSheet>

      <BottomSheet
        open={Boolean(deleteTarget)}
        title="Excluir treino"
        onClose={() => setDeleteTarget(null)}
      >
        <div className="flex flex-col gap-4">
          <p className="m-0 text-sm text-[var(--text-secondary)]">
            Deseja excluir <strong>{deleteTarget?.name}</strong>? O histórico de
            sessões já registradas não será apagado.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="min-h-[48px] rounded-full border border-white/20 bg-white/[0.06] text-sm font-semibold text-white"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={async () => {
                if (deleteTarget?.id !== undefined) {
                  await deleteWorkoutTemplate(deleteTarget.id);
                }
                setDeleteTarget(null);
              }}
              className="min-h-[48px] rounded-full border border-[var(--danger)]/60 bg-[var(--danger)]/15 text-sm font-semibold text-[var(--danger)]"
            >
              Excluir
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
