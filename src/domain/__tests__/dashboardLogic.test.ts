import { describe, expect, it } from 'vitest';
import {
  buildCurrentWeekDays,
  computeDashboardMetrics,
  formatLastPerformedLabel,
  pickSuggestedWorkout,
} from '../dashboardLogic';
import type { Session, SetLog, WorkoutTemplate } from '../types';

describe('dashboardLogic', () => {
  it('retorna 7 dias da semana e métricas zeradas quando não há sessões', () => {
    const ref = new Date(2026, 11, 29, 12, 0, 0);
    const week = buildCurrentWeekDays([], ref);
    expect(week).toHaveLength(7);
    expect(week[0].dow).toBe('Dom');
    expect(week[2].isToday).toBe(true);
    expect(week.every((d) => !d.hasCompletedWorkout)).toBe(true);

    const metrics = computeDashboardMetrics([], [], ref);
    expect(metrics.weeklyWorkouts).toBe(0);
    expect(metrics.weeklyVolumeLabel).toBe('0 kg');
    expect(metrics.streakDays).toBe(0);
    expect(metrics.weeklySets).toBe(0);
    expect(metrics.adherencePct).toBe(0);
    expect(metrics.monthlyPrCount).toBe(0);
  });

  it('calcula volume, séries, aderência, sequência e PRs ignorando séries desfeitas e sessões em andamento', () => {
    const ref = new Date(2026, 11, 29, 18, 0, 0);
    const sessions: Session[] = [
      {
        id: 1,
        templateId: 10,
        name: 'Treino A',
        modality: 'strength',
        status: 'completed',
        startedAt: '2026-12-28T10:00:00.000Z',
        finishedAt: '2026-12-28T11:00:00.000Z',
        activeExerciseIndex: 0,
      },
      {
        id: 2,
        templateId: 10,
        name: 'Treino A',
        modality: 'strength',
        status: 'completed',
        startedAt: '2026-12-29T10:00:00.000Z',
        finishedAt: '2026-12-29T11:00:00.000Z',
        activeExerciseIndex: 0,
      },
      {
        id: 3,
        templateId: 10,
        name: 'Treino em andamento',
        modality: 'strength',
        status: 'in_progress',
        startedAt: '2026-12-29T17:00:00.000Z',
        activeExerciseIndex: 0,
      },
    ];

    const logs: SetLog[] = [
      {
        id: 1,
        sessionId: 1,
        exerciseId: 100,
        setIndex: 1,
        modality: 'strength',
        loadKg: 80,
        reps: 10,
        completedAt: '2026-12-28T10:15:00.000Z',
      },
      {
        id: 2,
        sessionId: 2,
        exerciseId: 100,
        setIndex: 1,
        modality: 'strength',
        loadKg: 85,
        reps: 5,
        completedAt: '2026-12-29T10:15:00.000Z',
      },
      {
        id: 3,
        sessionId: 2,
        exerciseId: 100,
        setIndex: 2,
        modality: 'strength',
        loadKg: 100,
        reps: 5,
        completedAt: '2026-12-29T10:20:00.000Z',
        undoneAt: '2026-12-29T10:21:00.000Z',
      },
      {
        id: 4,
        sessionId: 3,
        exerciseId: 100,
        setIndex: 1,
        modality: 'strength',
        loadKg: 90,
        reps: 5,
        completedAt: '2026-12-29T17:05:00.000Z',
      },
    ];

    const metrics = computeDashboardMetrics(sessions, logs, ref);
    expect(metrics.weeklyWorkouts).toBe(2);
    expect(metrics.weeklySets).toBe(2);
    expect(metrics.weeklyVolumeKg).toBe(1225);
    expect(metrics.weeklyVolumeLabel).toBe('1,2 t');
    expect(metrics.streakDays).toBe(2);
    expect(metrics.adherencePct).toBe(50);
    expect(metrics.monthlyPrCount).toBe(1);
    expect(formatLastPerformedLabel(sessions, 10, ref)).toBe('Hoje');
    expect(formatLastPerformedLabel(sessions, 99, ref)).toBe('Novo');
  });

  it('sugere o próximo treino da rotação com base na última sessão concluída', () => {
    const templates: WorkoutTemplate[] = [
      {
        id: 1,
        name: 'Lower A — Quadríceps',
        modality: 'strength',
        items: [],
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 2,
        name: 'Upper — Superior',
        modality: 'strength',
        items: [],
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    expect(pickSuggestedWorkout([], [])).toBeNull();
    expect(pickSuggestedWorkout(templates, [])?.id).toBe(1);

    const sessions: Session[] = [
      {
        id: 1,
        templateId: 1,
        name: 'Lower A',
        modality: 'strength',
        status: 'completed',
        startedAt: '2026-12-30T10:00:00.000Z',
        finishedAt: '2026-12-30T11:00:00.000Z',
        activeExerciseIndex: 0,
      },
    ];
    expect(pickSuggestedWorkout(templates, sessions)?.id).toBe(2);

    const wrapSessions: Session[] = [
      ...sessions,
      {
        id: 2,
        templateId: 2,
        name: 'Upper',
        modality: 'strength',
        status: 'completed',
        startedAt: '2026-12-31T10:00:00.000Z',
        finishedAt: '2026-12-31T11:00:00.000Z',
        activeExerciseIndex: 0,
      },
    ];
    expect(pickSuggestedWorkout(templates, wrapSessions)?.id).toBe(1);
  });
});
