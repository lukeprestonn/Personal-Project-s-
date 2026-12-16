import type { RiskLevel } from '../types/checkin';
import { RISK_LABEL } from '../lib/format';

const TONES: Record<RiskLevel, string> = {
  low: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  moderate: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  high: 'bg-red-50 text-red-700 ring-red-600/20',
};

export function RiskPill({ level, label }: { level: RiskLevel | null; label?: string }) {
  const tone = level ? TONES[level] : 'bg-slate-100 text-slate-500 ring-slate-500/10';
  const text = level ? RISK_LABEL[level] : 'No data';
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tone}`}>
      {label ? `${label}: ` : ''}
      {text}
    </span>
  );
}
