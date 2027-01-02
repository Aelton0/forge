import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BottomSheet } from '../components/BottomSheet';
import { ExerciseDetailSheet } from '../components/ExerciseDetailSheet';
import { ExerciseFormSheet } from '../components/ExerciseFormSheet';
import { archiveExercise, db } from '../db/database';
import {
  getEquipmentLabel,
  getMuscleGroupLabel,
  getTechniqueInfo,
  MUSCLE_GROUPS,
  type MuscleGroup,
} from '../domain/exerciseMeta';
import { formatDecimalPtBr, formatDurationMmSs } from '../domain/format';
import type { Exercise, SetLog } from '../domain/types';

interface ExercisesPageProps {
  onOpenHistory: (exerciseId: number) => void;
}

export function ExercisesPage({ onOpenHistory }: ExercisesPageProps) {
  const exercises = useLiveQuery(
    () => db.exercises.filter((e) => !e.archived).toArray(),
    [],
    [] as Exercise[],
  );
  const allLogs = useLiveQuery(() => db.setLogs.toArray(), [], [] as SetLog[]);

  const [search, setSearch] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | 'all'>(
    'all',
  );
  const [formOpen, setFormOpen] = useState(false);
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null);
  const [detailTarget, setDetailTarget] = useState<Exercise | null>(null);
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

  const availableMuscleGroups = useMemo(() => {
    const present = new Set<MuscleGroup>();
    for (const ex of exercises) {
      if (ex.muscleGroup) present.add(ex.muscleGroup);
    }
    return MUSCLE_GROUPS.filter((group) => present.has(group.id));
  }, [exercises]);

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter((e) => {
      if (selectedMuscle !== 'all' && e.muscleGroup !== selectedMuscle) {
        return false;
      }
      if (!q) return true;
      const muscleLabel =
        getMuscleGroupLabel(e.muscleGroup)?.toLowerCase() ?? '';
      return (
        e.name.toLowerCase().includes(q) || muscleLabel.includes(q)
      );
    });
  }, [exercises, search, selectedMuscle]);

  function openNew() {
    setEditingExercise(null);
    setFormOpen(true);
  }

  function openEdit(ex: Exercise) {
    setEditingExercise(ex);
    setFormOpen(true);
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
          placeholder="Buscar exercício ou agrupamento..."
          className="w-full bg-transparent text-sm text-white outline-none placeholder:text-[var(--text-subtle)]"
        />
      </div>

      {availableMuscleGroups.length > 0 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedMuscle('all')}
            className={`min-h-[36px] shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
              selectedMuscle === 'all'
                ? 'border-white/30 bg-white/15 text-white'
                : 'border-white/10 bg-white/[0.04] text-[var(--text-muted)]'
            }`}
          >
            Todos
          </button>
          {availableMuscleGroups.map((group) => {
            const active = selectedMuscle === group.id;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => setSelectedMuscle(group.id)}
                className={`min-h-[36px] shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-white/30 bg-white/15 text-white'
                    : 'border-white/10 bg-white/[0.04] text-[var(--text-muted)]'
                }`}
              >
                {group.label}
              </button>
            );
          })}
        </div>
      )}

      {filteredExercises.length === 0 ? (
        <div
          data-gl-glass="card"
          className="frosted-card p-4 text-sm text-[var(--text-muted)]"
        >
          {exercises.length === 0
            ? 'Nenhum exercício cadastrado ainda. Toque no + acima para começar.'
            : 'Nenhum exercício encontrado para este filtro.'}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredExercises.map((ex) => {
            const prKg =
              ex.id !== undefined ? prByExercise.get(ex.id) : undefined;
            const muscleLabel = getMuscleGroupLabel(ex.muscleGroup);
            const equipmentLabel = getEquipmentLabel(ex.equipment);
            const technique = ex.defaultTechnique ?? 'normal';
            const techniqueInfo = getTechniqueInfo(technique);

            return (
              <div
                key={ex.id}
                data-gl-glass="card"
                className="frosted-card flex items-center gap-3 px-4 py-3.5"
              >
                <div
                  onClick={() => setDetailTarget(ex)}
                  className="min-w-0 flex-1 cursor-pointer"
                >
                  {(muscleLabel ||
                    equipmentLabel ||
                    technique !== 'normal') && (
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      {muscleLabel && (
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white">
                          {muscleLabel}
                        </span>
                      )}
                      {equipmentLabel && (
                        <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                          {equipmentLabel}
                        </span>
                      )}
                      {technique !== 'normal' && (
                        <span className="rounded-full border border-[#9EE838]/30 bg-[#9EE838]/12 px-2 py-0.5 text-[10px] font-semibold text-[#9EE838]">
                          {techniqueInfo.label}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="truncate text-[15px] font-semibold text-white">
                    {ex.name}
                  </div>

                  <div className="num mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--text-muted)]">
                    <span>
                      +{formatDecimalPtBr(ex.defaultLoadStepKg)} kg ·{' '}
                      {formatDurationMmSs(ex.defaultRestSec)}
                    </span>
                    {ex.defaultRepRange && (
                      <span>· {ex.defaultRepRange} reps</span>
                    )}
                    {prKg !== undefined && (
                      <span className="font-semibold text-[var(--text-secondary)]">
                        · PR {formatDecimalPtBr(prKg)} kg
                      </span>
                    )}
                  </div>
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

      <ExerciseDetailSheet
        open={Boolean(detailTarget)}
        exercise={detailTarget}
        prKg={
          detailTarget?.id !== undefined
            ? prByExercise.get(detailTarget.id)
            : undefined
        }
        onClose={() => setDetailTarget(null)}
        onEdit={(ex) => openEdit(ex)}
        onOpenHistory={onOpenHistory}
      />

      <ExerciseFormSheet
        open={formOpen}
        exercise={editingExercise}
        onClose={() => {
          setFormOpen(false);
          setEditingExercise(null);
        }}
        onRequestArchive={(ex) => setArchiveTarget(ex)}
      />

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
