type Props = { values: (number | null)[]; color: string };

const W = 120;
const H = 32;

/** Tiny trend line. Missing values leave a gap rather than being interpolated. */
export function Sparkline({ values, color }: Props) {
  const present = values.filter((v): v is number => v !== null);
  if (present.length < 2) {
    return <div className="grid h-8 place-items-center text-xs text-slate-300">Not enough data</div>;
  }
  const min = Math.min(...present);
  const max = Math.max(...present);
  const x = (i: number) => 4 + (i / Math.max(1, values.length - 1)) * (W - 8);
  const y = (v: number) => (max === min ? H / 2 : 4 + (1 - (v - min) / (max - min)) * (H - 8));

  const dots = values.flatMap((value, i) => (value === null ? [] : [{ i, cx: x(i), cy: y(value), gap: i > 0 && values[i - 1] === null }]));
  const d = dots.map((dot, n) => `${n === 0 || dot.gap ? 'M' : 'L'}${dot.cx.toFixed(1)} ${dot.cy.toFixed(1)}`).join(' ');
  const last = dots.at(-1);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-8 w-full" aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {last && <circle cx={last.cx} cy={last.cy} r="3" fill={color} />}
    </svg>
  );
}
