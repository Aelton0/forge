import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BottomSheet } from '../components/BottomSheet';
import {
  archiveExercise,
  createExercise,
  db,
  updateExercise,
} from '../db/database';
import {
  formatDecimalPtBr,
  formatDurationMmSs,
  parseDecimalPtBr,
} from '../domain/format';
import type { Exercise, SetLog } from '../domain/types';

const LOAD_STEP_PRESETS = [1, 1.25, 2, 2.5, 5];
const REST_PRESETS = [60, 90, 120, 180];

interface ExercisesPageProps {
  onOpenHistory: (exerciseId: number) => void;
}

export function ExercisesPage({ onOpenHistory }: ExercisesPageProps) {
  const exercises = useLiveQuery(
    () => db.exercises.filter((e) => !e.archived).toArray(),
    [],
    [] as Exercise[]
  );
  const allLogs = useLiveQuery(() => db.setLogs.toArray(), [], [] as SetLog[]);

  const [search, setSearch] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [stepInput, setStepInput] = useState('2,5');
  const [restSec, setRestSec] = useState(90);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Exercise | null>(null);

  const prByExercise = useMemo(() => {
    const map = new Map<number, number>();
    for (const log of allLogs) {
      if (log.undoneAt || !log.loadKg) continue;
      const cur = map.get(log.exerciseId) ?? 0;
      if (log.loadKg > cur) {
        map.set(log.exerciseId, log.loadKg);
      }
    }
    return map;
  }, [allLogs]);

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return exercises;
    return exercises.filter((e) => e.name.toLowerCase().includes(q));
  }, [exercises, search]);

  function openNew() {
    setEditingId(null);
    setName('');
    setStepInput('2,5');
    setRestSec(90);
    setErrorMsg(null);
    setSheetOpen(true);
  }

  function openEdit(ex: Exercise) {
    setEditingId(ex.id ?? null);
    setName(ex.name);
    setStepInput(formatDecimalPtBr(ex.defaultLoadStepKg));
    setRestSec(ex.defaultRestSec);
    setErrorMsg(null);
    setSheetOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg('Informe o nome do exercício.');
      return;
    }
    const parsedStep = parseDecimalPtBr(stepInput);
    if (parsedStep === null || parsedStep <= 0) {
      setErrorMsg('Informe um incremento válido maior que zero.');
      return;
    }

    if (editingId !== null) {
      await updateExercise(editingId, {
        name: trimmed,
        defaultLoadStepKg: parsedStep,
        defaultRestSec: restSec,
      });
    } else {
      await createExercise({
        name: trimmed,
        defaultLoadStepKg: parsedStep,
        defaultRestSec: restSec,
      });
    }
    setSheetOpen(false);
    setEditingId(null);
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between">
        <h1 className="text-[19px] font-bold tracking-[-0.02em] text-white">
          Exercícios
        </h1>
        <button
          type="button"
          data-gl-glass="circle"
          onClick={openNew}
          aria-label="Novo exercício"
          title="Novo exercício"
          className="liquid-circle flex h-[46px] w-[46px] items-center justify-center text-white"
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
        </button>
      </div>

      <div
        data-gl-glass="frosted"
        className="frosted-tile flex min-h-[46px] items-center gap-2.5 rounded-full px-4"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar exercício..."
          className="w-full bg-transparent text-sm text-white outline-none placeholder:text-[var(--text-subtle)]"
        />
      </div>

      {filteredExercises.length === 0 ? (
        <div
          data-gl-glass="card"
          className="frosted-card p-4 text-sm text-[var(--text-muted)]"
        >
          {exercises.length === 0
            ? 'Nenhum exercício cadastrado ainda. Toque no + acima para começar.'
            : 'Nenhum exercício encontrado para esta busca.'}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredExercises.map((ex) => {
            const prKg = ex.id !== undefined ? prByExercise.get(ex.id) : undefined;
            return (
              <div
                key={ex.id}
                data-gl-glass="card"
                className="frosted-card flex items-center gap-3 px-4 py-3.5"
              >
                <div
                  onClick={() => openEdit(ex)}
                  className="min-w-0 flex-1 cursor-pointer"
                >
                  <div className="num text-[11px] text-[var(--text-muted)]">
                    Incremento {formatDecimalPtBr(ex.defaultLoadStepKg)} kg ·
                    Descanso {formatDurationMmSs(ex.defaultRestSec)}
                  </div>
                  <div className="mt-0.5 truncate text-[15px] font-semibold text-white">
                    {ex.name}
                  </div>
                  {prKg !== undefined && (
                    <div className="num mt-1 text-[12px] font-semibold text-[var(--text-secondary)]">
                      PR {formatDecimalPtBr(prKg)} kg
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  data-gl-glass="circle"
                  onClick={() => ex.id && onOpenHistory(ex.id)}
                  aria-label={`Ver histórico de ${ex.name}`}
                  title="Histórico"
                  className="liquid-circle flex h-[46px] w-[46px] shrink-0 items-center justify-center text-white"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4"
                  >
                    <path d="M7 17L17 7M8 7h9v9" />
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={sheetOpen}
        title={editingId !== null ? 'Editar exercício' : 'Novo exercício'}
        onClose={() => setSheetOpen(false)}
      >
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Nome do exercício
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Agachamento Livre"
              className="min-h-[48px] rounded-2xl border border-white/15 bg-white/[0.05] px-4 text-base text-white outline-none placeholder:text-white/35 focus:border-white/35"
            />
          </label>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Incremento padrão (kg)
            </span>
            <div className="flex flex-wrap gap-2">
              {LOAD_STEP_PRESETS.map((preset) => {
                const label = formatDecimalPtBr(preset);
                const active = stepInput === label;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setStepInput(label)}
                    className={`num min-h-[42px] rounded-full border px-3.5 text-xs font-semibold ${
                      active
                        ? 'border-white/40 bg-white/15 text-white'
                        : 'border-white/15 bg-white/[0.05] text-white/75'
                    }`}
                  >
                    {label} kg
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              inputMode="decimal"
              value={stepInput}
              onChange={(e) => setStepInput(e.target.value)}
              placeholder="2,5"
              className="num min-h-[48px] rounded-2xl border border-white/15 bg-white/[0.05] px-4 text-base text-white outline-none focus:border-white/35"
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Descanso padrão
            </span>
            <div className="grid grid-cols-4 gap-2">
              {REST_PRESETS.map((sec) => {
                const active = restSec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setRestSec(sec)}
                    className={`num min-h-[44px] rounded-full border text-xs font-semibold ${
                      active
                        ? 'border-white/40 bg-white/15 text-white'
                        : 'border-white/15 bg-white/[0.05] text-white/75'
                    }`}
                  >
                    {formatDurationMmSs(sec)}
                  </button>
                );
              })}
            </div>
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
              Salvar exercício
            </button>

            {editingId !== null && (
              <button
                type="button"
                onClick={() => {
                  const target = exercises.find((e) => e.id === editingId);
                  if (target) {
                    setSheetOpen(false);
                    setArchiveTarget(target);
                  }
                }}
                className="min-h-[44px] w-full rounded-full text-sm font-semibold text-[var(--danger)]"
              >
                Arquivar exercício
              </button>
            )}
          </div>
        </form>
      </BottomSheet>

      <BottomSheet
        open={Boolean(archiveTarget)}
        title="Arquivar exercício"
        onClose={() => setArchiveTarget(null)}
      >
        <div className="flex flex-col gap-4">
          <p className="m-0 text-sm text-[var(--text-secondary)]">
            Deseja arquivar <strong>{archiveTarget?.name}</strong>? O histórico
            já registrado será mantido.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setArchiveTarget(null)}
              className="min-h-[48px] rounded-full border border-white/20 bg-white/[0.06] text-sm font-semibold text-white"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={async () => {
                if (archiveTarget?.id !== undefined) {
                  await archiveExercise(archiveTarget.id);
                }
                setArchiveTarget(null);
              }}
              className="min-h-[48px] rounded-full border border-[var(--danger)]/60 bg-[var(--danger)]/15 text-sm font-semibold text-[var(--danger)]"
            >
              Arquivar
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
