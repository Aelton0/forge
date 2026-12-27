import { describe, expect, it } from 'vitest';
import { formatDecimalPtBr, formatDurationMmSs, parseDecimalPtBr } from '../format';

describe('formatDecimalPtBr', () => {
  it('formata decimais com vírgula e inteiros sem zero à direita', () => {
    expect(formatDecimalPtBr(2.5)).toBe('2,5');
    expect(formatDecimalPtBr(1.25)).toBe('1,25');
    expect(formatDecimalPtBr(100)).toBe('100');
    expect(formatDecimalPtBr(102.50001)).toBe('102,5');
  });
});

describe('parseDecimalPtBr', () => {
  it('aceita vírgula e ponto e rejeita valores inválidos ou negativos', () => {
    expect(parseDecimalPtBr('2,5')).toBe(2.5);
    expect(parseDecimalPtBr('1.25')).toBe(1.25);
    expect(parseDecimalPtBr(' 100 ')).toBe(100);
    expect(parseDecimalPtBr('')).toBeNull();
    expect(parseDecimalPtBr('-5')).toBeNull();
    expect(parseDecimalPtBr('12a')).toBeNull();
  });
});

describe('formatDurationMmSs', () => {
  it('formata segundos em mm:ss com zero à esquerda', () => {
    expect(formatDurationMmSs(90)).toBe('01:30');
    expect(formatDurationMmSs(0)).toBe('00:00');
    expect(formatDurationMmSs(125)).toBe('02:05');
  });
});
