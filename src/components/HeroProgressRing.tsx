import { FlameFillIcon } from './ForgeIcons';

interface HeroProgressRingProps {
  completed: number;
  target: number;
  label: string;
  showTarget?: boolean;
  accentColor?: string;
}

export function HeroProgressRing({
  completed,
  target,
  label,
  showTarget = true,
  accentColor = '#FFFFFF',
}: HeroProgressRingProps) {
  const r = 84;
  const circ = 2 * Math.PI * r;
  const ratio = target > 0 ? Math.min(1, Math.max(0, completed / target)) : 0;
  const dashOffset = circ * (1 - ratio);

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
        <circle
          cx="96"
          cy="96"
          r={r}
          fill="none"
          stroke={accentColor}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 96 96)"
          style={{
            opacity: ratio > 0 ? 1 : 0,
            transition:
              'stroke-dashoffset 650ms cubic-bezier(0.22, 1, 0.36, 1), stroke 400ms ease, opacity 250ms ease',
          }}
        />
        <g
          style={{
            transform: `rotate(${ratio * 360}deg)`,
            transformOrigin: '96px 96px',
            opacity: ratio > 0 ? 1 : 0,
            transition:
              'transform 650ms cubic-bezier(0.22, 1, 0.36, 1), opacity 250ms ease',
          }}
        >
          <circle cx="96" cy={96 - r} r="2" fill="#080B09" />
        </g>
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
