import { Minus, Plus, Timer, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

interface RestTimerBarProps {
  secondsLeft: number;
  totalSeconds: number;
  exerciseName: string;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  onAdjust: (delta: number) => void;
  onDismiss: () => void;
}

function playBeep(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export function RestTimerBar({
  secondsLeft,
  totalSeconds,
  exerciseName,
  soundEnabled,
  vibrationEnabled,
  onAdjust,
  onDismiss,
}: RestTimerBarProps) {
  const notifiedRef = useRef(false);

  useEffect(() => {
    if (secondsLeft > 0) {
      notifiedRef.current = false;
      return;
    }
    if (!notifiedRef.current) {
      notifiedRef.current = true;
      if (soundEnabled) playBeep();
      if (vibrationEnabled && 'vibrate' in navigator) {
        navigator.vibrate([160, 80, 160]);
      }
    }
  }, [secondsLeft, soundEnabled, vibrationEnabled]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formatted = `${mins}:${secs.toString().padStart(2, '0')}`;
  const pct =
    totalSeconds > 0
      ? Math.max(0, Math.min(100, (secondsLeft / totalSeconds) * 100))
      : 0;
  const isFinished = secondsLeft === 0;

  return (
    <div className="fixed bottom-4 inset-x-3 z-40 mx-auto max-w-lg rounded-2xl border border-zinc-700/80 bg-zinc-900/95 p-3.5 shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isFinished
                ? 'bg-emerald-500/20 text-emerald-400'
                : 'bg-amber-500/15 text-amber-400'
            }`}
          >
            <Timer className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`text-lg font-bold tabular-nums ${
                  isFinished ? 'text-emerald-400' : 'text-zinc-100'
                }`}
              >
                {isFinished ? 'Pronto!' : formatted}
              </span>
              <span className="text-xs text-zinc-400">Descanso</span>
            </div>
            <p className="truncate text-xs text-zinc-400">{exerciseName}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAdjust(-15)}
            className="flex items-center gap-0.5 rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-xs font-medium text-zinc-200 active:scale-95"
          >
            <Minus className="h-3.5 w-3.5" />
            15s
          </button>
          <button
            type="button"
            onClick={() => onAdjust(30)}
            className="flex items-center gap-0.5 rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-xs font-medium text-zinc-200 active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" />
            30s
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Fechar timer de descanso"
            className="ml-1 rounded-lg bg-zinc-800 p-1.5 text-zinc-400 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full transition-all duration-300 ${
            isFinished ? 'bg-emerald-500' : 'bg-amber-500'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
