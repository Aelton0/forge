import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BottomSheet } from '../components/BottomSheet';
import {
  AdherenceFillIcon,
  MiniClockIcon,
  MiniDumbbellIcon,
  MiniLayersIcon,
  SetsFillIcon,
  TrophyFillIcon,
} from '../components/ForgeIcons';
import { HeroProgressRing } from '../components/HeroProgressRing';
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
} from '../domain/dashboardLogic';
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
    setErrorMsg(null);
    setSheetOpen(true);
  }

  function openEdit(tpl: WorkoutTemplate) {
    setEditingId(tpl.id ?? null);
    setName(tpl.name);
    setItems(tpl.items.map((item) => ({ ...item })));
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

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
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

    if (editingId !== null) {
      await updateWorkoutTemplate(editingId, { name: trimmed, items });
    } else {
      await createWorkoutTemplate({ name: trimmed, items });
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

  return (
    <div className="flex flex-col">
      <div className="-mx-1.5 mb-3 grid grid-cols-7 items-center justify-items-center gap-1">
        {weekDays.map((d) => {
          const active = activeDayKey === d.key;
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
                  backgroundColor: active ? '#ffffff' : 'transparent',
                  boxShadow: active ? '0 0 8px rgba(255,255,255,0.95)' : 'none',
                }}
              />
            </button>
          );
        })}
      </div>

      <div className="mt-1 mb-[18px] grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
        <div className="text-center">
          <div className="num text-[19px] font-semibold text-white">
            {metrics.weeklyVolumeLabel}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Volume
          </div>
        </div>

        <HeroProgressRing
          completed={metrics.weeklyWorkouts}
          target={metrics.weeklyWorkoutTarget}
          label="Treinos na semana"
        />

        <div className="text-center">
          <div className="num text-[19px] font-semibold text-white">
            {metrics.streakDays} d
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Sequência
          </div>
        </div>
      </div>

      <div className="mb-3.5 grid grid-cols-3 gap-2.5">
        <div
          data-gl-glass="frosted"
          className="frosted-tile flex min-h-[148px] flex-col items-center justify-between gap-2.5 px-3 pt-[22px] pb-5 text-center"
        >
          <SetsFillIcon />
          <div className="text-[15px] font-medium text-white">Séries</div>
          <div className="h-[5px] w-full overflow-hidden rounded-full bg-[var(--track-empty)]">
            <span
              className="block h-full rounded-full bg-white"
              style={{ width: `${setsProgressPct}%` }}
            />
          </div>
          <div className="num text-[13px] text-[var(--text-secondary)]">
            {metrics.weeklySets} / {metrics.weeklySetsTarget}
          </div>
        </div>

        <div
          data-gl-glass="frosted"
          className="frosted-tile flex min-h-[148px] flex-col items-center justify-between gap-2.5 px-3 pt-[22px] pb-5 text-center"
        >
          <AdherenceFillIcon />
          <div className="text-[15px] font-medium text-white">Aderência</div>
          <div className="h-[5px] w-full overflow-hidden rounded-full bg-[var(--track-empty)]">
            <span
              className="block h-full rounded-full bg-white"
              style={{ width: `${metrics.adherencePct}%` }}
            />
          </div>
          <div className="num text-[13px] text-[var(--text-secondary)]">
            {metrics.adherencePct}%
          </div>
        </div>

        <div
          data-gl-glass="frosted"
          className="frosted-tile flex min-h-[148px] flex-col items-center justify-between gap-2.5 px-3 pt-[22px] pb-5 text-center"
        >
          <TrophyFillIcon />
          <div className="text-[15px] font-medium text-white">PRs no mês</div>
          <div className="h-[5px] w-full overflow-hidden rounded-full bg-[var(--track-empty)]">
            <span
              className="block h-full rounded-full bg-white"
              style={{ width: `${prsProgressPct}%` }}
            />
          </div>
          <div className="num text-[13px] text-[var(--text-secondary)]">
            {metrics.monthlyPrCount}{' '}
            {metrics.monthlyPrCount === 1 ? 'recorde' : 'recordes'}
          </div>
        </div>
      </div>

      {activeSession ? (
        <div className="mb-[22px] flex flex-col gap-2.5">
          <button
            type="button"
            data-gl-glass="pill"
            onClick={onResumeSession}
            className="liquid-pill flex min-h-[50px] w-full items-center justify-center gap-2 px-5 text-[14px] font-semibold text-white"
          >
            <span>Retomar treino · {activeSession.name}</span>
          </button>
          <button
            type="button"
            data-gl-glass="pill"
            onClick={openNew}
            className="liquid-pill flex min-h-[50px] w-full items-center justify-center gap-2 px-5 text-[14px] font-semibold text-white"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="h-[18px] w-[18px]"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>Novo Treino</span>
          </button>
        </div>
      ) : (
        <div className="mb-[22px]">
          <button
            type="button"
            data-gl-glass="pill"
            onClick={openNew}
            className="liquid-pill flex min-h-[50px] w-full items-center justify-center gap-2 px-5 text-[14px] font-semibold text-white"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="h-[18px] w-[18px]"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>Novo Treino</span>
          </button>
        </div>
      )}

      <h2 className="mb-3 text-[19px] font-bold tracking-[-0.02em] text-white">
        Seus Treinos
      </h2>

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
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-[16px] font-bold text-[rgba(245,247,245,0.9)]"
                >
                  {badgeLetter}
                </button>

                <div
                  onClick={() => openEdit(tpl)}
                  className="min-w-0 flex-1 cursor-pointer"
                >
                  <div className="mb-0.5 text-[11px] text-[var(--text-muted)]">
                    {lastLabel}
                  </div>
                  <div className="truncate text-[15px] font-semibold text-white">
                    {tpl.name}
                  </div>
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
                  return (
                    <div
                      key={`${item.exerciseId}-${index}`}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-white/[0.05] p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">
                          {ex?.name ?? 'Exercício removido'}
                        </div>
                        <div className="num text-xs text-[var(--text-muted)]">
                          {item.targetSets} séries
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
