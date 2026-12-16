import type { Session } from '@supabase/supabase-js';
import {
  CheckCircle2,
  FileText,
  LogOut,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import AuthGate from './AuthGate';
import CoachSettingsPanel from './CoachSettingsPanel';
import { Workspace } from './Workspace';
import { safeAccent } from './lib/format';
import { parseCheckInCsv, parseCheckInText } from './lib/parsers';
import type { RosterClient } from './lib/roster';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type {
  AnalyticsSettings,
  CoachBranding,
  ParsedCheckIn,
} from './types/checkin';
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

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(
    supabase ? undefined : null
  );
  const [text, setText] = useState('');

  const [clients, setClients] = useState<ClientOption[]>([]);
  const [allCheckIns, setAllCheckIns] = useState<CheckInRow[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [newClientName, setNewClientName] = useState('');
  const [addingClient, setAddingClient] = useState(false);

  const [branding, setBranding] = useState<CoachBranding>({
    businessName: 'CoachPulse Coaching',
    logoUrl: null,
    accentColor: '#4f46e5',
  });
  const [thresholds, setThresholds] = useState<Partial<AnalyticsSettings>>({});

  const [saving, setSaving] = useState(false);
  const [importingCsv, setImportingCsv] = useState(false);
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

  const refreshRosterData = useCallback(async (userId: string) => {
    if (!supabase) return;

    const [{ data: clientRows, error: clientErr }, { data: checkInRows, error: ciErr }] =
      await Promise.all([
        supabase
          .from('clients')
          .select('id, name')
          .eq('coach_id', userId)
          .order('name', { ascending: true }),
        supabase
          .from('check_ins')
          .select('*')
          .eq('coach_id', userId)
          .order('check_in_date', { ascending: false }),
      ]);

    if (!clientErr && clientRows) {
      setClients(clientRows);
      const first = clientRows[0];
      if (first) {
        setSelectedClientId((prev) => prev || first.id);
      }
    }

    if (!ciErr && checkInRows) {
      setAllCheckIns(checkInRows);
    }
  }, []);

  useEffect(() => {
    if (!supabase || !session?.user) return;
    const db = supabase;
    const user = session.user;

    async function initCoach() {
      await db.from('coaches').upsert({
        id: user.id,
        email: user.email ?? null,
      });

      const { data: settingsRow } = await db
        .from('coach_settings')
        .select('business_name, accent_color, thresholds')
        .eq('coach_id', user.id)
        .maybeSingle();

      if (settingsRow) {
        setBranding((prev) => ({
          ...prev,
          businessName: settingsRow.business_name || prev.businessName,
          accentColor: settingsRow.accent_color || prev.accentColor,
        }));
        if (settingsRow.thresholds && typeof settingsRow.thresholds === 'object') {
          setThresholds(settingsRow.thresholds as Partial<AnalyticsSettings>);
        }
      }

      await refreshRosterData(user.id);
    }

    initCoach();
  }, [session, refreshRosterData]);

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

    if (!text.trim()) {
      setStatusMsg({ type: 'err', text: 'Paste check-in text before saving.' });
      return;
    }

    setSaving(true);
    setStatusMsg(null);

    const parsed = parseCheckInText({ text });
    const todayISO = new Date().toISOString().slice(0, 10);
    const targetDate = parsed.checkInDate ?? todayISO;

    const { error } = await supabase
      .from('check_ins')
      .upsert(
        {
          coach_id: session.user.id,
          client_id: selectedClientId,
          source: parsed.source,
          check_in_date: targetDate,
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
        },
        { onConflict: 'client_id,check_in_date' }
      );

    setSaving(false);

    if (error) {
      setStatusMsg({ type: 'err', text: `Save failed: ${error.message}` });
      return;
    }

    const clientName = clients.find((c) => c.id === selectedClientId)?.name ?? 'client';
    setText('');
    setStatusMsg({
      type: 'ok',
      text: `Saved check-in for ${clientName} (${targetDate}).`,
    });

    await refreshRosterData(session.user.id);
  }

  async function handleCsvUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !supabase || !session?.user) return;

    setImportingCsv(true);
    setStatusMsg(null);

    const csvText = await file.text();
    const { checkIns: rows, errors } = parseCheckInCsv(csvText);

    if (rows.length === 0) {
      setImportingCsv(false);
      setStatusMsg({
        type: 'err',
        text: errors[0] ?? 'No valid check-in rows found in that CSV.',
      });
      return;
    }

    const clientMap = new Map<string, string>();
    for (const c of clients) {
      clientMap.set(c.name.trim().toLowerCase(), c.id);
    }

    let activeClientId = selectedClientId;
    let savedCount = 0;
    let failedCount = 0;
    let lastError = '';
    const todayISO = new Date().toISOString().slice(0, 10);

    for (const item of rows) {
      let targetClientId: string | undefined;
      const trimmedName = item.clientName?.trim();

      if (trimmedName) {
        const key = trimmedName.toLowerCase();
        targetClientId = clientMap.get(key);

        if (!targetClientId) {
          const { data: createdClient, error: clientErr } = await supabase
            .from('clients')
            .insert({ coach_id: session.user.id, name: trimmedName })
            .select('id, name')
            .single();

          if (!clientErr && createdClient) {
            targetClientId = createdClient.id;
            clientMap.set(key, createdClient.id);
            activeClientId = createdClient.id;
          } else if (clientErr) {
            failedCount += 1;
            lastError = clientErr.message;
            continue;
          }
        }
      }

      if (!targetClientId) {
        targetClientId = activeClientId || undefined;
      }
      if (!targetClientId) {
        failedCount += 1;
        continue;
      }

      const { error: insErr } = await supabase
        .from('check_ins')
        .upsert(
          {
            coach_id: session.user.id,
            client_id: targetClientId,
            source: 'csv',
            check_in_date: item.checkInDate ?? todayISO,
            weeks_out: item.weeksOut,
            bodyweight: item.bodyweight,
            weight_unit: item.weightUnit,
            reported_weight_delta: item.reportedWeightDelta,
            adherence_pct: item.adherencePct,
            sleep_hours: item.sleepHours,
            stress_level: item.stressLevel,
            cardio_minutes: item.cardioMinutes,
            steps: item.steps,
            pumps_rating: item.pumpsRating,
            strength_status: item.strengthStatus,
            tags: item.tags,
            raw_text: item.rawText,
          },
          { onConflict: 'client_id,check_in_date' }
        );

      if (!insErr) {
        savedCount += 1;
      } else {
        failedCount += 1;
        lastError = insErr.message;
      }
    }

    await supabase.from('roster_uploads').insert({
      coach_id: session.user.id,
      source: 'csv',
      file_name: file.name,
      row_count: savedCount,
    });

    if (activeClientId) {
      setSelectedClientId(activeClientId);
    }
    await refreshRosterData(session.user.id);

    setImportingCsv(false);
    setStatusMsg({
      type: savedCount > 0 && failedCount === 0 ? 'ok' : 'err',
      text:
        savedCount > 0
          ? `Imported ${savedCount} of ${rows.length} CSV check-ins from "${file.name}"${
              failedCount > 0 ? ` (${failedCount} failed: ${lastError})` : ''
            }.`
          : `Could not import CSV rows${lastError ? `: ${lastError}` : ''}.`,
    });
  }

  async function handleDeleteCheckIn(id: string) {
    if (!supabase) return;
    const { error } = await supabase.from('check_ins').delete().eq('id', id);
    if (!error) {
      setAllCheckIns((prev) => prev.filter((row) => row.id !== id));
    }
  }

  const roster: RosterClient[] = useMemo(() => {
    const byClient = new Map<string, CheckInRow[]>();
    for (const row of allCheckIns) {
      const list = byClient.get(row.client_id);
      if (list) list.push(row);
      else byClient.set(row.client_id, [row]);
    }
    return clients.map((c) => ({
      id: c.id,
      name: c.name,
      checkIns: (byClient.get(c.id) ?? []).map((row) => rowToParsedCheckIn(row, c.name)),
    }));
  }, [clients, allCheckIns]);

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
  const selectedRows = allCheckIns.filter((row) => row.client_id === selectedClientId);
  const accent = safeAccent(branding.accentColor);

  const importSlot = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <form onSubmit={handleAddClient} className="flex flex-wrap items-end gap-2">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Add New Athlete
            </label>
            <input
              type="text"
              value={newClientName}
              onChange={(e) => setNewClientName(e.target.value)}
              placeholder="e.g. Jordan Smith"
              className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-slate-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={addingClient || !newClientName.trim()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Plus size={15} /> Add Client
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setText(SAMPLE)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <FileText size={14} /> Fill sample
          </button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Upload size={15} />
            {importingCsv ? 'Importing...' : 'Import CSV'}
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              disabled={importingCsv}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={handleSaveCheckIn}
            disabled={saving || !selectedClientId || !text.trim()}
            style={{ backgroundColor: accent }}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-40"
          >
            <Save size={15} />
            {saving ? 'Saving...' : `Save to ${selectedClientName}`}
          </button>
        </div>
      </div>

      <textarea
        aria-label="Check-in text"
        rows={6}
        placeholder="Enter check-in info..."
        className="w-full rounded-lg border border-slate-200 p-3 font-mono text-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />

      {text.trim() && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="font-medium text-slate-500">Detected:</span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium">
            {parsed.checkInDate ?? `Today (${new Date().toISOString().slice(0, 10)})`}
          </span>
          {parsed.bodyweight !== null && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium">
              {parsed.bodyweight} {parsed.weightUnit}
            </span>
          )}
          {parsed.weeksOut !== null && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium">
              {parsed.weeksOut} wks out
            </span>
          )}
          {parsed.sleepHours !== null && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium">
              Sleep {parsed.sleepHours}h
            </span>
          )}
          {parsed.steps !== null && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium">
              {parsed.steps.toLocaleString()} steps
            </span>
          )}
          {parsed.stressLevel !== null && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium">
              Stress {parsed.stressLevel}/10
            </span>
          )}
          {parsed.warnings.map((w) => (
            <span key={w} className="rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
              {w}
            </span>
          ))}
        </div>
      )}

      {statusMsg && (
        <p
          className={`flex items-center gap-1.5 text-sm ${
            statusMsg.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
          }`}
        >
          {statusMsg.type === 'ok' && <CheckCircle2 size={15} />}
          {statusMsg.text}
        </p>
      )}

      {selectedRows.length > 0 && (
        <div className="border-t border-slate-100 pt-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Saved History for {selectedClientName} ({selectedRows.length})
          </p>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-2.5 py-2">Date</th>
                  <th className="px-2.5 py-2">Wks Out</th>
                  <th className="px-2.5 py-2">Weight</th>
                  <th className="px-2.5 py-2">Sleep</th>
                  <th className="px-2.5 py-2">Stress</th>
                  <th className="px-2.5 py-2">Steps</th>
                  <th className="px-2.5 py-2">Strength</th>
                  <th className="px-2.5 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {selectedRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-2.5 py-1.5 font-medium">
                      {row.check_in_date}
                    </td>
                    <td className="px-2.5 py-1.5">{row.weeks_out ?? '—'}</td>
                    <td className="whitespace-nowrap px-2.5 py-1.5">
                      {row.bodyweight !== null ? `${row.bodyweight} ${row.weight_unit}` : '—'}
                    </td>
                    <td className="px-2.5 py-1.5">
                      {row.sleep_hours !== null ? `${row.sleep_hours}h` : '—'}
                    </td>
                    <td className="px-2.5 py-1.5">
                      {row.stress_level !== null ? `${row.stress_level}/10` : '—'}
                    </td>
                    <td className="px-2.5 py-1.5">
                      {row.steps !== null ? row.steps.toLocaleString() : '—'}
                    </td>
                    <td className="px-2.5 py-1.5 capitalize">{row.strength_status}</td>
                    <td className="px-2.5 py-1.5 text-right">
                      <button
                        type="button"
                        title="Delete check-in"
                        onClick={() => handleDeleteCheckIn(row.id)}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <Workspace
      branding={branding}
      roster={roster}
      selectedId={selectedClientId || null}
      onSelect={setSelectedClientId}
      settings={thresholds}
      importSlot={importSlot}
      settingsSlot={
        session?.user ? (
          <CoachSettingsPanel
            coachId={session.user.id}
            branding={branding}
            thresholds={thresholds}
            onSaved={(nextBranding, nextThresholds) => {
              setBranding(nextBranding);
              setThresholds(nextThresholds);
            }}
          />
        ) : undefined
      }
      parsedPreview={parsed}
      headerActions={
        supabase && session ? (
          <button
            type="button"
            onClick={() => supabase?.auth.signOut()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut size={15} /> <span className="hidden sm:inline">Sign Out</span>
          </button>
        ) : undefined
      }
    />
  );
}