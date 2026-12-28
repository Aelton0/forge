import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { formatDecimalPtBr } from '../domain/format';
import {
  buildExerciseHistory,
  buildLoadChartModel,
  formatShortDatePtBr,
} from '../domain/historyLogic';
import type { Session, SetLog } from '../domain/types';

interface HistoryPageProps {
  initialExerciseId?: number | null;
  onGoToExercises: () => void;
}

export function HistoryPage({
  initialExerciseId,
  onGoToExercises,
}: HistoryPageProps) {
  const allExercises = useLiveQuery(
    () => db.exercises.toArray(),
    [],
  );
  const completedSessions = useLiveQuery(
    () => db.sessions.where('status').equals('completed').toArray(),
    [],
    [] as Session[],
  );
  const allLogs = useLiveQuery(() => db.setLogs.toArray(), [], [] as SetLog[]);

  const loggedExerciseIds = useMemo(() => {
    const ids = new Set<number>();
    for (const log of allLogs) {
      if (!log.undoneAt) {
        ids.add(log.exerciseId);
      }
    }
    return ids;
  }, [allLogs]);

  const visibleExercises = useMemo(() => {
    const list = allExercises ?? [];
    const active = list.filter((ex) => !ex.archived);
    const archivedWithHistory = list.filter(
      (ex) => ex.archived && ex.id !== undefined && loggedExerciseIds.has(ex.id),
    );
    return [...active, ...archivedWithHistory];
  }, [allExercises, loggedExerciseIds]);

  const [selectedExerciseId, setSelectedExerciseId] = useState<number | null>(
    initialExerciseId ?? null,
  );

  useEffect(() => {
    if (initialExerciseId !== undefined && initialExerciseId !== null) {
      setSelectedExerciseId(initialExerciseId);
    }
  }, [initialExerciseId]);

  useEffect(() => {
    if (allExercises === undefined) {
      return;
    }
    if (visibleExercises.length === 0) {
      setSelectedExerciseId(null);
      return;
    }
    const stillExists = visibleExercises.some(
      (ex) => ex.id === selectedExerciseId,
    );
    if (!stillExists) {
      const preferred =
        initialExerciseId !== undefined &&
        initialExerciseId !== null &&
        visibleExercises.some((ex) => ex.id === initialExerciseId)
          ? initialExerciseId
          : (visibleExercises[0].id ?? null);
      setSelectedExerciseId(preferred);
    }
  }, [allExercises, visibleExercises, selectedExerciseId, initialExerciseId]);

  const exerciseLogs = useMemo(() => {
    if (selectedExerciseId === null) return [];
    return allLogs.filter((log) => log.exerciseId === selectedExerciseId);
  }, [allLogs, selectedExerciseId]);

  const history = useMemo(() => {
    if (selectedExerciseId === null) return [];
    return buildExerciseHistory(
      completedSessions,
      exerciseLogs,
      selectedExerciseId,
    );
  }, [completedSessions, exerciseLogs, selectedExerciseId]);

  const chart = useMemo(() => buildLoadChartModel(history, 12), [history]);

  const prLoadKg = useMemo(() => {
    if (history.length === 0) return 0;
    return Math.max(...history.map((item) => item.maxLoadKg));
  }, [history]);

  const latestSession = history[0] ?? null;

  if (visibleExercises.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Histórico</h2>
        <div
          className="flex flex-col gap-3 rounded-2xl border p-4 text-sm"
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--outline-var)',
            color: 'var(--on-surface-var)',
          }}
        >
          <p>
            Nenhum exercício cadastrado ainda. Cadastre seus exercícios e conclua
            um treino para acompanhar a evolução de carga aqui.
          </p>
          <button
            type="button"
            onClick={onGoToExercises}
            className="min-h-[48px] self-start rounded-xl border px-4 text-sm font-semibold"
            style={{
              borderColor: 'var(--outline)',
              color: 'var(--on-surface)',
            }}
          >
            Ir para Exercícios
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Histórico</h2>
        <span className="num text-xs" style={{ color: 'var(--on-surface-var)' }}>
          {history.length} {history.length === 1 ? 'sessão' : 'sessões'}
        </span>
      </div>

      {/* Seletor horizontal de exercícios */}
      <div
        className="flex gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Selecionar exercício"
      >
        {visibleExercises.map((ex) => {
          const isSelected = ex.id === selectedExerciseId;
          return (
            <button
              key={ex.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedExerciseId(ex.id ?? null)}
              className="min-h-[48px] shrink-0 rounded-xl border px-3 text-sm font-semibold"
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
              {ex.name}
              {ex.archived ? ' (arquivado)' : ''}
            </button>
          );
        })}
      </div>

      {history.length === 0 ? (
        <div
          className="rounded-2xl border p-4 text-sm"
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--outline-var)',
            color: 'var(--on-surface-var)',
          }}
        >
          Nenhuma sessão concluída registrada para este exercício ainda.
        </div>
      ) : (
        <>
          {/* Resumo do exercício */}
          <div className="grid grid-cols-2 gap-3">
            <article
              className="min-w-0 rounded-2xl border p-3"
              style={{
                backgroundColor: 'var(--surface-card)',
                borderColor: 'var(--outline-var)',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="text-xs font-medium"
                  style={{ color: 'var(--on-surface-var)' }}
                >
                  Maior carga
                </span>
                <span
                  className="rounded px-1.5 py-0.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'var(--tertiary-container)',
                    color: 'var(--on-tertiary-container)',
                  }}
                >
                  PR
                </span>
              </div>
              <div className="num mt-1.5 text-base font-semibold">
                {formatDecimalPtBr(prLoadKg)} kg
              </div>
            </article>

            <article
              className="min-w-0 rounded-2xl border p-3"
              style={{
                backgroundColor: 'var(--surface-card)',
                borderColor: 'var(--outline-var)',
              }}
            >
              <span
                className="text-xs font-medium"
                style={{ color: 'var(--on-surface-var)' }}
              >
                Última sessão
              </span>
              <div className="num nowrap mt-1.5 text-base font-semibold">
                {formatDecimalPtBr(latestSession.bestSetLoadKg)} kg ×{' '}
                {latestSession.bestSetReps}
              </div>
            </article>
          </div>

          {/* Gráfico de evolução de carga ("start with gray") */}
          <section
            className="rounded-2xl border p-4"
            style={{
              backgroundColor: 'var(--surface-card)',
              borderColor: 'var(--outline-var)',
            }}
          >
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Evolução de carga</h3>
              <span
                className="text-xs"
                style={{ color: 'var(--on-surface-var)' }}
              >
                Últimas <span className="num">{chart.points.length}</span> sessões
              </span>
            </div>

            <svg
              viewBox="0 0 320 140"
              className="h-auto w-full"
              role="img"
              aria-label="Evolução de carga do exercício"
            >
              {chart.yTicks.map((tick) => (
                <g key={tick.value}>
                  <line
                    x1={44}
                    x2={304}
                    y1={tick.y}
                    y2={tick.y}
                    stroke="var(--outline-var)"
                    strokeWidth={1}
                  />
                  <text
                    x={38}
                    y={tick.y + 4}
                    textAnchor="end"
                    fontSize={10}
                    fill="var(--on-surface-var)"
                    className="num"
                  >
                    {tick.label}
                  </text>
                </g>
              ))}

              {chart.points.length > 1 && (
                <polyline
                  fill="none"
                  stroke="var(--outline)"
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={chart.points.map((p) => `${p.x},${p.y}`).join(' ')}
                />
              )}

              {chart.points.map((pt) => {
                const fill = pt.isLatest
                  ? 'var(--primary)'
                  : pt.isPeak
                    ? 'var(--tertiary)'
                    : 'var(--on-surface-var)';
                const radius = pt.isLatest || pt.isPeak ? 5 : 3.5;

                return (
                  <g key={pt.sessionId}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={radius}
                      fill={fill}
                      stroke="var(--surface-card)"
                      strokeWidth={1.5}
                    />
                    {pt.isPeak && (
                      <text
                        x={pt.x}
                        y={pt.y - 8}
                        textAnchor="middle"
                        fontSize={9}
                        fontWeight={600}
                        fill="var(--tertiary)"
                      >
                        PR
                      </text>
                    )}
                    {(pt.isLatest ||
                      pt.isPeak ||
                      chart.points.length <= 5 ||
                      pt === chart.points[0]) && (
                      <text
                        x={pt.x}
                        y={132}
                        textAnchor="middle"
                        fontSize={9.5}
                        fill="var(--on-surface-var)"
                        className="num"
                      >
                        {pt.dateLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            <div
              className="mt-2 flex flex-wrap items-center gap-4 text-xs"
              style={{ color: 'var(--on-surface-var)' }}
            >
              <span className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: 'var(--on-surface-var)' }}
                />
                Histórico
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: 'var(--tertiary)' }}
                />
                Recorde (PR)
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: 'var(--primary)' }}
                />
                Última
              </span>
            </div>
          </section>

          {/* Lista de sessões anteriores */}
          <div className="flex flex-col gap-3">
            {history.map((item) => (
              <article
                key={item.sessionId}
                className="flex flex-col gap-2.5 rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--surface-card)',
                  borderColor: 'var(--outline-var)',
                }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold">
                      {item.sessionName}
                    </h3>
                    <p
                      className="num text-xs"
                      style={{ color: 'var(--on-surface-var)' }}
                    >
                      {formatShortDatePtBr(item.dateIso)}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="num text-sm font-semibold">
                      {formatDecimalPtBr(item.maxLoadKg)} kg
                    </div>
                    <div
                      className="text-xs"
                      style={{ color: 'var(--on-surface-var)' }}
                    >
                      Volume{' '}
                      <span className="num">
                        {formatDecimalPtBr(item.totalVolumeKg)} kg
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {item.sets.map((set) => (
                    <span
                      key={set.id ?? set.setIndex}
                      className="rounded border px-2 py-1 text-xs"
                      style={{
                        backgroundColor: 'var(--surface-low)',
                        borderColor: 'var(--outline-var)',
                        color: 'var(--on-surface-var)',
                      }}
                    >
                      S
                      <span className="num">
                        {String(set.setIndex).padStart(2, '0')}
                      </span>{' '}
                      <span className="num nowrap">
                        {formatDecimalPtBr(set.loadKg ?? 0)} kg ×{' '}
                        {set.reps ?? 0}
                      </span>
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
