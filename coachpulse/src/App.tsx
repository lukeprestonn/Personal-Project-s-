import type { Session } from '@supabase/supabase-js';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  LogOut,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import AuthGate from './AuthGate';
import ReportCard from './ReportCard';
import { analyzeClient, buildReportCard } from './lib/analytics';
import { parseCheckInText } from './lib/parsers';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type { ParsedCheckIn, RiskLevel } from './types/checkin';
import type { Database as DB } from './types/database';

const SAMPLE = `11 WEEKS OUT-MAY 20
CURRENT WEIGHT: 177.0
WEIGHT LOSS/GAIN FROM PREVIOUS WEEK: -0.6
CARDIO DURATION: 40 min, 7k steps
HOW WAS SLEEP?: 8 hours/night
HOW ARE YOUR PUMPS?: 7/10
HOW IS YOUR STRENGTH? Not decreasing yet
HOW ARE STRESS LEVELS? 3/10`;

type ClientOption = {
  id: string;
  name: string;
};

type CheckInRow = DB['public']['Tables']['check_ins']['Row'];

function rowToParsedCheckIn(row: CheckInRow, clientName: string): ParsedCheckIn {
  return {
    source: row.source,
    clientName,
    checkInDate: row.check_in_date,
    weeksOut: row.weeks_out,
    bodyweight: row.bodyweight,
    weightUnit: row.weight_unit,
    reportedWeightDelta: row.reported_weight_delta,
    adherencePct: row.adherence_pct,
    sleepHours: row.sleep_hours,
    stressLevel: row.stress_level,
    cardioMinutes: row.cardio_minutes,
    steps: row.steps,
    pumpsRating: row.pumps_rating,
    strengthStatus: row.strength_status,
    tags: row.tags ?? {},
    warnings: [],
    rawText: row.raw_text,
  };
}

