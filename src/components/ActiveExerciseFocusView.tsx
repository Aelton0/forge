import type { ResolvedPrescription } from '../domain/exerciseMeta';
import { formatDecimalPtBr, formatDurationMmSs } from '../domain/format';
import type { DeltaBadge } from '../domain/sessionLogic';
import type { Exercise, SetLog, WorkoutItem } from '../domain/types';
import { ExerciseDetailsCard } from './ExerciseDetailsCard';

interface ActiveExerciseFocusViewProps {
  currentItem: WorkoutItem;
  currentExercise?: Exercise;
  prescription: ResolvedPrescription;
  nextSetIndex: number;
  activeSetLogs: SetLog[];
  prevSet: SetLog | null;
  delta: DeltaBadge;
  remainingRestSec: number;
  restTotalSec: number;
  restRatio: number;
  restCompletedAlert: boolean;
  currentLoadKg: number;
  currentReps: number;
  loadText: string;
  repsText: string;
  editingLoad: boolean;
  editingReps: boolean;
  hasNextIncomplete: boolean;
  onSetLoadText: (text: string) => void;
  onSetRepsText: (text: string) => void;
  onSetEditingLoad: (editing: boolean) => void;
  onSetEditingReps: (editing: boolean) => void;
  onLoadBlur: () => void;
  onRepsBlur: () => void;
  onStepLoad: (deltaKg: number) => void;
  onStepReps: (deltaReps: number) => void;
  onAddRest: (extraSec: number) => void;
  onClearRest: () => void;
  onUndoLast: () => void;
  onEditExercise: () => void;
  onBackToOverview: () => void;
  onGoToNextIncomplete: () => void;
}

