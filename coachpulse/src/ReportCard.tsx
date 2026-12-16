import {
  Brain, Check, ClipboardCheck, Copy, Dumbbell, Flame, Footprints, Minus, Moon, Printer, TrendingDown, TrendingUp,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { TrendChart } from './components/TrendChart';
import {
  buildRecapText, copyToClipboard, formatNumber, formatPeriod, formatSigned, formatWhole,
  readableOn, safeAccent, STRENGTH_LABEL, tint,
} from './lib/format';
import type { ReportCardData } from './types/checkin';

type Props = {
  data: ReportCardData;
  /** Called on every edit so the parent can persist the takeaway. */
  onTakeawayChange?: (value: string) => void;
};

const MAX_TAKEAWAY = 600;
type CopyState = 'idle' | 'copied' | 'failed';

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="flex items-center gap-1.5 text-xs text-slate-500">{icon}{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{value}</p>
    </div>
  );
}

/**
 * Client-facing recap. It only receives ReportCardData, which has no churn or
 * risk fields, so coach-only data cannot reach this component.
 */
export function ReportCard({ data, onTakeawayChange }: Props) {
  const [takeaway, setTakeaway] = useState(data.takeaway ?? '');
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [logoFailed, setLogoFailed] = useState(false);

  const accent = safeAccent(data.branding.accentColor);
  const ink = readableOn(accent);
  const business = data.branding.businessName.trim() || 'Your coach';
  const { weight, averages } = data;
  const DeltaIcon = weight.delta === null || weight.delta === 0 ? Minus : weight.delta < 0 ? TrendingDown : TrendingUp;

  const stats = [
    { key: 'adherence', icon: <ClipboardCheck size={13} />, label: 'Adherence', value: averages.adherencePct !== null ? `${formatNumber(averages.adherencePct, 0)}%` : null },
    { key: 'sleep', icon: <Moon size={13} />, label: 'Sleep', value: averages.sleepHours !== null ? `${formatNumber(averages.sleepHours)} h` : null },
    { key: 'steps', icon: <Footprints size={13} />, label: 'Steps', value: averages.steps !== null ? formatWhole(averages.steps) : null },
    { key: 'cardio', icon: <Flame size={13} />, label: 'Cardio', value: averages.cardioMinutes !== null ? `${formatNumber(averages.cardioMinutes, 0)} min` : null },
    { key: 'stress', icon: <Brain size={13} />, label: 'Stress', value: averages.stressLevel !== null ? `${formatNumber(averages.stressLevel)}/10` : null },
  ].flatMap((s) => (s.value === null ? [] : [{ ...s, value: s.value }]));

  const update = (value: string) => {
    setTakeaway(value);
    onTakeawayChange?.(value);
  };

  const copy = async () => {
    const ok = await copyToClipboard(buildRecapText(data, takeaway));
    setCopyState(ok ? 'copied' : 'failed');
    window.setTimeout(() => setCopyState('idle'), 2200);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
        <span role="status" className="mr-auto text-xs text-slate-500">
          {copyState === 'copied' && 'Recap text copied'}
          {copyState === 'failed' && 'Copy failed. Select and copy manually.'}
        </span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          {copyState === 'copied' ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
          Copy recap text
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium shadow-sm hover:opacity-90"
          style={{ backgroundColor: accent, color: ink }}
        >
          <Printer size={15} /> Print / save PDF
        </button>
      </div>

      <article
        aria-label={`Weekly recap for ${data.clientName}`}
        className="mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md [print-color-adjust:exact] print:max-w-none print:rounded-none print:border-0 print:shadow-none"
      >
        <header className="flex items-center justify-between gap-3 px-6 py-4" style={{ backgroundColor: accent, color: ink }}>
          <div className="flex min-w-0 items-center gap-3">
            {data.branding.logoUrl && !logoFailed ? (
              <img
                src={data.branding.logoUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="size-9 rounded-md bg-white/90 object-contain p-0.5"
              />
            ) : (
              <span className="grid size-9 place-items-center rounded-md text-base font-bold" style={{ backgroundColor: 'rgba(255,255,255,0.2)' }} aria-hidden="true">
                {business.charAt(0).toUpperCase()}
              </span>
            )}
            <p className="truncate text-sm font-semibold tracking-wide">{business}</p>
          </div>
          <p className="shrink-0 text-xs font-medium uppercase tracking-widest opacity-80">Weekly recap</p>
        </header>

        <div className="space-y-5 p-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="text-2xl font-bold tracking-tight text-slate-900">{data.clientName}</h3>
              <p className="text-sm text-slate-500">{formatPeriod(data.periodStart, data.periodEnd)}</p>
            </div>
            {data.weeksOut !== null && (
              <span className="rounded-full px-3 py-1 text-sm font-semibold" style={{ backgroundColor: tint(accent, 0.12), color: '#1e293b' }}>
                {formatNumber(data.weeksOut, data.weeksOut % 1 === 0 ? 0 : 1)} weeks out
              </span>
            )}
          </div>

          <section aria-label="Weight" className="grid items-center gap-4 sm:grid-cols-[auto_1fr]">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Current weight</p>
              <p className="mt-1 text-4xl font-bold tabular-nums text-slate-900">
                {formatNumber(weight.latest)}
                {weight.latest !== null && <span className="ml-1 text-lg font-medium text-slate-500">{weight.unit}</span>}
              </p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                {weight.delta !== null && (
                  <span className="inline-flex items-center gap-1 font-medium">
                    <DeltaIcon size={15} style={{ color: accent }} />
                    {formatSigned(weight.delta)} {weight.unit} vs last
                  </span>
                )}
                {weight.velocityPerWeek !== null && (
                  <span className="tabular-nums">{formatSigned(weight.velocityPerWeek, 2)} {weight.unit}/wk trend</span>
                )}
              </div>
            </div>
            <TrendChart points={weight.points} unit={weight.unit} accent={accent} compact className="mx-auto max-h-32" />
          </section>

          {stats.length > 0 && (
            <section aria-label="Averages">
              <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Averages · last 4 check-ins</h4>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {stats.map((s) => <Stat key={s.key} icon={s.icon} label={s.label} value={s.value} />)}
              </div>
            </section>
          )}

          {(data.strengthStatus !== 'unknown' || data.pumpsRating !== null) && (
            <section aria-label="Training" className="grid grid-cols-2 gap-2">
              {data.strengthStatus !== 'unknown' && (
                <Stat icon={<Dumbbell size={13} />} label="Strength" value={STRENGTH_LABEL[data.strengthStatus]} />
              )}
              {data.pumpsRating !== null && (
                <Stat icon={<Dumbbell size={13} />} label="Pumps" value={`${formatNumber(data.pumpsRating, 0)}/10`} />
              )}
            </section>
          )}

          <section aria-label="Coach takeaway" className="rounded-xl border-l-4 bg-slate-50 p-4" style={{ borderColor: accent }}>
            <label htmlFor="coach-takeaway" className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Coach takeaway
            </label>
            <textarea
              id="coach-takeaway"
              value={takeaway}
              maxLength={MAX_TAKEAWAY}
              rows={3}
              onChange={(e) => update(e.target.value)}
              placeholder="Add a short note for this week..."
              className="mt-1.5 w-full resize-y rounded-lg border border-slate-200 bg-white p-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none print:hidden"
            />
            <p className="mt-1 text-right text-xs text-slate-400 print:hidden">{takeaway.length}/{MAX_TAKEAWAY}</p>
            {takeaway.trim() && <p className="mt-1.5 hidden whitespace-pre-wrap text-sm text-slate-800 print:block">{takeaway}</p>}
          </section>
        </div>

        <footer className="border-t border-slate-100 px-6 py-3 text-center text-xs text-slate-400">
          Prepared by {business}
        </footer>
      </article>
    </div>
  );
}
