import { FlameFillIcon } from './ForgeIcons';

interface HeroProgressRingProps {
  completed: number;
  target: number;
  label: string;
  showTarget?: boolean;
}

export function HeroProgressRing({
  completed,
  target,
  label,
  showTarget = true,
}: HeroProgressRingProps) {
  const r = 84;
  const circ = 2 * Math.PI * r;
  const ratio = target > 0 ? Math.min(1, Math.max(0, completed / target)) : 0;
  const dashOffset = circ * (1 - ratio);
  const angleRad = (-90 + 360 * ratio) * (Math.PI / 180);
  const dotX = 96 + r * Math.cos(angleRad);
  const dotY = 96 + r * Math.sin(angleRad);

  return (
    <div className="relative flex h-[192px] w-[192px] items-center justify-center">
      <svg
        width="192"
        height="192"
        viewBox="0 0 192 192"
        aria-hidden="true"
        className="absolute inset-0"
      >
        <circle
          cx="96"
          cy="96"
          r={r}
          fill="rgba(255, 255, 255, 0.025)"
          stroke="rgba(255, 255, 255, 0.22)"
          strokeWidth="1.2"
        />
        {ratio > 0 && (
          <>
            <circle
              cx="96"
              cy="96"
              r={r}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 96 96)"
            />
            <circle cx={dotX} cy={dotY} r="2" fill="#080B09" />
          </>
        )}
      </svg>

      <div className="relative z-[2] flex flex-col items-center text-center">
        <FlameFillIcon className="mb-1 h-8 w-8" />
        <div className="num text-[34px] leading-[1.05] font-bold tracking-[-0.03em] text-white">
          {completed}
          {showTarget && (
            <>
              {' '}
              <span className="text-[18px] font-medium text-white/60">
                / {target}
              </span>
            </>
          )}
        </div>
        <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">
          {label}
        </div>
      </div>
    </div>
  );
}
