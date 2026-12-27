import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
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
  buildRulerTicks,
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

  const template = useLiveQuery(
    () =>
      session.templateId
        ? db.workoutTemplates.get(session.templateId)
        : undefined,
    [session.templateId]
  );

  const allExercises = useLiveQuery(() => db.exercises.toArray(), [], [] as Exercise[]);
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

  // Sincroniza campos com o rascunho persistido quando não estão em edição ativa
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

  // Busca referência da sessão anterior para o exercício/série atual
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

  // Tick do cronômetro de descanso baseado em timestamp absoluto
  useEffect(() => {
    if (!session.restEndsAt) {
      prevRemainingRef.current = 0;
      return;
    }
    const tick = () => {
      const now = Date.now();
      setNowMs(now);
      const rem = computeRemainingRestSec(session.restEndsAt ?? null, now);
      if (prevRemainingRef.current > 0 && rem === 0) {
        setRestCompletedAlert(true);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate?.([200, 100, 200]);
        }
      }
      prevRemainingRef.current = rem;
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [session.restEndsAt]);

  const currentLoadKg = parseDecimalPtBr(loadText) ?? session.draftLoadKg ?? 0;
  const currentReps = Math.max(
    1,
    Math.round(parseDecimalPtBr(repsText) ?? session.draftReps ?? 8)
  );

  const remainingRestSec = computeRemainingRestSec(
    session.restEndsAt ?? null,
    nowMs
  );

  const prevLoadKg = prevSet?.loadKg ?? null;
  const ruler = buildRulerTicks(currentLoadKg, prevLoadKg, loadStep);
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

  const handleFinishWorkout = async () => {
    if (allActiveLogsCount === 0) {
      await abandonSession(sessionId);
    } else {
      await finishSession(sessionId);
    }
    setConfirmFinishOpen(false);
    onExitView();
  };

  const lastConfirmedForExercise =
    activeSetLogs[activeSetLogs.length - 1] ?? null;

  const setLabelNum = String(nextSetIndex).padStart(2, '0');

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: 'var(--surface)', color: 'var(--on-surface)' }}
    >
      {/* Cabeçalho da sessão */}
      <header
        className="px-4 py-3 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'var(--surface-low)',
          borderColor: 'var(--outline-var)',
        }}
      >
        <button
          type="button"
          onClick={onExitView}
          className="px-3 min-h-[48px] rounded-lg border text-sm font-semibold"
          style={{
            borderColor: 'var(--outline)',
            color: 'var(--on-surface)',
          }}
        >
          Voltar
        </button>

        <div className="min-w-0 flex-1 text-center">
          <div className="text-sm font-semibold truncate">{session.name}</div>
          {items.length > 0 && (
            <div
              className="text-xs"
              style={{ color: 'var(--on-surface-var)' }}
            >
              Exercício{' '}
              <span className="num">
                {activeIdx + 1}/{items.length}
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setConfirmFinishOpen(true)}
          className="px-3 min-h-[48px] rounded-lg border text-sm font-semibold"
          style={{
            borderColor: 'var(--outline)',
            color: 'var(--on-surface)',
          }}
        >
          Concluir
        </button>
      </header>

      {/* Seletor de exercícios do treino */}
      {items.length > 0 && (
        <div
          className="px-4 py-2 border-b flex gap-2 overflow-x-auto"
          style={{
            backgroundColor: 'var(--surface-low)',
            borderColor: 'var(--outline-var)',
          }}
        >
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
                className="px-3 min-h-[48px] rounded-lg border text-xs font-semibold shrink-0 flex items-center gap-2"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--primary-container)'
                    : 'var(--surface-card)',
                  color: isSelected
                    ? 'var(--on-primary-container)'
                    : 'var(--on-surface)',
                  borderColor: isSelected
                    ? 'var(--primary)'
                    : 'var(--outline-var)',
                }}
              >
                <span className="truncate max-w-[140px]">
                  {ex?.name ?? `Exercício ${idx + 1}`}
                </span>
                <span
                  className="num px-1.5 py-0.5 rounded"
                  style={{
                    backgroundColor: 'var(--surface-high)',
                    color: 'var(--on-surface-var)',
                  }}
                >
                  {doneCount}/{item.targetSets}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Conteúdo principal com espaço para o botão fixo inferior */}
      <main className="flex-1 px-4 py-4 pb-28 max-w-xl w-full mx-auto space-y-4">
        {/* Cronômetro de descanso */}
        {(remainingRestSec > 0 || restCompletedAlert) && (
          <section
            aria-live="polite"
            className="rounded-xl p-3 border flex items-center justify-between gap-3"
            style={{
              backgroundColor: restCompletedAlert
                ? 'var(--tertiary-container)'
                : 'var(--surface-card)',
              borderColor: restCompletedAlert
                ? 'var(--tertiary)'
                : 'var(--outline-var)',
              color: restCompletedAlert
                ? 'var(--on-tertiary-container)'
                : 'var(--on-surface)',
            }}
          >
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide">
                {restCompletedAlert ? 'Descanso concluído' : 'Descanso'}
              </div>
              <div className="num text-2xl font-semibold">
                {formatDurationMmSs(remainingRestSec)}
              </div>
            </div>
            <button
              type="button"
              onClick={handleClearRest}
              className="px-4 min-h-[48px] rounded-lg border text-sm font-semibold"
              style={{
                borderColor: 'var(--outline)',
                color: 'var(--on-surface)',
              }}
            >
              Zerar
            </button>
          </section>
        )}

        {/* Modal inline de confirmação de encerramento */}
        {confirmFinishOpen && (
          <section
            className="rounded-xl p-4 border space-y-3"
            style={{
              backgroundColor: 'var(--surface-card)',
              borderColor: 'var(--outline)',
            }}
          >
            <div className="text-sm font-semibold">
              {allActiveLogsCount === 0
                ? 'Nenhuma série registrada. Descartar treino?'
                : `Concluir treino com ${allActiveLogsCount} série(s)?`}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleFinishWorkout()}
                className="flex-1 min-h-[48px] rounded-lg border text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--surface-high)',
                  borderColor: 'var(--outline)',
                  color: 'var(--on-surface)',
                }}
              >
                {allActiveLogsCount === 0 ? 'Descartar' : 'Sim, concluir'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmFinishOpen(false)}
                className="flex-1 min-h-[48px] rounded-lg border text-sm font-semibold"
                style={{
                  borderColor: 'var(--outline-var)',
                  color: 'var(--on-surface-var)',
                }}
              >
                Continuar treino
              </button>
            </div>
          </section>
        )}

        {!currentItem ? (
          <div
            className="rounded-xl p-5 border text-sm"
            style={{
              backgroundColor: 'var(--surface-card)',
              borderColor: 'var(--outline-var)',
              color: 'var(--on-surface-var)',
            }}
          >
            Este treino não tem exercícios cadastrados.
          </div>
        ) : (
          <>
            {/* Cabeçalho do exercício e faixa de séries */}
            <section
              className="rounded-xl p-4 border space-y-3"
              style={{
                backgroundColor: 'var(--surface-card)',
                borderColor: 'var(--outline-var)',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h1 className="text-xl font-bold">
                    {currentExercise?.name ?? 'Exercício'}
                  </h1>
                  <p
                    className="text-xs mt-0.5"
                    style={{ color: 'var(--on-surface-var)' }}
                  >
                    Alvo:{' '}
                    <span className="num">
                      {currentItem.targetSets}×
                      {currentItem.targetReps ?? '—'}
                    </span>{' '}
                    · Descanso <span className="num">{restSec} s</span>
                  </p>
                </div>
                <span
                  className="text-xs font-semibold px-2.5 py-1 rounded-md border"
                  style={{
                    borderColor: 'var(--outline-var)',
                    backgroundColor: 'var(--surface-high)',
                  }}
                >
                  Série <span className="num">{setLabelNum}</span>
                </span>
              </div>

              {/* Séries já confirmadas neste exercício */}
              {activeSetLogs.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {activeSetLogs.map((log) => (
                    <span
                      key={log.id ?? log.setIndex}
                      className="text-xs px-2 py-1 rounded border"
                      style={{
                        backgroundColor: 'var(--surface-low)',
                        borderColor: 'var(--outline-var)',
                        color: 'var(--on-surface-var)',
                      }}
                    >
                      S<span className="num">{String(log.setIndex).padStart(2, '0')}</span>{' '}
                      <span className="num nowrap">
                        {formatDecimalPtBr(log.loadKg ?? 0)} kg × {log.reps ?? 0}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Régua graduada de comparação com a sessão anterior */}
            <section
              className="rounded-xl p-4 border space-y-3"
              style={{
                backgroundColor: 'var(--surface-card)',
                borderColor: 'var(--outline-var)',
              }}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span style={{ color: 'var(--on-surface-var)' }}>
                  {prevSet ? (
                    <>
                      Anterior:{' '}
                      <span className="num font-semibold" style={{ color: 'var(--on-surface)' }}>
                        {formatDecimalPtBr(prevSet.loadKg ?? 0)} kg ×{' '}
                        {prevSet.reps ?? 0}
                      </span>
                    </>
                  ) : (
                    'Sem registro anterior'
                  )}
                </span>
                <span
                  className="num font-semibold px-2 py-0.5 rounded"
                  style={{
                    backgroundColor:
                      delta.direction === 'up'
                        ? 'var(--tertiary-container)'
                        : 'var(--surface-high)',
                    color:
                      delta.direction === 'up'
                        ? 'var(--on-tertiary-container)'
                        : delta.direction === 'down'
                          ? 'var(--error)'
                          : 'var(--on-surface-var)',
                  }}
                >
                  {delta.text}
                </span>
              </div>

              {/* Régua de 5 marcas */}
              <div className="pt-2 pb-1">
                <div
                  className="relative h-6 flex items-center"
                  aria-label="Régua de comparação de carga"
                >
                  <div
                    className="w-full h-[2px]"
                    style={{ backgroundColor: 'var(--outline-var)' }}
                  />
                  {ruler.ticks.map((tick, idx) => {
                    const leftPct = (idx / (ruler.ticks.length - 1)) * 100;
                    return (
                      <div
                        key={tick.value}
                        className="absolute -translate-x-1/2 flex flex-col items-center"
                        style={{ left: `${leftPct}%` }}
                      >
                        <div
                          className="w-[2px]"
                          style={{
                            height: tick.isReference ? '16px' : '10px',
                            backgroundColor: tick.isReference
                              ? 'var(--on-surface-var)'
                              : 'var(--outline)',
                          }}
                        />
                      </div>
                    );
                  })}

                  {/* Marcador da carga atual */}
                  <div
                    className="absolute -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2"
                    style={{
                      left: `${ruler.currentPercent}%`,
                      backgroundColor: 'var(--primary)',
                      borderColor: 'var(--surface-card)',
                    }}
                  />
                </div>

                <div className="flex justify-between mt-1">
                  {ruler.ticks.map((tick) => (
                    <span
                      key={tick.value}
                      className="num text-[11px]"
                      style={{
                        color: tick.isReference
                          ? 'var(--on-surface)'
                          : 'var(--on-surface-var)',
                        fontWeight: tick.isReference ? 600 : 400,
                      }}
                    >
                      {tick.label}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            {/* Controles de carga e repetições (alvos >= 56px) */}
            <section
              className="rounded-xl p-4 border space-y-4"
              style={{
                backgroundColor: 'var(--surface-card)',
                borderColor: 'var(--outline-var)',
              }}
            >
              {/* Carga */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="forge-load-input"
                    className="font-semibold"
                    style={{ color: 'var(--on-surface-var)' }}
                  >
                    Carga (kg)
                  </label>
                  <span style={{ color: 'var(--on-surface-var)' }}>
                    Passo <span className="num">{formatDecimalPtBr(loadStep)} kg</span>
                  </span>
                </div>
                <div className="grid grid-cols-[56px_1fr_56px] gap-2 items-center">
                  <button
                    type="button"
                    aria-label="Diminuir carga"
                    onClick={() => handleStepLoad(-loadStep)}
                    className="h-[56px] w-[56px] rounded-xl border font-semibold flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--surface-high)',
                      borderColor: 'var(--outline)',
                      color: 'var(--on-surface)',
                    }}
                  >
                    <span className="num text-base">
                      −{formatDecimalPtBr(loadStep)}
                    </span>
                  </button>

                  <input
                    id="forge-load-input"
                    type="text"
                    inputMode="decimal"
                    value={loadText}
                    onFocus={() => setEditingLoad(true)}
                    onChange={(e) => setLoadText(e.target.value)}
                    onBlur={handleLoadBlur}
                    className="num h-[56px] w-full rounded-xl border text-center text-2xl font-semibold px-3"
                    style={{
                      backgroundColor: 'var(--surface-low)',
                      borderColor: 'var(--outline-var)',
                      color: 'var(--on-surface)',
                    }}
                  />

                  <button
                    type="button"
                    aria-label="Aumentar carga"
                    onClick={() => handleStepLoad(loadStep)}
                    className="h-[56px] w-[56px] rounded-xl border font-semibold flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--surface-high)',
                      borderColor: 'var(--outline)',
                      color: 'var(--on-surface)',
                    }}
                  >
                    <span className="num text-base">
                      +{formatDecimalPtBr(loadStep)}
                    </span>
                  </button>
                </div>
              </div>

              {/* Repetições */}
              <div className="space-y-1.5">
                <label
                  htmlFor="forge-reps-input"
                  className="block text-xs font-semibold"
                  style={{ color: 'var(--on-surface-var)' }}
                >
                  Repetições
                </label>
                <div className="grid grid-cols-[56px_1fr_56px] gap-2 items-center">
                  <button
                    type="button"
                    aria-label="Diminuir repetições"
                    onClick={() => handleStepReps(-1)}
                    className="h-[56px] w-[56px] rounded-xl border font-semibold flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--surface-high)',
                      borderColor: 'var(--outline)',
                      color: 'var(--on-surface)',
                    }}
                  >
                    <span className="num text-lg">−1</span>
                  </button>

                  <input
                    id="forge-reps-input"
                    type="text"
                    inputMode="numeric"
                    value={repsText}
                    onFocus={() => setEditingReps(true)}
                    onChange={(e) => setRepsText(e.target.value)}
                    onBlur={handleRepsBlur}
                    className="num h-[56px] w-full rounded-xl border text-center text-2xl font-semibold px-3"
                    style={{
                      backgroundColor: 'var(--surface-low)',
                      borderColor: 'var(--outline-var)',
                      color: 'var(--on-surface)',
                    }}
                  />

                  <button
                    type="button"
                    aria-label="Aumentar repetições"
                    onClick={() => handleStepReps(1)}
                    className="h-[56px] w-[56px] rounded-xl border font-semibold flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--surface-high)',
                      borderColor: 'var(--outline)',
                      color: 'var(--on-surface)',
                    }}
                  >
                    <span className="num text-lg">+1</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Barra de desfazer última série confirmada */}
            {lastConfirmedForExercise && (
              <section
                className="rounded-xl px-4 py-2 border flex items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--surface-low)',
                  borderColor: 'var(--outline-var)',
                }}
              >
                <div className="text-xs" style={{ color: 'var(--on-surface-var)' }}>
                  Última:{' '}
                  <span className="num font-semibold" style={{ color: 'var(--on-surface)' }}>
                    {formatDecimalPtBr(lastConfirmedForExercise.loadKg ?? 0)} kg ×{' '}
                    {lastConfirmedForExercise.reps ?? 0}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleUndoLast()}
                  className="px-4 min-h-[48px] rounded-lg border text-xs font-semibold"
                  style={{
                    borderColor: 'var(--outline)',
                    color: 'var(--on-surface)',
                  }}
                >
                  Desfazer
                </button>
              </section>
            )}
          </>
        )}
      </main>

      {/* Botão fixo inferior — ÚNICO botão preenchido em cobalto na tela */}
      {currentItem && (
        <div
          className="fixed bottom-0 inset-x-0 px-4 py-3 border-t"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--outline-var)',
          }}
        >
          <div className="max-w-xl mx-auto">
            <button
              type="button"
              onClick={() => void handleConfirmSet()}
              className="w-full min-h-[56px] rounded-xl px-4 text-base font-semibold flex items-center justify-center gap-2"
              style={{
                backgroundColor: 'var(--primary)',
                color: 'var(--on-primary)',
              }}
            >
              <span>Confirmar série</span>
              <span className="num">{setLabelNum}</span>
              <span>·</span>
              <span className="num nowrap">
                {formatDecimalPtBr(currentLoadKg)} kg × {currentReps}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
