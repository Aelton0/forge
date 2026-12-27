import { formatDecimalPtBr } from './format';

export interface RulerTick {
  value: number;
  label: string;
  isReference: boolean;
}

export interface RulerModel {
  ticks: RulerTick[];
  min: number;
  max: number;
  /** Porcentagem [0, 100] da carga atual na régua */
  currentPercent: number;
  /** Porcentagem [0, 100] da referência anterior na régua (null se não houver) */
  prevPercent: number | null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Constrói uma régua graduada de 5 marcas espaçadas por `stepKg` (ou 2,5 kg padrão)
 * para comparar visualmente a carga atual com a sessão anterior.
 */
export function buildRulerTicks(
  currentKg: number,
  prevKg: number | null,
  stepKg = 2.5,
): RulerModel {
  const safeStep = stepKg > 0 ? stepKg : 2.5;
  const center = prevKg !== null ? prevKg : currentKg;

  // 5 marcas: center - 2*step, center - step, center, center + step, center + 2*step
  const rawOffsets = [-2, -1, 0, 1, 2];
  const minRaw = Math.max(0, center - 2 * safeStep);
  const start = minRaw === 0 && center < 2 * safeStep ? 0 : center - 2 * safeStep;

  const ticks: RulerTick[] = rawOffsets.map((_, idx) => {
    const val = Math.round((start + idx * safeStep) * 100) / 100;
    const isRef = prevKg !== null && Math.abs(val - prevKg) < 0.001;
    return {
      value: val,
      label: formatDecimalPtBr(val),
      isReference: isRef,
    };
  });

  const min = ticks[0].value;
  const max = ticks[ticks.length - 1].value;
  const span = max - min || 1;

  const currentPercent = clamp(((currentKg - min) / span) * 100, 0, 100);
  const prevPercent =
    prevKg !== null ? clamp(((prevKg - min) / span) * 100, 0, 100) : null;

  return {
    ticks,
    min,
    max,
    currentPercent,
    prevPercent,
  };
}

export interface DeltaBadge {
  text: string;
  direction: 'up' | 'down' | 'equal' | 'none';
}

/**
 * Formata a diferença entre a carga atual e a anterior em pt-BR com vírgula decimal.
 */
export function formatDeltaKg(currentKg: number, prevKg: number | null): DeltaBadge {
  if (prevKg === null) {
    return { text: 'Primeira marca', direction: 'none' };
  }
  const diff = Math.round((currentKg - prevKg) * 100) / 100;
  if (Math.abs(diff) < 0.001) {
    return { text: 'Igual à anterior', direction: 'equal' };
  }
  if (diff > 0) {
    return { text: `+${formatDecimalPtBr(diff)} kg`, direction: 'up' };
  }
  return { text: `−${formatDecimalPtBr(Math.abs(diff))} kg`, direction: 'down' };
}

/**
 * Calcula segundos inteiros restantes até `restEndsAt` (timestamp absoluto em ms).
 */
export function computeRemainingRestSec(
  restEndsAt: number | null,
  nowMs: number = Date.now(),
): number {
  if (restEndsAt === null || restEndsAt <= nowMs) {
    return 0;
  }
  return Math.ceil((restEndsAt - nowMs) / 1000);
}
