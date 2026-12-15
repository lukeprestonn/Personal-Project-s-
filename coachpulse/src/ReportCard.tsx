import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import type { ReportCardData } from './types/checkin';

type Props = {
  data: ReportCardData;
  takeaway: string;
  onTakeawayChange: (val: string) => void;
};

export default function ReportCard({ data, takeaway, onTakeawayChange }: Props) {
  const [copied, setCopied] = useState(false);

  const summaryText = [
    `${data.branding.businessName} — Weekly Recap for ${data.clientName}`,
    data.weeksOut !== null ? `Phase: ${data.weeksOut} Weeks Out` : null,
    data.weight.latest !== null
      ? `Weight: ${data.weight.latest} ${data.weight.unit}${
          data.weight.delta !== null
            ? ` (${data.weight.delta > 0 ? '+' : ''}${data.weight.delta} ${data.weight.unit} vs last check-in)`
            : ''
        }`
      : null,
    data.averages.sleepHours !== null ? `4-Wk Avg Sleep: ${data.averages.sleepHours} hrs` : null,
    data.averages.steps !== null ? `4-Wk Avg Steps: ${data.averages.steps.toLocaleString()}` : null,
    data.averages.cardioMinutes !== null ? `4-Wk Avg Cardio: ${data.averages.cardioMinutes} min` : null,
    data.averages.stressLevel !== null ? `4-Wk Avg Stress: ${data.averages.stressLevel}/10` : null,
    `Strength: ${data.strengthStatus}`,
    takeaway.trim() ? `\nCoach Takeaway:\n${takeaway.trim()}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  async function handleCopy() {
    await navigator.clipboard.writeText(summaryText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <span
            className="inline-block rounded px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white"
            style={{ backgroundColor: data.branding.accentColor }}
          >
            {data.branding.businessName}
          </span>
          <h3 className="mt-1.5 text-lg font-bold text-slate-900">
            Client Recap Card: {data.clientName}
          </h3>
          <p className="text-xs text-slate-500">
            {data.periodStart && data.periodEnd
              ? `${data.periodStart} to ${data.periodEnd}`
              : 'No dated check-ins yet'}
            {data.weeksOut !== null ? ` · ${data.weeksOut} weeks out` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          {copied ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
          {copied ? 'Copied for Athlete!' : 'Copy Recap Text'}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Current Weight</p>
          <p className="mt-0.5 text-lg font-bold text-slate-900">
            {data.weight.latest !== null ? `${data.weight.latest} ${data.weight.unit}` : '—'}
          </p>
          {data.weight.delta !== null && (
            <p className="text-xs text-slate-600">
              {data.weight.delta > 0 ? '+' : ''}
              {data.weight.delta} {data.weight.unit} wk/wk
            </p>
          )}
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <p className="text-xs text-slate-500">4-Wk Avg Sleep</p>
          <p className="mt-0.5 text-lg font-bold text-slate-900">
            {data.averages.sleepHours !== null ? `${data.averages.sleepHours}h` : '—'}
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <p className="text-xs text-slate-500">4-Wk Avg Steps</p>
          <p className="mt-0.5 text-lg font-bold text-slate-900">
            {data.averages.steps !== null ? data.averages.steps.toLocaleString() : '—'}
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <p className="text-xs text-slate-500">Strength / Pumps</p>
          <p className="mt-0.5 text-lg font-bold capitalize text-slate-900">
            {data.strengthStatus}
            {data.pumpsRating !== null ? ` · ${data.pumpsRating}/10` : ''}
          </p>
        </div>
      </div>

      <div className="mt-4">
        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
          Coach Takeaway & Next Week Adjustments
        </label>
        <textarea
          rows={3}
          value={takeaway}
          onChange={(e) => onTakeawayChange(e.target.value)}
          placeholder="Write your feedback & macro/cardio adjustments for the athlete here..."
          className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
        />
      </div>
    </div>
  );
}