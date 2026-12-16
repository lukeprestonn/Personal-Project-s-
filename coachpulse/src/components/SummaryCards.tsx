import { Gauge, Lock, ShieldAlert, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import type { AnalyticsResult, RiskAssessment } from '../types/checkin';
import { daysAgoLabel, formatSigned } from '../lib/format';
import { RiskPill } from './RiskPill';

function Card({ icon, title, badge, children }: { icon: ReactNode; title: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <header className="flex items-center justify-between gap-2 text-sm font-medium text-slate-500">
        <span className="flex items-center gap-1.5">
          {icon}
          {title}
        </span>
        {badge}
      </header>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Signals({ risk, empty }: { risk: RiskAssessment; empty: string }) {
  const top = [...risk.signals].sort((a, b) => b.points - a.points).slice(0, 3);
  if (risk.level === null) return <p className="mt-2 text-xs text-slate-400">{empty}</p>;
  if (top.length === 0) return <p className="mt-2 text-xs text-slate-500">No warning signals.</p>;
  return (
    <ul className="mt-2 space-y-1 text-xs text-slate-600">
      {top.map((s) => (
        <li key={s.label} className="flex gap-1.5">
          <span aria-hidden="true" className="text-slate-300">•</span>
          {s.label}
        </li>
      ))}
    </ul>
  );
}

export function SummaryCards({ analytics }: { analytics: AnalyticsResult }) {
  const { weight, fatigue, churn } = analytics;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Card icon={<Gauge size={15} />} title="Weight velocity">
        <p className="text-2xl font-semibold tabular-nums text-slate-900">
          {formatSigned(weight.velocityPerWeek, 2)}
          {weight.velocityPerWeek !== null && <span className="ml-1 text-sm font-normal text-slate-500">{weight.unit}/wk</span>}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {weight.velocityPctPerWeek !== null
            ? `${formatSigned(weight.velocityPctPerWeek, 2)}% bodyweight per week`
            : 'Needs 2+ weigh-ins over at least a week'}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {analytics.plateau && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-600/25">Plateau</span>}
          {analytics.rapidLoss && <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-600/20">Fast loss</span>}
        </div>
      </Card>

      <Card icon={<Zap size={15} />} title="Fatigue risk" badge={<RiskPill level={fatigue.level} />}>
        <p className="text-2xl font-semibold tabular-nums text-slate-900">
          {fatigue.score ?? '—'}
          {fatigue.score !== null && <span className="ml-1 text-sm font-normal text-slate-500">/ 100</span>}
        </p>
        <Signals risk={fatigue} empty="Needs sleep, stress, pumps or strength answers." />
      </Card>

      <Card
        icon={<ShieldAlert size={15} />}
        title="Stall / churn risk"
        badge={
          <span className="inline-flex items-center gap-1 text-xs font-normal text-slate-400">
            <Lock size={11} /> Coach only
          </span>
        }
      >
        <div className="flex items-baseline justify-between">
          <p className="text-2xl font-semibold tabular-nums text-slate-900">
            {churn.score ?? '—'}
            {churn.score !== null && <span className="ml-1 text-sm font-normal text-slate-500">/ 100</span>}
          </p>
          <RiskPill level={churn.level} />
        </div>
        <p className="mt-1 text-xs text-slate-500">Last check-in: {daysAgoLabel(analytics.daysSinceLastCheckIn)}</p>
        <Signals risk={churn} empty="No check-ins yet." />
      </Card>
    </div>
  );
}
