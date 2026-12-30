import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BottomSheet } from '../components/BottomSheet';
import { LiquidGlassBackdrop } from '../components/LiquidGlassBackdrop';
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
    [session.templateId]
  );

  const allExercises = useLiveQuery(
    () => db.exercises.toArray(),
    [],
    [] as Exercise[]
  );
  const sessionLogs = useLiveQuery(
    () => db.setLogs.where('sessionId').equals(sessionId).toArray(),
    [sessionId],
    [] as SetLog[]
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
    Math.max(0, items.length - 1)
  );
  const currentItem = items[activeIdx];
  const currentExercise = currentItem
    ? exerciseMap.get(currentItem.exerciseId)
    : undefined;

  const activeSetLogs = useMemo(
    () =>
      sessionLogs
        .filter(
          (log) =>
            currentItem &&
            log.exerciseId === currentItem.exerciseId &&
            !log.undoneAt
        )
        .sort((a, b) => a.setIndex - b.setIndex),
    [sessionLogs, currentItem]
  );

  const allActiveLogsCount = useMemo(
    () => sessionLogs.filter((log) => !log.undoneAt).length,
    [sessionLogs]
  );

  const nextSetIndex = activeSetLogs.length + 1;
  const loadStep = currentExercise?.defaultLoadStepKg ?? 2.5;
  const restSec =
    currentItem?.restSec ?? currentExercise?.defaultRestSec ?? 90;

  const [loadText, setLoadText] = useState<string>(() =>
    formatDecimalPtBr(session.draftLoadKg ?? 0)
  );
  const [repsText, setRepsText] = useState<string>(() =>
    String(session.draftReps ?? currentItem?.targetReps ?? 8)
  );
  const [editingLoad, setEditingLoad] = useState(false);
  const [editingReps, setEditingReps] = useState(false);
  const [prevSet, setPrevSet] = useState<SetLog | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [restCompletedAlert, setRestCompletedAlert] = useState(false);
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);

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
      nextSetIndex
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
    Math.round(parseDecimalPtBr(repsText) ?? session.draftReps ?? 8)
  );

  const remainingRestSec = computeRemainingRestSec(
    session.restEndsAt ?? null,
    nowMs
  );
  const restTotalSec = session.restDurationSec ?? restSec;
  const restRatio =
    restTotalSec > 0 && remainingRestSec > 0
      ? Math.min(1, remainingRestSec / restTotalSec)
      : 0;

  const prevLoadKg = prevSet?.loadKg ?? null;
  const delta = formatDeltaKg(currentLoadKg, prevLoadKg);

  const persistDraft = (nextLoad: number, nextReps: number) => {
    void updateSessionDraft(sessionId, {
      draftLoadKg: nextLoad,
      draftReps: nextReps,
    });
  };

  const handleStepLoad = (deltaKg: number) => {
    const next = Math.max(
      0,
      Math.round((currentLoadKg + deltaKg) * 100) / 100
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

    const existingForTarget = sessionLogs.filter(
      (l) => l.exerciseId === targetItem.exerciseId && !l.undoneAt
    );
    const targetNextSet = existingForTarget.length + 1;
    const lastInSession = existingForTarget[existingForTarget.length - 1];

    let nextLoad = lastInSession?.loadKg;
    let nextReps = lastInSession?.reps;

    if (nextLoad === undefined || nextReps === undefined) {
      const prev = await getPreviousExerciseSet(
        targetItem.exerciseId,
        sessionId,
        targetNextSet
      );
      nextLoad = prev?.loadKg ?? 0;
      nextReps = prev?.reps ?? targetItem.targetReps ?? 8;
    }

    setLoadText(formatDecimalPtBr(nextLoad));
    setRepsText(String(nextReps));
    await updateSessionDraft(sessionId, {
      activeExerciseIndex: index,
      draftLoadKg: nextLoad,
      draftReps: nextReps,
    });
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
      restSec,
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
      Math.ceil((nextEndsAt - Date.now()) / 1000)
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
      style={{ backgroundColor: 'var(--bg-obsidian)', color: 'var(--text-primary)' }}
    >
      <LiquidGlassBackdrop
        containerRef={containerRef}
        refreshKey={`${activeIdx}-${activeSetLogs.length}-${confirmFinishOpen}`}
      />

      <div className="relative z-[2] flex flex-1 flex-col gap-3.5 px-[18px] pt-[max(16px,env(safe-area-inset-top))] pb-28">
        <header className="flex items-center justify-between gap-2">
          <button
            type="button"
            data-gl-glass="circle"
            onClick={onExitView}
            aria-label="Voltar"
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
          </div>

          <button
            type="button"
            onClick={() => setConfirmFinishOpen(true)}
            className="min-h-[40px] rounded-full border border-white/20 bg-white/[0.08] px-4 text-xs font-semibold text-white"
          >
            Finalizar
          </button>
        </header>

        <div className="truncate text-xs font-medium text-[var(--text-muted)]">
          {session.name}
        </div>

        {items.length > 0 && (
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {items.map((item, idx) => {
              const ex = exerciseMap.get(item.exerciseId);
              const isSelected = idx === activeIdx;
              const doneCount = sessionLogs.filter(
                (l) => l.exerciseId === item.exerciseId && !l.undoneAt
              ).length;
              return (
                <button
                  key={`${item.exerciseId}-${idx}`}
                  type="button"
                  onClick={() => void handleSelectExercise(idx)}
                  className={`min-h-[38px] shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'border-white/30 bg-white/15 text-white'
                      : 'border-white/10 bg-white/[0.04] text-[var(--text-muted)]'
                  }`}
                >
                  {ex?.name ?? 'Exercício'}
                  {doneCount > 0 && (
                    <span className="num ml-1.5 opacity-80">({doneCount})</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {currentItem ? (
          <>
            <div data-gl-glass="card" className="frosted-card p-[18px]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="num text-[11px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
                    Série {nextSetIndex} de {currentItem.targetSets}
                  </div>
                  <h1 className="mt-1 truncate text-[21px] font-bold tracking-[-0.02em] text-white">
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

                {delta.text && (
                  <span className="num shrink-0 rounded-full border border-white/20 bg-white/[0.08] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                    {delta.text}
                  </span>
                )}
              </div>

              <div className="mt-3.5 flex items-center justify-between gap-2.5 rounded-[18px] bg-black/30 px-3.5 py-3">
                <div className="flex items-center gap-2.5">
                  <svg
                    width="34"
                    height="34"
                    viewBox="0 0 36 36"
                    aria-hidden="true"
                  >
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
                        : `${formatDurationMmSs(restSec)} pronto`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAddRest(30)}
                    className="num min-h-[34px] rounded-full border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-white/85"
                  >
                    +30s
                  </button>
                  {(remainingRestSec > 0 || restCompletedAlert) && (
                    <button
                      type="button"
                      onClick={handleClearRest}
                      className="min-h-[34px] rounded-full border border-white/15 bg-white/[0.06] px-3 text-xs font-semibold text-white/85"
                    >
                      Pular
                    </button>
                  )}
                </div>
              </div>
            </div>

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
                    onChange={(e) => setLoadText(e.target.value)}
                    onBlur={handleLoadBlur}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleLoadBlur();
                    }}
                    className="num w-24 rounded-xl border border-white/30 bg-white/10 py-1 text-center text-[24px] font-bold text-white outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingLoad(true)}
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
                    onClick={() => handleStepLoad(-loadStep)}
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
                    onClick={() => handleStepLoad(loadStep)}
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
                    onChange={(e) => setRepsText(e.target.value)}
                    onBlur={handleRepsBlur}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRepsBlur();
                    }}
                    className="num w-20 rounded-xl border border-white/30 bg-white/10 py-1 text-center text-[24px] font-bold text-white outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingReps(true)}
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
                    onClick={() => handleStepReps(-1)}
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
                    onClick={() => handleStepReps(1)}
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
                  onClick={() => void handleUndoLast()}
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
          </>
        ) : (
          <div
            data-gl-glass="card"
            className="frosted-card p-4 text-sm text-[var(--text-muted)]"
          >
            Este treino não possui exercícios vinculados.
          </div>
        )}
      </div>

      {currentItem && (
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
