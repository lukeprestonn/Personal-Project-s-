import { Activity, Database } from 'lucide-react';
import { useState } from 'react';
import { parseCheckInText } from './lib/parsers';
import { isSupabaseConfigured } from './lib/supabase';

const SAMPLE = `11 WEEKS OUT-MAY 20
CURRENT WEIGHT: 177.0
WEIGHT LOSS/GAIN FROM PREVIOUS WEEK: -0.6
CARDIO DURATION: 40 min, 7k steps
HOW WAS SLEEP?: 8 hours/night
HOW ARE YOUR PUMPS?: 7/10
HOW IS YOUR STRENGTH? Not decreasing yet
HOW ARE STRESS LEVELS? 3/10`;

/** Temporary parser playground. Replace with the real dashboard. */
export default function App() {
  const [text, setText] = useState(SAMPLE);
  const { rawText: _rawText, ...parsed } = parseCheckInText({ text });

  return (
    <main className="mx-auto max-w-5xl p-6 text-slate-900">
      <h1 className="flex items-center gap-2 text-2xl font-bold">
        <Activity className="text-indigo-600" /> CoachPulse
      </h1>
      <p className="mt-1 flex items-center gap-2 text-sm text-slate-500">
        <Database size={14} />
        {isSupabaseConfigured ? 'Supabase configured' : 'Local-only mode (Supabase not configured)'}
      </p>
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
