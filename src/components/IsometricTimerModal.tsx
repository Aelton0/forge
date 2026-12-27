import { Check, Pause, Play, RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface IsometricTimerModalProps {
  exerciseName: string;
  targetMinSec: number;
  targetMaxSec: number;
  onSaveSeconds: (seconds: number) => void;
  onClose: () => void;
}

export function IsometricTimerModal({
  exerciseName,
  targetMinSec,
  targetMaxSec,
  onSaveSeconds,
  onClose,
}: IsometricTimerModalProps) {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const inZone = elapsed >= targetMinSec && elapsed <= targetMaxSec;
  const hitCeiling = elapsed >= targetMaxSec;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-[#14171C] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Cronômetro Isometria
            </p>
            <h3 className="mt-1 text-base font-semibold text-zinc-100">
              {exerciseName}
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Alvo: {targetMinSec}–{targetMaxSec}s
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-zinc-800 p-1.5 text-zinc-400 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="my-8 flex flex-col items-center">
          <div
            className={`text-6xl font-bold tabular-nums tracking-tight ${
              hitCeiling
                ? 'text-emerald-400'
                : inZone
                  ? 'text-amber-400'
                  : 'text-zinc-100'
            }`}
          >
            {elapsed}s
          </div>
          <p className="mt-2 text-xs text-zinc-400">
            {hitCeiling
              ? 'Teto atingido!'
              : inZone
                ? 'Dentro da faixa alvo'
                : 'Mantenha o core firme'}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setElapsed(0);
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800/80 py-3 text-sm font-medium text-zinc-200"
          >
            <RotateCcw className="h-4 w-4" />
            Zerar
          </button>
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950"
          >
            {running ? (
              <>
                <Pause className="h-4 w-4" />
                Pausar
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Iniciar
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              onSaveSeconds(elapsed);
            }}
            disabled={elapsed === 0}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-zinc-950 disabled:opacity-40"
          >
            <Check className="h-4 w-4" />
            Usar
          </button>
        </div>
      </div>
    </div>
  );
}
