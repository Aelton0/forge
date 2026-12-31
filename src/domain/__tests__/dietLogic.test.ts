import { describe, expect, it } from 'vitest';
import {
  buildDietWeekDays,
  computeDailyDietSummary,
  computeWaterProgress,
  estimateKcalFromMacros,
  partitionDayMeals,
  toLocalDateKey,
} from '../dietLogic';
import type { MealLog, MealTemplate } from '../types';

describe('dietLogic', () => {
  it('formata chave de data local e monta semana Dom..Sab com dia selecionado', () => {
    const ref = new Date(2026, 11, 31, 15, 0, 0); // Quinta, 31/12/2026
    expect(toLocalDateKey(ref)).toBe('2026-12-31');

    const week = buildDietWeekDays('2026-12-29', ref);
    expect(week).toHaveLength(7);
    expect(week[0]).toMatchObject({
      dateKey: '2026-12-27',
      weekdayShort: 'Dom',
      dayNumber: 27,
      isToday: false,
      isSelected: false,
    });
    expect(week[2]).toMatchObject({
      dateKey: '2026-12-29',
      weekdayShort: 'Ter',
      isSelected: true,
    });
    expect(week[4]).toMatchObject({
      dateKey: '2026-12-31',
      weekdayShort: 'Qui',
      isToday: true,
      isSelected: false,
    });
  });

  it('estima kcal pelos macros (4*C + 9*G + 4*P)', () => {
    expect(estimateKcalFromMacros(200, 80, 120)).toBe(2000);
    expect(estimateKcalFromMacros(64, 12, 44)).toBe(540);
  });

  it('calcula resumo diario normal e com excedente', () => {
    const goals = {
      kcalTarget: 2450,
      carbsTargetG: 200,
      fatTargetG: 80,
      proteinTargetG: 120,
    };

    const logs: MealLog[] = [
      {
        id: 1,
        date: '2026-12-31',
        name: 'Almoço',
        kcal: 530,
        carbsG: 64,
        fatG: 12,
        proteinG: 44,
        consumedAt: '2026-12-31T12:00:00.000Z',
      },
    ];

    const normal = computeDailyDietSummary(goals, logs);
    expect(normal.consumedKcal).toBe(530);
    expect(normal.remainingKcal).toBe(1920);
    expect(normal.overKcal).toBe(0);
    expect(normal.carbsG).toBe(64);
    expect(normal.fatG).toBe(12);
    expect(normal.proteinG).toBe(44);
    expect(normal.carbsRatio).toBeCloseTo(0.32);

    const over = computeDailyDietSummary(goals, [
      ...logs,
      {
        id: 2,
        date: '2026-12-31',
        name: 'Jantar extra',
        kcal: 2200,
        carbsG: 250,
        fatG: 90,
        proteinG: 100,
        consumedAt: '2026-12-31T20:00:00.000Z',
      },
    ]);
    expect(over.consumedKcal).toBe(2730);
    expect(over.remainingKcal).toBe(0);
    expect(over.overKcal).toBe(280);
    expect(over.carbsRatio).toBe(1);
  });

  it('separa refeicoes planejadas em Proximas e Consumidas, ignorando arquivadas', () => {
    const templates: MealTemplate[] = [
      {
        id: 1,
        name: 'Café',
        scheduledTime: '08:00',
        kcal: 400,
        carbsG: 50,
        fatG: 10,
        proteinG: 25,
        order: 1,
        archived: false,
        createdAt: '2026-12-30T10:00:00.000Z',
        updatedAt: '2026-12-30T10:00:00.000Z',
      },
      {
        id: 2,
        name: 'Almoço',
        scheduledTime: '12:30',
        kcal: 650,
        carbsG: 70,
        fatG: 18,
        proteinG: 50,
        order: 2,
        archived: false,
        createdAt: '2026-12-30T10:00:00.000Z',
        updatedAt: '2026-12-30T10:00:00.000Z',
      },
      {
        id: 3,
        name: 'Antigo lanche',
        kcal: 300,
        carbsG: 30,
        fatG: 10,
        proteinG: 20,
        order: 3,
        archived: true,
        createdAt: '2026-12-30T10:00:00.000Z',
        updatedAt: '2026-12-30T10:00:00.000Z',
      },
    ];

    const logs: MealLog[] = [
      {
        id: 10,
        date: '2026-12-31',
        templateId: 1,
        name: 'Café',
        scheduledTime: '08:00',
        kcal: 400,
        carbsG: 50,
        fatG: 10,
        proteinG: 25,
        consumedAt: '2026-12-31T08:10:00.000Z',
      },
      {
        id: 11,
        date: '2026-12-31',
        name: 'Banana avulsa',
        kcal: 90,
        carbsG: 22,
        fatG: 0,
        proteinG: 1,
        consumedAt: '2026-12-31T10:30:00.000Z',
      },
    ];

    const result = partitionDayMeals(templates, logs);
    expect(result.upcoming.map((t) => t.name)).toEqual(['Almoço']);
    expect(result.consumed.map((l) => l.name)).toEqual([
      'Banana avulsa',
      'Café',
    ]);
  });

  it('calcula progresso de agua diario com clamp em 0..1', () => {
    expect(computeWaterProgress(0, 2500)).toEqual({
      amountMl: 0,
      targetMl: 2500,
      ratio: 0,
    });
    expect(computeWaterProgress(1250, 2500)).toEqual({
      amountMl: 1250,
      targetMl: 2500,
      ratio: 0.5,
    });
    expect(computeWaterProgress(3200, 2500)).toEqual({
      amountMl: 3200,
      targetMl: 2500,
      ratio: 1,
    });
  });
});
