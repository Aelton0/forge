import { describe, expect, it } from 'vitest';
import {
  buildRulerTicks,
  computeRemainingRestSec,
  formatDeltaKg,
} from '../sessionLogic';

describe('sessionLogic', () => {
  it('constrói 5 marcas centradas na carga anterior e posiciona carga atual', () => {
    const ruler = buildRulerTicks(102.5, 100, 2.5);
    expect(ruler.ticks).toHaveLength(5);
    expect(ruler.ticks.map((t) => t.label)).toEqual([
      '95',
      '97,5',
      '100',
      '102,5',
      '105',
    ]);
    expect(ruler.ticks[2].isReference).toBe(true);
    expect(ruler.prevPercent).toBe(50);
    expect(ruler.currentPercent).toBe(75);
  });

  it('limita a régua em zero para cargas pequenas sem referência negativa', () => {
    const ruler = buildRulerTicks(2.5, 2.5, 2.5);
    expect(ruler.ticks[0].value).toBe(0);
    expect(ruler.ticks.map((t) => t.value)).toEqual([0, 2.5, 5, 7.5, 10]);
  });

  it('formata delta positivo, negativo, igual e sem referência', () => {
    expect(formatDeltaKg(102.5, 100)).toEqual({
      text: '+2,5 kg',
      direction: 'up',
    });
    expect(formatDeltaKg(97.5, 100)).toEqual({
      text: '−2,5 kg',
      direction: 'down',
    });
    expect(formatDeltaKg(100, 100)).toEqual({
      text: 'Igual à anterior',
      direction: 'equal',
    });
    expect(formatDeltaKg(80, null)).toEqual({
      text: 'Primeira marca',
      direction: 'none',
    });
  });

  it('calcula segundos restantes por timestamp absoluto', () => {
    expect(computeRemainingRestSec(null, 1000)).toBe(0);
    expect(computeRemainingRestSec(1000, 2000)).toBe(0);
    expect(computeRemainingRestSec(1000, 1000)).toBe(0);
    expect(computeRemainingRestSec(10_500, 10_000)).toBe(1);
    expect(computeRemainingRestSec(100_000, 10_000)).toBe(90);
  });
});
