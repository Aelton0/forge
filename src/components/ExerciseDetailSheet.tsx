import { resolveExercisePrescription } from '../domain/exerciseMeta';
import { formatDecimalPtBr, formatDurationMmSs } from '../domain/format';
import type { Exercise } from '../domain/types';
import { BottomSheet } from './BottomSheet';
import { ExerciseDetailsCard } from './ExerciseDetailsCard';

interface ExerciseDetailSheetProps {
  open: boolean;
  exercise: Exercise | null;
  prKg?: number;
  onClose: () => void;
  onOpenHistory: (exerciseId: number) => void;
}

export function ExerciseDetailSheet({
  open,
  exercise,
  prKg,
  onClose,
  onOpenHistory,
}: ExerciseDetailSheetProps) {
  if (!exercise) return null;

  const prescription = resolveExercisePrescription(exercise);

  return (
    <BottomSheet open={open} title={exercise.name} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-3">
          <div className="num text-xs text-[var(--text-muted)]">
            Incremento{' '}
            <strong className="text-white">
              {formatDecimalPtBr(exercise.defaultLoadStepKg)} kg
            </strong>{' '}
            · Descanso{' '}
            <strong className="text-white">
              {formatDurationMmSs(exercise.defaultRestSec)}
            </strong>
          </div>
          {prKg !== undefined && (
            <span className="num rounded-full border border-[#9EE838]/35 bg-[#9EE838]/12 px-2.5 py-0.5 text-xs font-semibold text-[#9EE838]">
              PR {formatDecimalPtBr(prKg)} kg
            </span>
          )}
        </div>

        <ExerciseDetailsCard prescription={prescription} />

        <p className="m-0 text-center text-[11px] text-[var(--text-muted)]">
          Detalhes sincronizados da planilha
        </p>

        {exercise.id !== undefined && (
          <button
            type="button"
            onClick={() => {
              onClose();
              if (exercise.id !== undefined) {
                onOpenHistory(exercise.id);
              }
            }}
            className="min-h-[48px] w-full rounded-full border border-white/20 bg-white/[0.08] text-sm font-semibold text-white"
          >
            Ver histórico
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