function riskBadgeStyle(level: RiskLevel | null): string {
  if (level === 'high') return 'bg-red-100 text-red-800 border-red-200';
  if (level === 'moderate') return 'bg-amber-100 text-amber-800 border-amber-200';
  if (level === 'low') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(
    supabase ? undefined : null
  );
  const [text, setText] = useState(SAMPLE);

  const [clients, setClients] = useState<ClientOption[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [newClientName, setNewClientName] = useState('');
  const [addingClient, setAddingClient] = useState(false);

  const [history, setHistory] = useState<CheckInRow[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [takeaway, setTakeaway] = useState('');

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  // Ensure coach row exists and load this coach's clients
  useEffect(() => {
    if (!supabase || !session?.user) return;
    const db = supabase;
    const user = session.user;

    async function loadCoachAndClients() {
      await db.from('coaches').upsert({
        id: user.id,
        email: user.email ?? null,
      });

      const { data, error } = await db
        .from('clients')
        .select('id, name')
        .eq('coach_id', user.id)
        .order('name', { ascending: true });

      if (!error && data) {
        setClients(data);
        const firstClient = data[0];
        if (firstClient) {
          setSelectedClientId((prev) => prev || firstClient.id);
        }
      }
    }

    loadCoachAndClients();
  }, [session]);

  const loadClientHistory = useCallback(async (clientId: string) => {
    if (!supabase || !clientId) {
      setHistory([]);
      return;
    }

    setLoadingHistory(true);
    const { data, error } = await supabase
      .from('check_ins')
      .select('*')
      .eq('client_id', clientId)
      .order('check_in_date', { ascending: false });

    setLoadingHistory(false);
    if (!error && data) {
      setHistory(data);
    }
  }, []);

  useEffect(() => {
    loadClientHistory(selectedClientId);
  }, [selectedClientId, loadClientHistory]);

  async function handleAddClient(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !session?.user || !newClientName.trim()) return;

    setAddingClient(true);
    setStatusMsg(null);

    const { data, error } = await supabase
      .from('clients')
      .insert({
        coach_id: session.user.id,
        name: newClientName.trim(),
      })
      .select('id, name')
      .single();

    setAddingClient(false);

    if (error) {
      setStatusMsg({ type: 'err', text: `Could not add client: ${error.message}` });
      return;
    }

    if (data) {
      setClients((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
      setSelectedClientId(data.id);
      setNewClientName('');
      setStatusMsg({ type: 'ok', text: `Added client "${data.name}".` });
    }
  }

  async function handleSaveCheckIn() {
    if (!supabase || !session?.user) return;

    if (!selectedClientId) {
      setStatusMsg({ type: 'err', text: 'Select or add a client before saving.' });
      return;
    }

    setSaving(true);
    setStatusMsg(null);

    const parsed = parseCheckInText({ text });
    const todayISO = new Date().toISOString().slice(0, 10);

    const { error } = await supabase.from('check_ins').insert({
      coach_id: session.user.id,
      client_id: selectedClientId,
      source: parsed.source,
      check_in_date: parsed.checkInDate ?? todayISO,
      weeks_out: parsed.weeksOut,
      bodyweight: parsed.bodyweight,
      weight_unit: parsed.weightUnit,
      reported_weight_delta: parsed.reportedWeightDelta,
      adherence_pct: parsed.adherencePct,
      sleep_hours: parsed.sleepHours,
      stress_level: parsed.stressLevel,
      cardio_minutes: parsed.cardioMinutes,
      steps: parsed.steps,
      pumps_rating: parsed.pumpsRating,
      strength_status: parsed.strengthStatus,
      tags: parsed.tags,
      raw_text: parsed.rawText,
    });

    setSaving(false);

    if (error) {
      setStatusMsg({ type: 'err', text: `Save failed: ${error.message}` });
      return;
    }

    const clientName = clients.find((c) => c.id === selectedClientId)?.name ?? 'client';
    setStatusMsg({
      type: 'ok',
      text: `Saved check-in for ${clientName} (${parsed.checkInDate ?? todayISO}).`,
    });

    await loadClientHistory(selectedClientId);
  }

  async function handleDeleteCheckIn(id: string) {
    if (!supabase) return;
    const { error } = await supabase.from('check_ins').delete().eq('id', id);
    if (!error) {
      setHistory((prev) => prev.filter((row) => row.id !== id));
    }
  }

  if (isSupabaseConfigured && session === undefined) {
    return (
      <main className="mx-auto max-w-5xl p-6 text-slate-500">
        Loading coach session...
      </main>
    );
  }

  if (isSupabaseConfigured && !session) {
    return <AuthGate />;
  }

  const { rawText: _rawText, ...parsed } = parseCheckInText({ text });
  const selectedClientName = clients.find((c) => c.id === selectedClientId)?.name ?? 'Client';
  const latestDate =
    history[0]?.check_in_date ?? new Date().toISOString().slice(0, 10);
  const analytics = analyzeClient(
    history.map((row) => rowToParsedCheckIn(row, selectedClientName)),
    latestDate
  );
  const parsedHistory = history.map((row) => rowToParsedCheckIn(row, selectedClientName));
  const reportCardData = buildReportCard({
    clientName: selectedClientName,
    checkIns: parsedHistory,
    branding: {
      businessName: 'CoachPulse Coaching',
      logoUrl: null,
      accentColor: '#4f46e5',
    },
    asOf: latestDate,
    takeaway,
  });

  return (
    <main className="mx-auto max-w-5xl p-6 text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Activity className="text-indigo-600" /> CoachPulse
          </h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-slate-500">
            <Database size={14} />
            {isSupabaseConfigured
              ? `Signed in as ${session?.user.email}`
              : 'Local-only mode (Supabase not configured)'}
          </p>
        </div>

        {supabase && session && (
          <button
            type="button"
            onClick={() => supabase?.auth.signOut()}
            className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            <LogOut size={15} /> Sign Out
          </button>
        )}
      </div>

      {/* Client Selector & Save Bar */}
      {isSupabaseConfigured && session && (
        <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Client
                </label>
                <select
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="mt-1 min-w-48 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {clients.length === 0 && <option value="">No clients yet</option>}
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <form onSubmit={handleAddClient} className="flex items-end gap-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    New Client
                  </label>
                  <input
                    type="text"
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                    placeholder="e.g. Jordan Smith"
                    className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={addingClient || !newClientName.trim()}
                  className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  <Plus size={15} /> Add
                </button>
              </form>
            </div>

            <button
              type="button"
              onClick={handleSaveCheckIn}
              disabled={saving || !selectedClientId}
              className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Save size={15} />
              {saving ? 'Saving...' : 'Save Check-In'}
            </button>
          </div>

          {statusMsg && (
            <p
              className={`mt-3 flex items-center gap-1.5 text-sm ${
                statusMsg.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {statusMsg.type === 'ok' && <CheckCircle2 size={15} />}
              {statusMsg.text}
            </p>
          )}
        </div>
      )}

      {/* Parser Input & Live Preview */}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <textarea
          aria-label="Check-in text"
          className="min-h-80 rounded-lg border border-slate-300 p-3 font-mono text-sm"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <pre className="overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
          {JSON.stringify(parsed, null, 2)}
        </pre>
      </div>

      {/* Client Analytics & Saved Check-In History */}
      {isSupabaseConfigured && session && selectedClientId && (
        <section className="mt-8 border-t border-slate-200 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              {selectedClientName} — Pulse Overview ({analytics.checkInCount}{' '}
              {analytics.checkInCount === 1 ? 'check-in' : 'check-ins'})
            </h2>
            <div className="flex gap-2">
              {analytics.plateau && (
                <span className="flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                  <AlertTriangle size={12} /> Weight Plateau
                </span>
              )}
              {analytics.rapidLoss && (
                <span className="flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-800">
                  <AlertTriangle size={12} /> Rapid Loss
                </span>
              )}
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Latest Weight
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {analytics.weight.latest !== null
                  ? `${analytics.weight.latest} ${analytics.weight.unit}`
                  : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {analytics.weight.velocityPerWeek !== null
                  ? `${analytics.weight.velocityPerWeek > 0 ? '+' : ''}${analytics.weight.velocityPerWeek} ${analytics.weight.unit}/wk (${analytics.weight.velocityPctPerWeek}%)`
                  : 'Log 2+ weeks for weekly rate'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Fatigue Risk
                </p>
                <span
                  className={`rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${riskBadgeStyle(
                    analytics.fatigue.level
                  )}`}
                >
                  {analytics.fatigue.level ?? 'no data'}
                </span>
              </div>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {analytics.fatigue.score !== null ? `${analytics.fatigue.score}/100` : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {analytics.fatigue.signals.length > 0
                  ? analytics.fatigue.signals.map((s) => s.label).join(' · ')
                  : 'Recovery markers look solid'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Stall / Churn Risk
                </p>
                <span
                  className={`rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${riskBadgeStyle(
                    analytics.churn.level
                  )}`}
                >
                  {analytics.churn.level ?? 'no data'}
                </span>
              </div>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {analytics.churn.score !== null ? `${analytics.churn.score}/100` : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {analytics.churn.signals.length > 0
                  ? analytics.churn.signals.map((s) => s.label).join(' · ')
                  : 'Consistent check-in cadence'}
              </p>
            </div>
          </div>

          <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Wks Out</th>
                  <th className="px-3 py-2.5">Weight</th>
                  <th className="px-3 py-2.5">Sleep</th>
                  <th className="px-3 py-2.5">Stress</th>
                  <th className="px-3 py-2.5">Steps</th>
                  <th className="px-3 py-2.5">Cardio</th>
                  <th className="px-3 py-2.5">Pumps</th>
                  <th className="px-3 py-2.5">Strength</th>
                  <th className="px-3 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {loadingHistory && (
                  <tr>
                    <td colSpan={10} className="px-3 py-4 text-center text-slate-500">
                      Loading check-ins...
                    </td>
                  </tr>
                )}
                {!loadingHistory && history.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-3 py-4 text-center text-slate-500">
                      No saved check-ins for {selectedClientName} yet.
                    </td>
                  </tr>
                )}
                {history.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-3 py-2 font-medium">
                      {row.check_in_date}
                    </td>
                    <td className="px-3 py-2">{row.weeks_out ?? '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {row.bodyweight !== null ? `${row.bodyweight} ${row.weight_unit}` : '—'}
                    </td>
                    <td className="px-3 py-2">
                      {row.sleep_hours !== null ? `${row.sleep_hours}h` : '—'}
                    </td>
                    <td className="px-3 py-2">
                      {row.stress_level !== null ? `${row.stress_level}/10` : '—'}
                    </td>
                    <td className="px-3 py-2">
                      {row.steps !== null ? row.steps.toLocaleString() : '—'}
                    </td>
                    <td className="px-3 py-2">
                      {row.cardio_minutes !== null ? `${row.cardio_minutes}m` : '—'}
                    </td>
                    <td className="px-3 py-2">
                      {row.pumps_rating !== null ? `${row.pumps_rating}/10` : '—'}
                    </td>
                    <td className="px-3 py-2 capitalize">{row.strength_status}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        title="Delete check-in"
                        onClick={() => handleDeleteCheckIn(row.id)}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ReportCard
            data={reportCardData}
            takeaway={takeaway}
            onTakeawayChange={setTakeaway}
          />
        </section>
      )}
    </main>
  );
}