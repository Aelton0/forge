import { DropFillIcon } from './ForgeIcons';

interface WaterLiquidCardProps {
  amountMl: number;
  targetMl: number;
  ratio: number;
  onAdjust: (deltaMl: number) => void;
}

export function WaterLiquidCard({
  amountMl,
  targetMl,
  ratio,
  onAdjust,
}: WaterLiquidCardProps) {
  const pct = Math.min(100, Math.max(0, Math.round(ratio * 100)));
  const goalReached = ratio >= 1;
  const hasWater = pct > 0;

  const fillGradient = goalReached
    ? 'linear-gradient(90deg, rgba(158, 232, 56, 0.14) 0%, rgba(158, 232, 56, 0.28) 100%)'
    : 'linear-gradient(90deg, rgba(72, 186, 218, 0.14) 0%, rgba(112, 216, 240, 0.28) 100%)';

  const waveFill = goalReached
    ? 'rgba(158, 232, 56, 0.28)'
    : 'rgba(112, 216, 240, 0.28)';

  const meniscusStroke = goalReached
    ? 'rgba(210, 250, 150, 0.5)'
    : 'rgba(210, 245, 255, 0.45)';

  const iconColor = goalReached
    ? '#9EE838'
    : hasWater
      ? '#7DD8EE'
      : 'rgba(228, 235, 229, 0.72)';

  return (
    <div
      data-gl-glass="card"
      className="frosted-card relative overflow-hidden px-4 py-3.5"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-[1]"
        style={{
          width: `${pct}%`,
          opacity: hasWater ? 1 : 0,
          background: fillGradient,
          borderTop: '1px solid rgba(255, 255, 255, 0.22)',
          transition:
            'width 750ms cubic-bezier(0.22, 1, 0.36, 1), opacity 350ms ease, background 500ms ease',
        }}
      >
        <svg
          viewBox="0 0 18 160"
          preserveAspectRatio="none"
          className="water-wave-anim pointer-events-none absolute -right-[11px] top-0 h-[135%] w-[12px]"
          style={{
            opacity: hasWater && pct < 100 ? 1 : 0,
            transition: 'opacity 400ms ease',
          }}
        >
          <path
            d="M0,0 L4,0 Q13,20 4,40 T4,80 T4,120 T4,160 L0,160 Z"
            fill={waveFill}
          />
          <path
            d="M4,0 Q13,20 4,40 T4,80 T4,120 T4,160"
            fill="none"
            stroke={meniscusStroke}
            strokeWidth="1.4"
          />
        </svg>
      </div>

      <div className="relative z-[2] flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-300"
            style={{
              backgroundColor: goalReached
                ? 'rgba(158, 232, 56, 0.16)'
                : hasWater
                  ? 'rgba(125, 216, 238, 0.16)'
                  : 'rgba(255, 255, 255, 0.07)',
              color: iconColor,
            }}
          >
            <DropFillIcon className="h-[22px] w-[22px]" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-semibold text-white">Água</span>
              {goalReached && (
                <span className="rounded-full bg-[#9EE838]/20 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#9EE838]">
                  Meta!
                </span>
              )}
            </div>
            <div className="num mt-0.5 truncate text-[12px] text-[var(--text-secondary)]">
              {amountMl} / {targetMl} ml · {pct}%
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            data-gl-glass="circle"
            disabled={amountMl <= 0}
            onClick={() => onAdjust(-250)}
            aria-label="Remover 250 ml de água"
            className="liquid-circle num flex h-[46px] w-[46px] items-center justify-center text-[11px] font-semibold text-white disabled:opacity-40"
          >
            −250
          </button>
          <button
            type="button"
            data-gl-glass="circle"
            onClick={() => onAdjust(250)}
            aria-label="Adicionar 250 ml de água"
            className="liquid-circle num flex h-[46px] w-[46px] items-center justify-center text-[11px] font-semibold text-white"
          >
            +250
          </button>
        </div>
      </div>
    </div>
  );
}
