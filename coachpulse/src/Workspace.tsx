import { Braces, ChevronDown, Plus, Settings } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Drawer } from './components/Drawer';
import { RosterStrip } from './components/RosterStrip';
import { Sparkline } from './components/Sparkline';
import { SummaryCards } from './components/SummaryCards';
import { TrendChart } from './components/TrendChart';
import { ReportCard } from './ReportCard';
import { buildReportCard, toTimeline } from './lib/analytics';
import { formatDate, formatNumber, readableOn, safeAccent, todayISO } from './lib/format';
import { buildRosterRows, type RosterClient } from './lib/roster';
import type { AnalyticsSettings, CoachBranding, ISODate } from './types/checkin';

type Props = {
  branding: CoachBranding;
  roster: RosterClient[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Threshold overrides from coach_settings.thresholds. */
  settings?: Partial<AnalyticsSettings>;
  /** Override "today" (useful for tests and reproducing past reports). */
  asOf?: ISODate;
  /** Your existing paste / CSV import UI. */
  importSlot?: ReactNode;
  /** Your existing <CoachSettingsPanel />. Opens in a drawer. */
  settingsSlot?: ReactNode;
  /** Anything JSON-serializable; shown in the "Parsed JSON" drawer when provided. */
  parsedPreview?: unknown;
  /** Header actions, e.g. a sign-out button. */
  headerActions?: ReactNode;
};

const BIOFEEDBACK = [
  { key: 'sleepHours', label: 'Sleep', format: (v: number) => `${formatNumber(v)} h` },
  { key: 'stressLevel', label: 'Stress', format: (v: number) => `${formatNumber(v)}/10` },
  { key: 'pumpsRating', label: 'Pumps', format: (v: number) => `${formatNumber(v, 0)}/10` },
  { key: 'steps', label: 'Steps', format: (v: number) => Math.round(v).toLocaleString('en-US') },
] as const;

export function Workspace({
  branding, roster, selectedId, onSelect, settings, asOf, importSlot, settingsSlot, parsedPreview, headerActions,
}: Props) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [jsonOpen, setJsonOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(roster.length === 0);
  const [takeaways, setTakeaways] = useState<Record<string, string>>({});

  const accent = safeAccent(branding.accentColor);
  const business = branding.businessName.trim() || 'CoachPulse';
  const today = asOf ?? todayISO();

  const rows = useMemo(() => buildRosterRows(roster, today, settings), [roster, today, settings]);
  const selected = rows.find((r) => r.client.id === selectedId) ?? rows[0] ?? null;

  const timeline = useMemo(() => (selected ? toTimeline(selected.client.checkIns).slice(-8) : []), [selected]);
  const reportData = useMemo(() => {
    if (!selected) return null;
    const data = buildReportCard({
      clientName: selected.client.name,
      checkIns: selected.client.checkIns,
      branding,
      asOf: today,
      settings,
    });
    return { ...data, takeaway: takeaways[selected.client.id] ?? null };
  }, [selected, branding, today, settings, takeaways]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
          <span className="grid size-9 place-items-center rounded-lg text-sm font-bold" style={{ backgroundColor: accent, color: readableOn(accent) }} aria-hidden="true">
            {business.charAt(0).toUpperCase()}
          </span>
          <div className="mr-auto min-w-0">
            <h1 className="truncate text-base font-semibold leading-tight">{business}</h1>
            <p className="text-xs text-slate-500">Check-in dashboard · powered by CoachPulse</p>
          </div>
          {parsedPreview !== undefined && (
            <button type="button" onClick={() => setJsonOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
              <Braces size={16} /> <span className="hidden sm:inline">Show parsed JSON</span>
            </button>
          )}
          {settingsSlot !== undefined && (
            <button type="button" onClick={() => setSettingsOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <Settings size={16} /> <span className="hidden sm:inline">Brand &amp; thresholds</span>
            </button>
          )}
          {headerActions}
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-5 px-4 py-5 sm:px-6 grid-cols-[minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)] print:block print:p-0">
        <aside className="min-w-0 lg:sticky lg:top-20 lg:self-start print:hidden">
          <RosterStrip rows={rows} selectedId={selected?.client.id ?? null} onSelect={onSelect} accent={accent} />
        </aside>

        <main className="min-w-0 space-y-5 print:space-y-0">
          {importSlot !== undefined && (
            <section className="rounded-xl border border-slate-200 bg-white shadow-sm print:hidden">
              <button
                type="button"
                onClick={() => setImportOpen((o) => !o)}
                aria-expanded={importOpen}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold"
              >
                <span className="flex items-center gap-1.5"><Plus size={15} className="text-slate-400" /> Add check-ins</span>
                <ChevronDown size={16} className={`text-slate-400 transition ${importOpen ? 'rotate-180' : ''}`} />
              </button>
              {importOpen && <div className="border-t border-slate-100 p-4">{importSlot}</div>}
            </section>
          )}

          {!selected || !reportData ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 print:hidden">
              Add your first client check-in to see trends and a recap card.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2 print:hidden">
                <h2 className="text-xl font-bold tracking-tight">{selected.client.name}</h2>
                <p className="text-sm text-slate-500">
                  {selected.analytics.checkInCount} check-in{selected.analytics.checkInCount === 1 ? '' : 's'}
                  {reportData.periodEnd && ` · latest ${formatDate(reportData.periodEnd, true)}`}
                  {reportData.weeksOut !== null && ` · ${reportData.weeksOut} weeks out`}
                </p>
              </div>
              {selected.analytics.undatedCount > 0 && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 print:hidden">
                  {selected.analytics.undatedCount} check-in{selected.analytics.undatedCount === 1 ? ' has' : 's have'} no date and {selected.analytics.undatedCount === 1 ? 'is' : 'are'} excluded from analytics.
                </p>
              )}

              <div className="print:hidden"><SummaryCards analytics={selected.analytics} /></div>

              <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
                <header className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Weight trend</h3>
                  <p className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ backgroundColor: accent }} /> 3-check-in average</span>
                    <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full border border-slate-500 bg-white" /> Weigh-in</span>
                  </p>
                </header>
                <TrendChart points={selected.analytics.weight.points} unit={selected.analytics.weight.unit} accent={accent} />
                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 md:grid-cols-4">
                  {BIOFEEDBACK.map(({ key, label, format }) => {
                    const series = timeline.map((c) => c[key]);
                    const latest = series.filter((v): v is number => v !== null).at(-1);
                    return (
                      <div key={key}>
                        <p className="flex items-baseline justify-between text-xs text-slate-500">
                          {label}
                          <span className="text-sm font-semibold tabular-nums text-slate-900">{latest === undefined ? '—' : format(latest)}</span>
                        </p>
                        <Sparkline values={series} color={accent} />
                      </div>
                    );
                  })}
                </div>
              </section>

              <section aria-label="Client recap" className="print:m-0">
                <h3 className="mb-3 text-sm font-semibold print:hidden">Client recap</h3>
                <ReportCard
                  key={selected.client.id}
                  data={reportData}
                  onTakeawayChange={(value) => setTakeaways((t) => ({ ...t, [selected.client.id]: value }))}
                />
              </section>
            </>
          )}
        </main>
      </div>

      <Drawer open={settingsOpen} title="Brand & thresholds" onClose={() => setSettingsOpen(false)}>{settingsSlot}</Drawer>
      <Drawer open={jsonOpen} title="Parsed JSON" onClose={() => setJsonOpen(false)}>
        <pre className="overflow-auto rounded-lg bg-slate-900 p-3 text-xs leading-relaxed text-slate-100">
          {JSON.stringify(parsedPreview, null, 2)}
        </pre>
      </Drawer>
    </div>
  );
}
