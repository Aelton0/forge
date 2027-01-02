import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ActiveExerciseFocusView } from '../components/ActiveExerciseFocusView';
import { BottomSheet } from '../components/BottomSheet';
import { ExerciseFormSheet } from '../components/ExerciseFormSheet';
import { LiquidGlassBackdrop } from '../components/LiquidGlassBackdrop';
import { WorkoutOverviewList } from '../components/WorkoutOverviewList';
import {
  abandonSession,
  confirmSetLog,
  db,
  finishSession,
  getPreviousExerciseSet,
  undoLastSetLog,
  updateSessionDraft,
} from '../db/database';
import {
  parseInitialRepsFromRange,
  resolveExercisePrescription,
} from '../domain/exerciseMeta';
import {
  formatDecimalPtBr,
  formatDurationMmSs,
  parseDecimalPtBr,
} from '../domain/format';
import {
  computeRemainingRestSec,
  formatDeltaKg,
} from '../domain/sessionLogic';
import type { Exercise, Session, SetLog } from '../domain/types';

interface ActiveWorkoutPageProps {
  session: Session;
  onExitView: () => void;
}

export function ActiveWorkoutPage({
  session,
  onExitView,
}: ActiveWorkoutPageProps) {
  const sessionId = session.id ?? 0;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const template = useLiveQuery(
    () =>
      session.templateId
        ? db.workoutTemplates.get(session.templateId)
        : undefined,
    [session.templateId],
  );

  const allExercises = useLiveQuery(
    () => db.exercises.toArray(),
    [],
    [] as Exercise[],
  );
  const sessionLogs = useLiveQuery(
    () => db.setLogs.where('sessionId').equals(sessionId).toArray(),
    [sessionId],
    [] as SetLog[],
  );

  const exerciseMap = useMemo(() => {
    const map = new Map<number, Exercise>();
    for (const ex of allExercises) {
      if (ex.id !== undefined) map.set(ex.id, ex);
    }
    return map;
  }, [allExercises]);

  const items = template?.items ?? [];
  const activeIdx = Math.min(
    Math.max(0, session.activeExerciseIndex ?? 0),
    Math.max(0, items.length - 1),
  );
  const currentItem = items[activeIdx];
  const currentExercise = currentItem
    ? exerciseMap.get(currentItem.exerciseId)
    : undefined;

  const prescription = useMemo(
    () => resolveExercisePrescription(currentExercise, currentItem),
    [currentExercise, currentItem],
  );

  const activeSetLogs = useMemo(
    () =>
      sessionLogs
        .filter(
          (log) =>
            currentItem &&
            log.exerciseId === currentItem.exerciseId &&
            !log.undoneAt,
        )
        .sort((a, b) => a.setIndex - b.setIndex),
    [sessionLogs, currentItem],
  );

  const allActiveLogsCount = useMemo(
    () => sessionLogs.filter((log) => !log.undoneAt).length,
    [sessionLogs],
  );

  const nextSetIndex = activeSetLogs.length + 1;

  const [viewMode, setViewMode] = useState<'overview' | 'focus'>('overview');
  const [loadText, setLoadText] = useState<string>(() =>
    formatDecimalPtBr(session.draftLoadKg ?? 0),
  );
  const [repsText, setRepsText] = useState<string>(() =>
    String(
      session.draftReps ??
        parseInitialRepsFromRange(
          prescription.targetRepRange,
          currentItem?.targetReps,
        ),
    ),
  );
  const [editingLoad, setEditingLoad] = useState(false);
  const [editingReps, setEditingReps] = useState(false);
  const [prevSet, setPrevSet] = useState<SetLog | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [restCompletedAlert, setRestCompletedAlert] = useState(false);
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);
  const [editExerciseOpen, setEditExerciseOpen] = useState(false);

  const prevRemainingRef = useRef<number>(0);

  useEffect(() => {
    if (!editingLoad && session.draftLoadKg !== undefined) {
      setLoadText(formatDecimalPtBr(session.draftLoadKg));
    }
  }, [session.draftLoadKg, editingLoad]);

  useEffect(() => {
    if (!editingReps && session.draftReps !== undefined) {
      setRepsText(String(session.draftReps));
    }
  }, [session.draftReps, editingReps]);

  useEffect(() => {
    if (!currentItem) {
      setPrevSet(null);
      return;
    }
    let cancelled = false;
    void getPreviousExerciseSet(
      currentItem.exerciseId,
      sessionId,
      nextSetIndex,
    ).then((found) => {
      if (!cancelled) setPrevSet(found);
    });
    return () => {
      cancelled = true;
    };
  }, [currentItem, sessionId, nextSetIndex]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (session.restEndsAt) {
        const rem = computeRemainingRestSec(session.restEndsAt, now);
        if (prevRemainingRef.current > 0 && rem === 0) {
          setRestCompletedAlert(true);
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            navigator.vibrate?.([200, 100, 200]);
          }
        }
        prevRemainingRef.current = rem;
      } else {
        prevRemainingRef.current = 0;
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [session.restEndsAt]);

  const startedAtMs = new Date(session.startedAt).getTime();
  const elapsedSec = Number.isNaN(startedAtMs)
    ? 0
    : Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));

  const currentLoadKg = parseDecimalPtBr(loadText) ?? session.draftLoadKg ?? 0;
  const currentReps = Math.max(
    1,
    Math.round(parseDecimalPtBr(repsText) ?? session.draftReps ?? 8),
  );

  const remainingRestSec = computeRemainingRestSec(
    session.restEndsAt ?? null,
    nowMs,
  );
  const restTotalSec = session.restDurationSec ?? prescription.restSec;
  const restRatio =
    restTotalSec > 0 && remainingRestSec > 0
      ? Math.min(1, remainingRestSec / restTotalSec)
      : 0;

  const prevLoadKg = prevSet?.loadKg ?? null;
  const delta = formatDeltaKg(currentLoadKg, prevLoadKg);

  const nextIncompleteIndex = useMemo(() => {
    for (let i = 1; i <= items.length; i++) {
      const candidateIdx = (activeIdx + i) % items.length;
      if (candidateIdx === activeIdx) continue;
      const item = items[candidateIdx];
      const done = sessionLogs.filter(
        (l) => l.exerciseId === item.exerciseId && !l.undoneAt,
      ).length;
      if (done < item.targetSets) return candidateIdx;
    }
    return null;
  }, [items, activeIdx, sessionLogs]);

  const persistDraft = (nextLoad: number, nextReps: number) => {
    void updateSessionDraft(sessionId, {
      draftLoadKg: nextLoad,
      draftReps: nextReps,
    });
  };

  const handleStepLoad = (deltaKg: number) => {
    const next = Math.max(
      0,
      Math.round((currentLoadKg + deltaKg) * 100) / 100,
    );
    setLoadText(formatDecimalPtBr(next));
    persistDraft(next, currentReps);
  };

  const handleStepReps = (deltaReps: number) => {
    const next = Math.max(1, currentReps + deltaReps);
    setRepsText(String(next));
    persistDraft(currentLoadKg, next);
  };

  const handleLoadBlur = () => {
    setEditingLoad(false);
    const parsed = parseDecimalPtBr(loadText);
    const safe = parsed !== null && parsed >= 0 ? parsed : currentLoadKg;
    setLoadText(formatDecimalPtBr(safe));
    persistDraft(safe, currentReps);
  };

  const handleRepsBlur = () => {
    setEditingReps(false);
    const parsed = parseDecimalPtBr(repsText);
    const safe =
      parsed !== null && parsed >= 1 ? Math.round(parsed) : currentReps;
    setRepsText(String(safe));
    persistDraft(currentLoadKg, safe);
  };

  const handleSelectExercise = async (index: number) => {
    const targetItem = items[index];
    if (!targetItem) return;

    const targetExercise = exerciseMap.get(targetItem.exerciseId);
    const targetPrescription = resolveExercisePrescription(
      targetExercise,
      targetItem,
    );

    const existingForTarget = sessionLogs.filter(
      (l) => l.exerciseId === targetItem.exerciseId && !l.undoneAt,
    );
    const targetNextSet = existingForTarget.length + 1;
    const lastInSession = existingForTarget[existingForTarget.length - 1];

    let nextLoad = lastInSession?.loadKg;
    let nextReps = lastInSession?.reps;

    if (nextLoad === undefined || nextReps === undefined) {
      const prev = await getPreviousExerciseSet(
        targetItem.exerciseId,
        sessionId,
        targetNextSet,
      );
      nextLoad = prev?.loadKg ?? 0;
      nextReps =
        prev?.reps ??
        parseInitialRepsFromRange(
          targetPrescription.targetRepRange,
          targetItem.targetReps,
        );
    }

    setLoadText(formatDecimalPtBr(nextLoad));
    setRepsText(String(nextReps));
    setEditingLoad(false);
    setEditingReps(false);
    await updateSessionDraft(sessionId, {
      activeExerciseIndex: index,
      draftLoadKg: nextLoad,
      draftReps: nextReps,
    });
    setViewMode('focus');
  };

  const handleConfirmSet = async () => {
    if (!currentItem) return;
    setRestCompletedAlert(false);
    await confirmSetLog({
      sessionId,
      exerciseId: currentItem.exerciseId,
      setIndex: nextSetIndex,
      loadKg: currentLoadKg,
      reps: currentReps,
      restSec: prescription.restSec,
    });
  };

  const handleUndoLast = async () => {
    if (!currentItem) return;
    setRestCompletedAlert(false);
    const undone = await undoLastSetLog(sessionId, currentItem.exerciseId);
    if (undone) {
      setLoadText(formatDecimalPtBr(undone.loadKg ?? 0));
      setRepsText(String(undone.reps ?? 8));
    }
  };

  const handleClearRest = () => {
    setRestCompletedAlert(false);
    void updateSessionDraft(sessionId, {
      restEndsAt: undefined,
      restDurationSec: undefined,
    });
  };

  const handleAddRest = (extraSec: number) => {
    setRestCompletedAlert(false);
    const baseMs =
      session.restEndsAt && session.restEndsAt > Date.now()
        ? session.restEndsAt
        : Date.now();
    const nextEndsAt = baseMs + extraSec * 1000;
    const nextTotal = Math.max(
      restTotalSec,
      Math.ceil((nextEndsAt - Date.now()) / 1000),
    );
    void updateSessionDraft(sessionId, {
      restEndsAt: nextEndsAt,
      restDurationSec: nextTotal,
    });
  };

  const handleFinishWorkout = async () => {
    if (allActiveLogsCount === 0) {
      await abandonSession(sessionId);
    } else {
      await finishSession(sessionId);
    }
    setConfirmFinishOpen(false);
    onExitView();
  };

  return (
    <div
      ref={containerRef}
      className="relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col overflow-x-hidden"
      style={{
        backgroundColor: 'var(--bg-obsidian)',
        color: 'var(--text-primary)',
      }}
    >
      <LiquidGlassBackdrop
        containerRef={containerRef}
        refreshKey={`${viewMode}-${activeIdx}-${activeSetLogs.length}-${confirmFinishOpen}-${editExerciseOpen}`}
      />

      <div className="relative z-[2] flex flex-1 flex-col gap-3.5 px-[18px] pt-[max(16px,env(safe-area-inset-top))] pb-28">
        <header className="flex items-center justify-between gap-2">
          <button
            type="button"
            data-gl-glass="circle"
            onClick={() => {
              if (viewMode === 'focus') {
                setViewMode('overview');
              } else {
                onExitView();
              }
            }}
            aria-label={
              viewMode === 'focus' ? 'Voltar para lista do treino' : 'Voltar'
            }
            className="liquid-circle flex h-[46px] w-[46px] shrink-0 items-center justify-center text-white"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-[18px] w-[18px]"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>

          <div className="num inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-[13px] font-semibold text-white">
            <span className="h-[7px] w-[7px] rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]" />
            <span>{formatDurationMmSs(elapsedSec)}</span>
            {viewMode === 'focus' && items.length > 0 && (
              <span className="text-[var(--text-muted)]">
                · {activeIdx + 1}/{items.length}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setConfirmFinishOpen(true)}
            className="min-h-[40px] rounded-full border border-white/20 bg-white/[0.08] px-4 text-xs font-semibold text-white"
          >
            Finalizar
          </button>
        </header>

        {viewMode === 'overview' ? (
          <WorkoutOverviewList
            sessionName={session.name}
            items={items}
            exerciseMap={exerciseMap}
            sessionLogs={sessionLogs}
            activeIdx={activeIdx}
            remainingRestSec={remainingRestSec}
            restCompletedAlert={restCompletedAlert}
            onClearRest={handleClearRest}
            onSelectExercise={(idx) => void handleSelectExercise(idx)}
          />
        ) : currentItem ? (
          <ActiveExerciseFocusView
            currentItem={currentItem}
            currentExercise={currentExercise}
            prescription={prescription}
            nextSetIndex={nextSetIndex}
            activeSetLogs={activeSetLogs}
            prevSet={prevSet}
            delta={delta}
            remainingRestSec={remainingRestSec}
            restTotalSec={restTotalSec}
            restRatio={restRatio}
            restCompletedAlert={restCompletedAlert}
            currentLoadKg={currentLoadKg}
            currentReps={currentReps}
            loadText={loadText}
            repsText={repsText}
            editingLoad={editingLoad}
            editingReps={editingReps}
            hasNextIncomplete={nextIncompleteIndex !== null}
            onSetLoadText={setLoadText}
            onSetRepsText={setRepsText}
            onSetEditingLoad={setEditingLoad}
            onSetEditingReps={setEditingReps}
            onLoadBlur={handleLoadBlur}
            onRepsBlur={handleRepsBlur}
            onStepLoad={handleStepLoad}
            onStepReps={handleStepReps}
            onAddRest={handleAddRest}
            onClearRest={handleClearRest}
            onUndoLast={() => void handleUndoLast()}
            onEditExercise={() => setEditExerciseOpen(true)}
            onBackToOverview={() => setViewMode('overview')}
            onGoToNextIncomplete={() => {
              if (nextIncompleteIndex !== null) {
                void handleSelectExercise(nextIncompleteIndex);
              }
            }}
          />
        ) : (
          <div
            data-gl-glass="card"
            className="frosted-card p-4 text-sm text-[var(--text-muted)]"
          >
            Este treino não possui exercícios vinculados.
          </div>
        )}
      </div>

      {viewMode === 'focus' && currentItem && (
        <div className="fixed right-0 bottom-0 left-0 z-20 mx-auto max-w-[430px] px-[18px] pb-[max(20px,env(safe-area-inset-bottom))]">
          <button
            type="button"
            data-gl-glass="pill"
            onClick={() => void handleConfirmSet()}
            className="liquid-pill num flex min-h-[52px] w-full items-center justify-center px-5 text-[14px] font-semibold text-white"
          >
            Confirmar Série {nextSetIndex} · {formatDecimalPtBr(currentLoadKg)}{' '}
            kg × {currentReps}
          </button>
        </div>
      )}

      <ExerciseFormSheet
        open={editExerciseOpen}
        exercise={currentExercise ?? null}
        onClose={() => setEditExerciseOpen(false)}
      />

      <BottomSheet
        open={confirmFinishOpen}
        title={allActiveLogsCount === 0 ? 'Descartar treino' : 'Finalizar treino'}
        onClose={() => setConfirmFinishOpen(false)}
      >
        <div className="flex flex-col gap-4">
          <p className="m-0 text-sm text-[var(--text-secondary)]">
            {allActiveLogsCount === 0
              ? 'Nenhuma série foi registrada ainda. Deseja descartar esta sessão?'
              : `Você registrou ${allActiveLogsCount} ${
                  allActiveLogsCount === 1 ? 'série' : 'séries'
                }. Deseja concluir o treino agora?`}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmFinishOpen(false)}
              className="min-h-[48px] rounded-full border border-white/20 bg-white/[0.06] text-sm font-semibold text-white"
            >
              Continuar
            </button>
            <button
              type="button"
              onClick={() => void handleFinishWorkout()}
              className={`min-h-[48px] rounded-full border text-sm font-semibold ${
                allActiveLogsCount === 0
                  ? 'border-[var(--danger)]/60 bg-[var(--danger)]/15 text-[var(--danger)]'
                  : 'border-white/35 bg-white/15 text-white'
              }`}
            >
              {allActiveLogsCount === 0 ? 'Descartar' : 'Concluir'}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
