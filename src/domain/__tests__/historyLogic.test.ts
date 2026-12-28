import { describe, expect, it } from 'vitest';
import {
  buildExerciseHistory,
  buildLoadChartModel,
  formatShortDatePtBr,
} from '../historyLogic';
import type { Session, SetLog } from '../types';

const makeSession = (
  id: number,
  name: string,
  dateIso: string,
  status: 'completed' | 'in_progress' = 'completed',
): Session => ({
  id,
  name,
  modality: 'strength',
  status,
  startedAt: dateIso,
  finishedAt: status === 'completed' ? dateIso : undefined,
  activeExerciseIndex: 0,
});

const makeSet = (
  sessionId: number,
  exerciseId: number,
  setIndex: number,
  loadKg: number,
  reps: number,
  undoneAt?: string,
): SetLog => ({
  sessionId,
  exerciseId,
  setIndex,
  modality: 'strength',
  loadKg,
  reps,
  completedAt: '2026-12-28T10:00:00.000Z',
  undoneAt,
});

describe('historyLogic', () => {
  it('formata data ISO curta em DD/MM e trata inválida', () => {
    expect(formatShortDatePtBr('2026-12-28T12:00:00.000Z')).toMatch(/^\d{2}\/12$/);
    expect(formatShortDatePtBr('data-invalida')).toBe('—');
  });

  it('agrupa sessões concluídas por exercício, ignora in_progress e séries desfeitas', () => {
    const sessions: Session[] = [
      makeSession(1, 'Treino A', '2026-12-20T10:00:00.000Z', 'completed'),
      makeSession(2, 'Treino A', '2026-12-24T10:00:00.000Z', 'completed'),
      makeSession(3, 'Treino A', '2026-12-28T10:00:00.000Z', 'in_progress'),
    ];
    const logs: SetLog[] = [
      makeSet(1, 10, 2, 100, 6),
      makeSet(1, 10, 1, 95, 8),
      makeSet(1, 99, 1, 60, 10),
      makeSet(2, 10, 1, 102.5, 6),
      makeSet(2, 10, 2, 105, 5, '2026-12-24T10:05:00.000Z'), // desfeita
      makeSet(3, 10, 1, 110, 5), // sessão em andamento
    ];

    const history = buildExerciseHistory(sessions, logs, 10);
    expect(history).toHaveLength(2);
    expect(history[0].sessionId).toBe(2);
    expect(history[0].maxLoadKg).toBe(102.5);
    expect(history[0].totalVolumeKg).toBe(615);
    expect(history[0].bestSetLoadKg).toBe(102.5);
    expect(history[0].bestSetReps).toBe(6);

    expect(history[1].sessionId).toBe(1);
    expect(history[1].sets.map((s) => s.setIndex)).toEqual([1, 2]);
    expect(history[1].maxLoadKg).toBe(100);
    expect(history[1].totalVolumeKg).toBe(95 * 8 + 100 * 6);
  });

  it('constrói gráfico para 0 pontos, 1 ponto, cargas iguais e progressão', () => {
    expect(buildLoadChartModel([]).points).toEqual([]);

    const single = buildExerciseHistory(
      [makeSession(1, 'Treino A', '2026-12-20T10:00:00.000Z')],
      [makeSet(1, 10, 1, 80, 8)],
      10,
    );
    const singleChart = buildLoadChartModel(single);
    expect(singleChart.points).toHaveLength(1);
    expect(singleChart.points[0].isPeak).toBe(true);
    expect(singleChart.points[0].isLatest).toBe(true);
    expect(singleChart.minKg).toBe(77.5);
    expect(singleChart.maxKg).toBe(82.5);

    const multi = buildExerciseHistory(
      [
        makeSession(1, 'Treino A', '2026-12-20T10:00:00.000Z'),
        makeSession(2, 'Treino A', '2026-12-24T10:00:00.000Z'),
        makeSession(3, 'Treino A', '2026-12-28T10:00:00.000Z'),
      ],
      [
        makeSet(1, 10, 1, 100, 6),
        makeSet(2, 10, 1, 105, 5),
        makeSet(3, 10, 1, 102.5, 6),
      ],
      10,
    );
    const multiChart = buildLoadChartModel(multi);
    expect(multiChart.points.map((p) => p.loadKg)).toEqual([100, 105, 102.5]);
    expect(multiChart.points[1].isPeak).toBe(true);
    expect(multiChart.points[2].isLatest).toBe(true);
    expect(multiChart.yTicks.map((t) => t.label)).toEqual(['100', '102,5', '105']);
  });
});
