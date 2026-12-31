export function formatDecimalPtBr(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Number(value.toFixed(maxDecimals));
  return rounded.toString().replace('.', ',');
}

export function parseDecimalPtBr(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

export function formatDurationMmSs(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function splitTitleSubtitle(raw: string): {
  title: string;
  subtitle: string | null;
} {
  const trimmed = raw.trim();
  const emDashIdx = trimmed.indexOf(' — ');
  const hyphenIdx = trimmed.indexOf(' - ');

  let sepIdx = -1;
  if (emDashIdx !== -1 && hyphenIdx !== -1) {
    sepIdx = Math.min(emDashIdx, hyphenIdx);
  } else {
    sepIdx = emDashIdx !== -1 ? emDashIdx : hyphenIdx;
  }

  if (sepIdx === -1) {
    return { title: trimmed, subtitle: null };
  }

  const title = trimmed.slice(0, sepIdx).trim();
  const subtitle = trimmed.slice(sepIdx + 3).trim();
  if (!title) {
    return { title: trimmed, subtitle: null };
  }
  return { title, subtitle: subtitle.length > 0 ? subtitle : null };
}
