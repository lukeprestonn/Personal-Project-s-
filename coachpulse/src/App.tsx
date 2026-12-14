import type { Session } from '@supabase/supabase-js';
import { Activity, CheckCircle2, Database, LogOut, Plus, Save } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import AuthGate from './AuthGate';
import { parseCheckInText } from './lib/parsers';
import { isSupabaseConfigured, supabase } from './lib/supabase';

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

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(
    supabase ? undefined : null
  );
  const [text, setText] = useState(SAMPLE);

  const [clients, setClients] = useState<ClientOption[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [newClientName, setNewClientName] = useState('');
  const [addingClient, setAddingClient] = useState(false);

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <textarea
          aria-label="Check-in text"
          className="min-h-96 rounded-lg border border-slate-300 p-3 font-mono text-sm"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <pre className="overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
          {JSON.stringify(parsed, null, 2)}
        </pre>
      </div>
    </main>
  );
}