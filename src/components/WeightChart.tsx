import type { WeekWeightSummary } from '../domain/signals';

interface WeightChartProps {
  metrics: WeekWeightSummary[];
  baseWeightKg: number;
}

export function WeightChart({ metrics, baseWeightKg }: WeightChartProps) {
  const points = metrics.filter((m) => m.averageKg !== null);

  if (points.length === 0) {
    return (
      <div className="flex h-36 items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 px-4 text-center text-xs text-zinc-400">
        Registre sua primeira pesagem para visualizar a curva de tendência semanal.
      </div>
    );
  }

  const allValues = [baseWeightKg, ...points.map((p) => p.averageKg as number)];
  const minVal = Math.floor((Math.min(...allValues) - 0.5) * 2) / 2;
  const maxVal = Math.ceil((Math.max(...allValues) + 0.5) * 2) / 2;
  const range = Math.max(1, maxVal - minVal);

  const width = 320;
  const height = 130;
  const padX = 22;
  const padY = 16;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const toY = (val: number) => padY + ((maxVal - val) / range) * innerH;
  const toX = (idx: number, total: number) =>
    total <= 1 ? padX + innerW / 2 : padX + (idx / (total - 1)) * innerW;

  const chartNodes = [
    { label: 'Base', value: baseWeightKg },
    ...points.map((p) => ({
      label: `S${p.weekNumber}`,
      value: p.averageKg as number,
    })),
  ];

  const polylinePoints = chartNodes
    .map((n, i) => `${toX(i, chartNodes.length)},${toY(n.value)}`)
    .join(' ');

  return (
    <div className="rounded-2xl border border-zinc-800/80 bg-[#14171C] p-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-36 w-full overflow-visible"
        role="img"
        aria-label="Gráfico de tendência de peso semanal"
      >
        {/* Base line */}
        <line
          x1={padX}
          y1={toY(baseWeightKg)}
          x2={width - padX}
          y2={toY(baseWeightKg)}
          stroke="#3F3F46"
          strokeDasharray="4 4"
          strokeWidth="1"
        />

        {/* Trend line */}
        <polyline
          fill="none"
          stroke="#F59E0B"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePoints}
        />

        {chartNodes.map((node, i) => {
          const cx = toX(i, chartNodes.length);
          const cy = toY(node.value);
          return (
            <g key={node.label}>
              <circle
                cx={cx}
                cy={cy}
                r="4"
                fill={i === 0 ? '#71717A' : '#F59E0B'}
                stroke="#0B0D10"
                strokeWidth="1.5"
              />
              <text
                x={cx}
                y={cy - 9}
                textAnchor="middle"
                className="fill-zinc-300 text-[9px] font-medium tabular-nums"
              >
                {node.value.toFixed(1)}
              </text>
              <text
                x={cx}
                y={height - 2}
                textAnchor="middle"
                className="fill-zinc-500 text-[9px]"
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