export function ActiveExerciseFocusView({
  currentItem,
  currentExercise,
  prescription,
  nextSetIndex,
  activeSetLogs,
  prevSet,
  delta,
  remainingRestSec,
  restRatio,
  restCompletedAlert,
  currentLoadKg,
  currentReps,
  loadText,
  repsText,
  editingLoad,
  editingReps,
  hasNextIncomplete,
  onSetLoadText,
  onSetRepsText,
  onSetEditingLoad,
  onSetEditingReps,
  onLoadBlur,
  onRepsBlur,
  onStepLoad,
  onStepReps,
  onAddRest,
  onClearRest,
  onUndoLast,
  onEditExercise,
  onBackToOverview,
  onGoToNextIncomplete,
}: ActiveExerciseFocusViewProps) {
  const isTargetMet = activeSetLogs.length >= currentItem.targetSets;

  return (
    <div className="flex flex-col gap-3.5">
      <div data-gl-glass="card" className="frosted-card p-[18px]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="num text-[11px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
              Série {nextSetIndex} de {currentItem.targetSets}
            </div>
            <h1 className="mt-1 text-[21px] leading-tight font-bold tracking-[-0.02em] text-white">
              {currentExercise?.name ?? 'Exercício'}
            </h1>
            <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">
              {prevSet ? (
                <>
                  Última sessão:{' '}
                  <span className="num text-[var(--text-secondary)]">
                    {formatDecimalPtBr(prevSet.loadKg ?? 0)} kg ×{' '}
                    {prevSet.reps ?? 0}
                  </span>
                </>
              ) : (
                'Sem registro anterior'
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {currentExercise && (
              <button
                type="button"
                onClick={onEditExercise}
                aria-label="Editar detalhes do exercício"
                title="Editar detalhes"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white/80 hover:text-white"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5"
                >
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </button>
            )}
            {delta.text && (
              <span className="num rounded-full border border-white/20 bg-white/[0.08] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                {delta.text}
              </span>
            )}
          </div>
        </div>

        <div className="mt-3.5">
          <ExerciseDetailsCard
            prescription={prescription}
            compact
            onEditDetails={currentExercise ? onEditExercise : undefined}
          />
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2.5 rounded-[18px] bg-black/30 px-3.5 py-3">
          <div className="flex items-center gap-2.5">
            <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="3"
              />
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray="87.96"
                strokeDashoffset={87.96 * (1 - restRatio)}
                transform="rotate(-90 18 18)"
              />
            </svg>
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {restCompletedAlert ? 'Descanso concluído' : 'Descanso'}
              </div>
              <div className="num text-[15px] font-bold text-white">
                {remainingRestSec > 0
                  ? formatDurationMmSs(remainingRestSec)
                  : `${formatDurationMmSs(prescription.restSec)} pronto`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onAddRest(30)}
              className="num min-h-[34px] rounded-full border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-white/85"
            >
              +30s
            </button>
            {(remainingRestSec > 0 || restCompletedAlert) && (
              <button
                type="button"
                onClick={onClearRest}
                className="min-h-[34px] rounded-full border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-white/85"
              >
                Pular
              </button>
            )}
          </div>
        </div>
      </div>

      {isTargetMet && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#9EE838]/30 bg-[#9EE838]/[0.08] px-4 py-3">
          <span className="text-xs font-semibold text-[#9EE838]">
            Séries alvo concluídas!
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToOverview}
              className="min-h-[32px] rounded-full border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-white"
            >
              Lista
            </button>
            {hasNextIncomplete && (
              <button
                type="button"
                onClick={onGoToNextIncomplete}
                className="min-h-[32px] rounded-full border border-[#9EE838]/40 bg-[#9EE838]/20 px-3 text-xs font-semibold text-[#9EE838]"
              >
                Próximo →
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <div
          data-gl-glass="frosted"
          className="frosted-tile flex flex-col items-center gap-2.5 px-3 py-3.5"
        >
          <span className="text-[11px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
            Carga
          </span>
          {editingLoad ? (
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              value={loadText}
              onChange={(e) => onSetLoadText(e.target.value)}
              onBlur={onLoadBlur}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onLoadBlur();
              }}
              className="num w-24 rounded-xl border border-white/30 bg-white/10 py-1 text-center text-[24px] font-bold text-white outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => onSetEditingLoad(true)}
              className="num text-[28px] leading-none font-bold tracking-[-0.02em] text-white"
            >
              {formatDecimalPtBr(currentLoadKg)}
              <span className="ml-1 text-[13px] font-medium text-[var(--text-muted)]">
                kg
              </span>
            </button>
          )}

          <div className="flex items-center gap-3.5">
            <button
              type="button"
              data-gl-glass="circle"
              onClick={() => onStepLoad(-prescription.loadStepKg)}
              aria-label="Diminuir carga"
              className="liquid-circle flex h-[52px] w-[52px] items-center justify-center text-white"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                className="h-[18px] w-[18px]"
              >
                <path d="M5 12h14" />
              </svg>
            </button>
            <button
              type="button"
              data-gl-glass="circle"
              onClick={() => onStepLoad(prescription.loadStepKg)}
              aria-label="Aumentar carga"
              className="liquid-circle flex h-[52px] w-[52px] items-center justify-center text-white"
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
        </div>

        <div
          data-gl-glass="frosted"
          className="frosted-tile flex flex-col items-center gap-2.5 px-3 py-3.5"
        >
          <span className="text-[11px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
            Repetições
          </span>
          {editingReps ? (
            <input
              type="text"
              inputMode="numeric"
              autoFocus
              value={repsText}
              onChange={(e) => onSetRepsText(e.target.value)}
              onBlur={onRepsBlur}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onRepsBlur();
              }}
              className="num w-20 rounded-xl border border-white/30 bg-white/10 py-1 text-center text-[24px] font-bold text-white outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => onSetEditingReps(true)}
              className="num text-[28px] leading-none font-bold tracking-[-0.02em] text-white"
            >
              {currentReps}
              <span className="ml-1 text-[13px] font-medium text-[var(--text-muted)]">
                reps
              </span>
            </button>
          )}

          <div className="flex items-center gap-3.5">
            <button
              type="button"
              data-gl-glass="circle"
              onClick={() => onStepReps(-1)}
              aria-label="Diminuir repetições"
              className="liquid-circle flex h-[52px] w-[52px] items-center justify-center text-white"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                className="h-[18px] w-[18px]"
              >
                <path d="M5 12h14" />
              </svg>
            </button>
            <button
              type="button"
              data-gl-glass="circle"
              onClick={() => onStepReps(1)}
              aria-label="Aumentar repetições"
              className="liquid-circle flex h-[52px] w-[52px] items-center justify-center text-white"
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
        </div>
      </div>

      <div className="mt-1 flex items-center justify-between">
        <span className="text-[13px] font-semibold text-[var(--text-muted)]">
          Séries registradas
        </span>
        {activeSetLogs.length > 0 && (
          <button
            type="button"
            onClick={onUndoLast}
            className="min-h-[34px] rounded-full border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-white/85"
          >
            Desfazer última
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2">
        {activeSetLogs.length === 0 ? (
          <div
            data-gl-glass="card"
            className="frosted-card p-3.5 text-center text-[13px] text-[var(--text-subtle)]"
          >
            Nenhuma série registrada neste exercício ainda.
          </div>
        ) : (
          activeSetLogs.map((log) => (
            <div
              key={log.id}
              data-gl-glass="card"
              className="frosted-card flex items-center justify-between px-4 py-3"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3.5 w-3.5"
                  >
                    <path d="M5 13l4 4L19 7" />
                  </svg>
                </span>
                <span className="text-[13px] font-semibold text-white">
                  Série {log.setIndex}
                </span>
              </div>
              <span className="num text-[15px] font-bold text-white">
                {formatDecimalPtBr(log.loadKg ?? 0)} kg × {log.reps ?? 0}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
