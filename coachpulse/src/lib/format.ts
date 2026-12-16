import type { ISODate, ReportCardData, RiskLevel, StrengthStatus } from '../types/checkin';

export const FALLBACK_ACCENT = '#4f46e5';
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Returns a normalized #rrggbb. Anything invalid falls back, so user input can never break styles. */
export function safeAccent(color: string | null | undefined): string {
  const value = color?.trim() ?? '';
  if (!HEX.test(value)) return FALLBACK_ACCENT;
  const hex = value.slice(1).toLowerCase();
  return hex.length === 3 ? `#${[...hex].map((c) => c + c).join('')}` : `#${hex}`;
}

function luminance(hex: string): number {
  const channel = (start: number) => {
    const v = parseInt(hex.slice(start, start + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Text color (white or near-black) with the better contrast on the given #rrggbb. */
export function readableOn(hex: string): '#ffffff' | '#111827' {
  const l = luminance(hex);
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.06 ? '#ffffff' : '#111827';
}

/** #rrggbb plus an alpha channel, e.g. tint('#4f46e5', 0.1). */
export function tint(hex: string, alpha: number): string {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return `${hex}${a.toString(16).padStart(2, '0')}`;
}

export function toLocalISO(date: Date): ISODate {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${mm}-${dd}`;
}

export const todayISO = (): ISODate => toLocalISO(new Date());

export function formatDate(date: ISODate | null, withYear = false): string {
  if (!date) return '—';
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' as const } : {}),
    timeZone: 'UTC',
  });
}

export function formatPeriod(start: ISODate | null, end: ISODate | null): string {
  if (!start && !end) return 'No check-ins yet';
  if (!start || !end || start === end) return formatDate(end ?? start, true);
  return `${formatDate(start)} – ${formatDate(end, true)}`;
}

export function formatNumber(value: number | null | undefined, digits = 1): string {
  return value === null || value === undefined || !Number.isFinite(value) ? '—' : value.toFixed(digits);
}

export function formatSigned(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return (0).toFixed(digits);
  return `${rounded > 0 ? '+' : '-'}${Math.abs(rounded).toFixed(digits)}`;
}

export function formatWhole(value: number | null | undefined): string {
  return value === null || value === undefined || !Number.isFinite(value)
    ? '—'
    : Math.round(value).toLocaleString('en-US');
}

export const STRENGTH_LABEL: Record<StrengthStatus, string> = {
  up: 'Trending up',
  stable: 'Holding steady',
  down: 'Trending down',
  mixed: 'Mixed',
  unknown: '—',
};

export const RISK_LABEL: Record<RiskLevel, string> = { low: 'Low', moderate: 'Moderate', high: 'High' };

export function daysAgoLabel(days: number | null): string {
  if (days === null) return 'No check-ins';
  if (days <= 0) return 'Today';
  return `${days}d ago`;
}

/** Plain-text recap for iMessage / WhatsApp. Never includes coach-only risk data. */
export function buildRecapText(data: ReportCardData, takeaway: string): string {
  const { weight, averages } = data;
  const unit = weight.unit;
  const lines: string[] = [];

  lines.push(`${data.branding.businessName.trim() || 'Weekly'} recap`);
  const context = [data.clientName, formatPeriod(data.periodStart, data.periodEnd)];
  if (data.weeksOut !== null) context.push(`${data.weeksOut} weeks out`);
  lines.push(context.join(' | '), '');

  if (weight.latest !== null) {
    const delta = weight.delta !== null ? ` (${formatSigned(weight.delta)} vs last check-in)` : '';
    lines.push(`Weight: ${formatNumber(weight.latest)} ${unit}${delta}`);
  }
  if (weight.velocityPerWeek !== null) {
    lines.push(`Trend: ${formatSigned(weight.velocityPerWeek, 2)} ${unit}/week`);
  }

  const avg: string[] = [];
  if (averages.adherencePct !== null) avg.push(`Adherence ${formatNumber(averages.adherencePct, 0)}%`);
  if (averages.sleepHours !== null) avg.push(`Sleep ${formatNumber(averages.sleepHours)} h`);
  if (averages.steps !== null) avg.push(`Steps ${formatWhole(averages.steps)}`);
  if (averages.cardioMinutes !== null) avg.push(`Cardio ${formatNumber(averages.cardioMinutes, 0)} min`);
  if (averages.stressLevel !== null) avg.push(`Stress ${formatNumber(averages.stressLevel)}/10`);
  if (avg.length) lines.push(`Averages (last 4 check-ins): ${avg.join(', ')}`);

  const body: string[] = [];
  if (data.strengthStatus !== 'unknown') body.push(`Strength: ${STRENGTH_LABEL[data.strengthStatus]}`);
  if (data.pumpsRating !== null) body.push(`Pumps: ${formatNumber(data.pumpsRating, 0)}/10`);
  if (body.length) lines.push(body.join(' | '));

  const note = takeaway.trim();
  if (note) lines.push('', `Coach notes: ${note}`);
  return lines.join('\n');
}

/** Clipboard write with a legacy fallback for non-secure contexts. Resolves false on failure. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }
}
