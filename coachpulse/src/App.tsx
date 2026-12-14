import type { Session } from '@supabase/supabase-js';
import { Activity, Database, LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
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

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(
    supabase ? undefined : null
  );
  const [text, setText] = useState(SAMPLE);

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