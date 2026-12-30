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
  const allExercises = useLiveQuery(() => db.exercises.toArray(), []);
  const completedSessions = useLiveQuery(
    () => db.sessions.where('status').equals('completed').toArray(),
    [],
    [] as Session[]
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
      (ex) =>
        ex.archived && ex.id !== undefined && loggedExerciseIds.has(ex.id)
    );
    return [...active, ...archivedWithHistory];
  }, [allExercises, loggedExerciseIds]);

  const [selectedExerciseId, setSelectedExerciseId] = useState<number | null>(
    initialExerciseId ?? null
  );
  const [selectedPointIndex, setSelectedPointIndex] = useState<number | null>(
    null
  );

  useEffect(() => {
    if (initialExerciseId !== undefined && initialExerciseId !== null) {
      setSelectedExerciseId(initialExerciseId);
      setSelectedPointIndex(null);
    }
  }, [initialExerciseId]);

  useEffect(() => {
    if (allExercises === undefined) return;
    if (visibleExercises.length === 0) {
      setSelectedExerciseId(null);
      return;
    }
    const stillExists = visibleExercises.some(
      (ex) => ex.id === selectedExerciseId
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
      selectedExerciseId
    );
  }, [completedSessions, exerciseLogs, selectedExerciseId]);

  const chart = useMemo(() => buildLoadChartModel(history, 12), [history]);

  const prLoadKg = useMemo(() => {
    if (history.length === 0) return 0;
    return Math.max(...history.map((item) => item.maxLoadKg));
  }, [history]);

  const latestSession = history[0] ?? null;
  const oldestInChart =
    chart.points.length > 0 ? chart.points[0].loadKg : null;
  const deltaWindowKg =
    latestSession && oldestInChart !== null
      ? Math.round((latestSession.maxLoadKg - oldestInChart) * 100) / 100
      : 0;

  if (visibleExercises.length === 0) {
    return (
      <div className="flex flex-col gap-3.5">
        <h1 className="text-[19px] font-bold tracking-[-0.02em] text-white">
          Histórico
        </h1>
        <div
          data-gl-glass="card"
          className="frosted-card flex flex-col gap-3 p-4 text-sm text-[var(--text-muted)]"
        >
          <p className="m-0">
            Nenhum exercício cadastrado ainda. Cadastre seus exercícios e
            conclua um treino para acompanhar a evolução de carga aqui.
          </p>
          <button
            type="button"
            data-gl-glass="pill"
            onClick={onGoToExercises}
            className="liquid-pill min-h-[48px] px-4 text-sm font-semibold text-white"
          >
            Ir para Exercícios
          </button>
        </div>
      </div>
    );
  }

  const activePoint =
    chart.points.length > 0
      ? chart.points[
          Math.min(
            selectedPointIndex ?? chart.points.length - 1,
            chart.points.length - 1
          )
        ]
      : null;

  const polylinePoints = chart.points
    .map((pt) => `${pt.x},${pt.y}`)
    .join(' ');
  const areaPath =
    chart.points.length > 1
      ? `M ${chart.points[0].x},${chart.points[0].y} ${chart.points
          .slice(1)
          .map((pt) => `L ${pt.x},${pt.y}`)
          .join(' ')} L ${chart.points[chart.points.length - 1].x},120 L ${
          chart.points[0].x
        },120 Z`
      : '';

  return (
    <div className="flex flex-col gap-3.5">
      <h1 className="text-[19px] font-bold tracking-[-0.02em] text-white">
        Histórico
      </h1>

      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        {visibleExercises.map((ex) => {
          const active = ex.id === selectedExerciseId;
          return (
            <button
              key={ex.id}
              type="button"
              onClick={() => {
                setSelectedExerciseId(ex.id ?? null);
                setSelectedPointIndex(null);
              }}
              className={`min-h-[38px] shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? 'border-white/30 bg-white/15 text-white'
                  : 'border-white/10 bg-white/[0.04] text-[var(--text-muted)]'
              }`}
            >
              {ex.name}
              {ex.archived ? ' (arq.)' : ''}
            </button>
          );
        })}
      </div>

      {history.length === 0 ? (
        <div
          data-gl-glass="card"
          className="frosted-card p-4 text-sm text-[var(--text-muted)]"
        >
          Nenhuma sessão concluída registrada para este exercício ainda.
        </div>
      ) : (
        <>
          <div
            data-gl-glass="frosted"
            className="frosted-tile grid grid-cols-[auto_1px_1fr] items-center gap-4 p-[18px]"
          >
            <div className="num text-[34px] leading-none font-bold tracking-[-0.03em] text-white">
              {formatDecimalPtBr(prLoadKg)}{' '}
              <span className="text-base font-medium text-white/60">kg</span>
            </div>
            <div className="h-11 w-px bg-white/15" />
            <div>
              <div className="text-[14px] font-semibold text-white">
                Recorde Pessoal
              </div>
              <div className="num mt-0.5 text-[12px] text-[var(--text-muted)]">
                {deltaWindowKg >= 0
                  ? `+${formatDecimalPtBr(deltaWindowKg)} kg`
                  : `${formatDecimalPtBr(deltaWindowKg)} kg`}{' '}
                nas últimas {chart.points.length}{' '}
                {chart.points.length === 1 ? 'sessão' : 'sessões'}
              </div>
            </div>
          </div>

          <div data-gl-glass="card" className="frosted-card p-[18px]">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-[14px] font-semibold text-white">
                Carga Máxima
              </span>
              {activePoint && (
                <span className="num inline-flex items-center rounded-full border border-[#9EE838]/40 bg-[#9EE838]/15 px-2.5 py-1 text-[12px] font-semibold text-[#9EE838]">
                  {formatDecimalPtBr(activePoint.loadKg)} kg ·{' '}
                  {activePoint.dateLabel}
                </span>
              )}
            </div>

            <svg
              viewBox="0 0 320 140"
              className="h-[140px] w-full overflow-visible"
              role="img"
              aria-label="Evolução de carga máxima por sessão"
            >
              <defs>
                <linearGradient id="forgeLimeArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#9EE838" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#9EE838" stopOpacity="0" />
                </linearGradient>
                <filter
                  id="forgeLineGlow"
                  x="-20%"
                  y="-20%"
                  width="140%"
                  height="140%"
                >
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {chart.yTicks.map((tick) => (
                <g key={tick.value}>
                  <line
                    x1="44"
                    y1={tick.y}
                    x2="304"
                    y2={tick.y}
                    stroke="rgba(255,255,255,0.08)"
                    strokeDasharray="3 4"
                  />
                  <text
                    x="38"
                    y={tick.y + 3}
                    textAnchor="end"
                    fill="rgba(228,235,229,0.55)"
                    fontSize="10"
                    className="num"
                  >
                    {tick.label}
                  </text>
                </g>
              ))}

              {areaPath && <path d={areaPath} fill="url(#forgeLimeArea)" />}

              {chart.points.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#9EE838"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter="url(#forgeLineGlow)"
                  points={polylinePoints}
                />
              )}

              {chart.points.map((pt, idx) => {
                const isSelected =
                  (selectedPointIndex ?? chart.points.length - 1) === idx;
                return (
                  <g
                    key={pt.sessionId}
                    onClick={() => setSelectedPointIndex(idx)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isSelected ? 5.5 : 3.8}
                      fill={isSelected ? '#9EE838' : '#080B09'}
                      stroke="#9EE838"
                      strokeWidth="2"
                    />
                  </g>
                );
              })}
            </svg>

            {chart.points.length > 0 && (
              <div className="num mt-1 flex justify-between pl-[44px] text-[10px] text-[var(--text-subtle)]">
                <span>{chart.points[0].dateLabel}</span>
                <span>{chart.points[chart.points.length - 1].dateLabel}</span>
              </div>
            )}
          </div>

          <h2 className="mt-1 text-[17px] font-bold tracking-[-0.02em] text-white">
            Sessões Recentes
          </h2>

          <div className="flex flex-col gap-2.5">
            {history.map((item) => {
              const shortDate = formatShortDatePtBr(item.dateIso);
              const [dd, mm] = shortDate.split('/');
              return (
                <div
                  key={item.sessionId}
                  data-gl-glass="card"
                  className="frosted-card flex items-center gap-3.5 px-4 py-3.5"
                >
                  <div className="flex h-[54px] w-[50px] shrink-0 flex-col items-center justify-center rounded-2xl bg-white/[0.06]">
                    <span className="num text-[10px] text-[var(--text-muted)]">
                      {mm ?? '--'}
                    </span>
                    <span className="num text-[17px] leading-tight font-bold text-white">
                      {dd ?? '--'}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] text-[var(--text-muted)]">
                      {item.sessionName} · {item.sets.length}{' '}
                      {item.sets.length === 1 ? 'série' : 'séries'} ·{' '}
                      <span className="num">
                        {formatDecimalPtBr(item.totalVolumeKg)} kg vol.
                      </span>
                    </div>
                    <div className="num mt-0.5 text-[15px] font-semibold text-white">
                      Melhor: {formatDecimalPtBr(item.bestSetLoadKg)} kg ×{' '}
                      {item.bestSetReps}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
