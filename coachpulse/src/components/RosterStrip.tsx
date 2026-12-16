import { ArrowDownUp, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { attentionScore, NEEDS_ATTENTION_AT, type RosterRow } from '../lib/roster';
import { daysAgoLabel, formatNumber, formatSigned, tint } from '../lib/format';
import { RiskPill } from './RiskPill';

type Props = { rows: RosterRow[]; selectedId: string | null; onSelect: (id: string) => void; accent: string };
type Sort = 'attention' | 'name';

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || '?';

export function RosterStrip({ rows, selectedId, onSelect, accent }: Props) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('attention');

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = rows.filter((row) => row.client.name.toLowerCase().includes(q));
    const byName = (a: RosterRow, b: RosterRow) => a.client.name.localeCompare(b.client.name);
    return filtered.sort(
      sort === 'name' ? byName : (a, b) => attentionScore(b.analytics) - attentionScore(a.analytics) || byName(a, b),
    );
  }, [rows, query, sort]);

  const needAttention = rows.filter((row) => attentionScore(row.analytics) >= NEEDS_ATTENTION_AT).length;

  return (
    <section aria-label="Client roster" className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="space-y-3 border-b border-slate-100 p-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Users size={15} className="text-slate-400" /> Roster
            <span className="font-normal text-slate-400">({rows.length})</span>
          </h2>
          <button
            type="button"
            onClick={() => setSort((s) => (s === 'attention' ? 'name' : 'attention'))}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100"
            title="Change sort order"
          >
            <ArrowDownUp size={12} />
            {sort === 'attention' ? 'Needs attention' : 'A–Z'}
          </button>
        </div>
        <label className="relative block">
          <span className="sr-only">Search clients</span>
          <Search size={14} className="pointer-events-none absolute left-2.5 top-2.5 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search clients"
            className="w-full rounded-lg border border-slate-200 py-2 pl-8 pr-3 text-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
          />
        </label>
        {needAttention > 0 && (
          <p className="text-xs font-medium text-amber-700">
            {needAttention} {needAttention === 1 ? 'client needs' : 'clients need'} attention
          </p>
        )}
      </header>

      {visible.length === 0 ? (
        <p className="p-4 text-sm text-slate-400">{rows.length === 0 ? 'No clients yet.' : 'No matches.'}</p>
      ) : (
        <ul className="flex gap-2 overflow-x-auto p-2 lg:max-h-[calc(100vh-18rem)] lg:flex-col lg:gap-1 lg:overflow-y-auto lg:overflow-x-hidden">
          {visible.map(({ client, analytics }) => {
            const selected = client.id === selectedId;
            const { weight, fatigue, churn } = analytics;
            const flags = [
              fatigue.level && fatigue.level !== 'low' ? <RiskPill key="f" level={fatigue.level} label="Fatigue" /> : null,
              churn.level && churn.level !== 'low' ? <RiskPill key="c" level={churn.level} label="Stall/churn" /> : null,
              analytics.plateau ? (
                <span key="p" className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-500/10">
                  Plateau
                </span>
              ) : null,
            ].filter(Boolean);
            return (
              <li key={client.id} className="min-w-[230px] lg:min-w-0">
                <button
                  type="button"
                  onClick={() => onSelect(client.id)}
                  aria-current={selected ? 'true' : undefined}
                  className="w-full rounded-lg border p-2.5 text-left transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-slate-400"
                  style={selected ? { borderColor: accent, backgroundColor: tint(accent, 0.07) } : { borderColor: 'transparent' }}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold"
                      style={{ backgroundColor: tint(accent, 0.14), color: '#1e293b' }}
                      aria-hidden="true"
                    >
                      {initials(client.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{client.name}</p>
                      <p className="truncate text-xs tabular-nums text-slate-500">
                        {weight.latest !== null ? `${formatNumber(weight.latest)} ${weight.unit}` : 'No weigh-ins'}
                        {weight.delta !== null && ` (${formatSigned(weight.delta)})`}
                        {` · ${analytics.checkInCount} check-in${analytics.checkInCount === 1 ? '' : 's'}`}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-slate-400">{daysAgoLabel(analytics.daysSinceLastCheckIn)}</span>
                  </div>
                  {flags.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">{flags}</div>
                  ) : (
                    analytics.checkInCount > 0 && <p className="mt-1.5 text-xs text-emerald-600">On track</p>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
