import { resolveExercisePrescription } from '../domain/exerciseMeta';
import { formatDecimalPtBr, formatDurationMmSs } from '../domain/format';
import type { Exercise, SetLog, WorkoutItem } from '../domain/types';

interface WorkoutOverviewListProps {
  sessionName: string;
  items: WorkoutItem[];
  exerciseMap: Map<number, Exercise>;
  sessionLogs: SetLog[];
  activeIdx: number;
  remainingRestSec: number;
  restCompletedAlert: boolean;
  onClearRest: () => void;
  onSelectExercise: (index: number) => void;
}

export function WorkoutOverviewList({
  sessionName,
  items,
  exerciseMap,
  sessionLogs,
  activeIdx,
  remainingRestSec,
  restCompletedAlert,
  onClearRest,
  onSelectExercise,
}: WorkoutOverviewListProps) {
  const totalTargetSets = items.reduce((acc, item) => acc + item.targetSets, 0);
  const totalDoneSets = sessionLogs.filter((log) => !log.undoneAt).length;
  const completedExercisesCount = items.filter((item) => {
    const done = sessionLogs.filter(
      (log) => log.exerciseId === item.exerciseId && !log.undoneAt,
    ).length;
    return done >= item.targetSets;
  }).length;
  const progressPct =
    totalTargetSets > 0
      ? Math.min(100, Math.round((totalDoneSets / totalTargetSets) * 100))
      : 0;

  return (
    <div className="flex flex-col gap-3">
      <div data-gl-glass="card" className="frosted-card p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold tracking-[0.06em] text-[var(--text-muted)] uppercase">
            Progresso do treino
          </span>
          <span className="num text-xs font-semibold text-white">
            {completedExercisesCount}/{items.length} exerc. · {totalDoneSets}/
            {totalTargetSets} séries
          </span>
        </div>
        <h1 className="mt-1 truncate text-[20px] font-bold tracking-[-0.02em] text-white">
          {sessionName}
        </h1>
        <div className="mt-3 h-[5px] w-full overflow-hidden rounded-full bg-[var(--track-empty)]">
          <span
            className="block h-full rounded-full transition-[width,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              width: `${progressPct}%`,
              backgroundColor: progressPct >= 100 ? '#9EE838' : '#ffffff',
            }}
          />
        </div>
      </div>

      {(remainingRestSec > 0 || restCompletedAlert) && (
        <div
          data-gl-glass="frosted"
          className="frosted-tile flex items-center justify-between gap-3 px-4 py-3"
        >
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {restCompletedAlert ? 'Descanso concluído' : 'Descanso ativo'}
            </div>
            <div className="num text-sm font-bold text-white">
              {remainingRestSec > 0
                ? formatDurationMmSs(remainingRestSec)
                : 'Pronto para a próxima série'}
            </div>
          </div>
          <button
            type="button"
            onClick={onClearRest}
            className="min-h-[34px] rounded-full border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-white/85"
          >
            Pular
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div
          data-gl-glass="card"
          className="frosted-card p-4 text-sm text-[var(--text-muted)]"
        >
          Este treino não possui exercícios vinculados.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {items.map((item, idx) => {
            const ex = exerciseMap.get(item.exerciseId);
            const prescription = resolveExercisePrescription(ex, item);
            const logsForItem = sessionLogs
              .filter(
                (log) => log.exerciseId === item.exerciseId && !log.undoneAt,
              )
              .sort((a, b) => a.setIndex - b.setIndex);
            const doneCount = logsForItem.length;
            const isComplete = doneCount >= item.targetSets;
            const isCurrent = idx === activeIdx;
            const lastLog = logsForItem[logsForItem.length - 1];

            return (
              <button
                key={`${item.exerciseId}-${idx}`}
                type="button"
                data-gl-glass="card"
                onClick={() => onSelectExercise(idx)}
                className="frosted-card flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-transform active:scale-[0.99]"
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    isComplete
                      ? 'bg-[#9EE838]/15 text-[#9EE838]'
                      : isCurrent
                        ? 'border border-white/30 bg-white/15 text-white'
                        : 'bg-white/[0.07] text-[var(--text-secondary)]'
                  }`}
                >
                  {isComplete ? (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4"
                    >
                      <path d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    <span className="num">{idx + 1}</span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  {(prescription.muscleGroupLabel ||
                    prescription.equipmentLabel ||
                    prescription.technique !== 'normal') && (
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      {prescription.muscleGroupLabel && (
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white">
                          {prescription.muscleGroupLabel}
                        </span>
                      )}
                      {prescription.equipmentLabel && (
                        <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                          {prescription.equipmentLabel}
                        </span>
                      )}
                      {prescription.technique !== 'normal' && (
                        <span className="rounded-full border border-[#9EE838]/30 bg-[#9EE838]/12 px-2 py-0.5 text-[10px] font-semibold text-[#9EE838]">
                          {prescription.techniqueLabel}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="truncate text-[15px] font-semibold text-white">
                    {ex?.name ?? 'Exercício'}
                  </div>

                  <div className="num mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-[var(--text-muted)]">
                    <span
                      className={
                        isComplete
                          ? 'font-semibold text-[#9EE838]'
                          : 'font-semibold text-[var(--text-secondary)]'
                      }
                    >
                      {doneCount}/{item.targetSets} séries
                    </span>
                    {prescription.targetRepRange && (
                      <span>· {prescription.targetRepRange} reps</span>
                    )}
                    {prescription.targetRir && (
                      <span>· RIR {prescription.targetRir}</span>
                    )}
                    {lastLog && (
                      <span className="text-[var(--text-secondary)]">
                        · {formatDecimalPtBr(lastLog.loadKg ?? 0)} kg ×{' '}
                        {lastLog.reps ?? 0}
                      </span>
                    )}
                  </div>
                </div>

                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                >
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
