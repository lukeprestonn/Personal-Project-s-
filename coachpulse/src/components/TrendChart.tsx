import { useId } from 'react';
import type { TrendPoint, WeightUnit } from '../types/checkin';
import { formatDate, formatNumber } from '../lib/format';

type Props = {
  points: TrendPoint[];
  unit: WeightUnit;
  accent: string;
  /** Sparkline-style: no axes or labels. */
  compact?: boolean;
  className?: string;
};

const W = 640;
const H = 240;
const dayNum = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

export function TrendChart({ points, unit, accent, compact = false, className = '' }: Props) {
  const gradientId = `fill-${useId().replace(/:/g, '')}`;

  if (points.length === 0) {
    return (
      <div className={`grid h-40 place-items-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-400 ${className}`}>
        No weigh-ins yet
      </div>
    );
  }

  const pad = compact ? { l: 10, r: 10, t: 12, b: 12 } : { l: 48, r: 18, t: 14, b: 30 };
  const days = points.map((p) => dayNum(p.date));
  const minX = Math.min(...days);
  const maxX = Math.max(...days);
  const values = points.flatMap((p) => [p.weight, p.rollingAvg]);
  const spread = Math.max(...values) - Math.min(...values);
  const margin = Math.max(spread * 0.15, 0.5);
  const minY = Math.min(...values) - margin;
  const maxY = Math.max(...values) + margin;

  const x = (day: number) =>
    maxX === minX ? (pad.l + W - pad.r) / 2 : pad.l + ((day - minX) / (maxX - minX)) * (W - pad.l - pad.r);
  const y = (value: number) => pad.t + (1 - (value - minY) / (maxY - minY)) * (H - pad.t - pad.b);

  const coords = points.map((point, i) => ({
    point,
    cx: x(days[i] ?? minX),
    yWeight: y(point.weight),
    yAvg: y(point.rollingAvg),
  }));
  const first = coords[0];
  const last = coords.at(-1);
  if (!first || !last) return null;

  const path = (key: 'yWeight' | 'yAvg') =>
    coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.cx.toFixed(1)} ${c[key].toFixed(1)}`).join(' ');
  const areaPath = `${path('yAvg')} L${last.cx.toFixed(1)} ${H - pad.b} L${first.cx.toFixed(1)} ${H - pad.b} Z`;

  const yTicks = Array.from({ length: 4 }, (_, i) => minY + ((maxY - minY) * i) / 3);
  const labelIndexes = [...new Set([0, Math.floor((coords.length - 1) / 2), coords.length - 1])];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={`h-auto w-full ${className}`}
      role="img"
      aria-label={`Weight trend over ${points.length} weigh-ins, latest ${formatNumber(last.point.weight)} ${unit}`}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0.18" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </linearGradient>
      </defs>

      {!compact &&
        yTicks.map((tick) => (
          <g key={tick}>
            <line x1={pad.l} x2={W - pad.r} y1={y(tick)} y2={y(tick)} stroke="#e2e8f0" strokeDasharray="3 4" />
            <text x={pad.l - 8} y={y(tick) + 4} textAnchor="end" fontSize="11" fill="#64748b">
              {formatNumber(tick)}
            </text>
          </g>
        ))}

      {coords.length > 1 && <path d={areaPath} fill={`url(#${gradientId})`} />}
      {coords.length > 1 && (
        <path d={path('yWeight')} fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 3" strokeLinejoin="round" />
      )}
      {coords.length > 1 && (
        <path d={path('yAvg')} fill="none" stroke={accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      )}

      {coords.map((c) => (
        <circle key={c.point.date} cx={c.cx} cy={c.yWeight} r={compact ? 3 : 4} fill="#fff" stroke="#64748b" strokeWidth="1.5">
          <title>{`${formatDate(c.point.date, true)}: ${formatNumber(c.point.weight)} ${unit} (avg ${formatNumber(c.point.rollingAvg)})`}</title>
        </circle>
      ))}
      <circle cx={last.cx} cy={last.yAvg} r={compact ? 4 : 5} fill={accent} stroke="#fff" strokeWidth="2" />

      {!compact &&
        labelIndexes.map((index) => {
          const c = coords[index];
          if (!c) return null;
          const anchor = index === 0 && coords.length > 1 ? 'start' : index === coords.length - 1 && coords.length > 1 ? 'end' : 'middle';
          return (
            <text key={c.point.date} x={c.cx} y={H - 8} textAnchor={anchor} fontSize="11" fill="#64748b">
              {formatDate(c.point.date)}
            </text>
          );
        })}
    </svg>
  );
}
