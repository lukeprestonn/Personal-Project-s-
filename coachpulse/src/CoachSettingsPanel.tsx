import { CheckCircle2, Save, Settings } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { DEFAULT_SETTINGS } from './lib/analytics';
import { supabase } from './lib/supabase';
import type { AnalyticsSettings, CoachBranding, GoalDirection } from './types/checkin';

type Props = {
  coachId: string;
  branding: CoachBranding;
  thresholds: Partial<AnalyticsSettings>;
  onSaved: (nextBranding: CoachBranding, nextThresholds: Partial<AnalyticsSettings>) => void;
};

export default function CoachSettingsPanel({
  coachId,
  branding,
  thresholds,
  onSaved,
}: Props) {
  const [open, setOpen] = useState(false);
  const [businessName, setBusinessName] = useState(branding.businessName);
  const [accentColor, setAccentColor] = useState(branding.accentColor);
  const [goal, setGoal] = useState<GoalDirection>(thresholds.goal ?? DEFAULT_SETTINGS.goal);
  const [minSleepHours, setMinSleepHours] = useState(
    String(thresholds.minSleepHours ?? DEFAULT_SETTINGS.minSleepHours)
  );
  const [highStress, setHighStress] = useState(
    String(thresholds.highStress ?? DEFAULT_SETTINGS.highStress)
  );
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;

    setSaving(true);
    setErr(null);
    setSavedOk(false);

    const nextThresholds: Partial<AnalyticsSettings> = {
      ...thresholds,
      goal,
      minSleepHours: Number(minSleepHours) || DEFAULT_SETTINGS.minSleepHours,
      highStress: Number(highStress) || DEFAULT_SETTINGS.highStress,
    };

    const cleanName = businessName.trim() || 'CoachPulse Coaching';

    const { error } = await supabase.from('coach_settings').upsert({
      coach_id: coachId,
      business_name: cleanName,
      accent_color: accentColor,
      thresholds: nextThresholds,
      updated_at: new Date().toISOString(),
    });

    setSaving(false);

    if (error) {
      setErr(error.message);
      return;
    }

    setSavedOk(true);
    onSaved({ ...branding, businessName: cleanName, accentColor }, nextThresholds);
  }

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
      >
        <Settings size={15} />
        {open ? 'Hide Brand & Threshold Settings' : 'Brand & Threshold Settings'}
      </button>

      {open && (
        <form
          onSubmit={handleSubmit}
          className="mt-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="grid gap-4 sm:grid-cols-5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Coaching Brand Name
              </label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Brand Color
              </label>
              <input
                type="color"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Default Phase
              </label>
              <select
                value={goal}
                onChange={(e) => setGoal(e.target.value as GoalDirection)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="cut">Cut (Fat Loss)</option>
                <option value="gain">Gain (Bulk)</option>
                <option value="maintain">Maintain</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Min Sleep
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={minSleepHours}
                  onChange={(e) => setMinSleepHours(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Max Stress
                </label>
                <input
                  type="number"
                  value={highStress}
                  onChange={(e) => setHighStress(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Save size={14} />
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
            {savedOk && (
              <span className="flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 size={14} /> Settings saved
              </span>
            )}
            {err && <span className="text-xs text-red-600">{err}</span>}
          </div>
        </form>
      )}
    </div>
  );
}