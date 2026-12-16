import { describe, expect, it } from 'vitest';
import { buildReportCard } from './analytics';
import { buildRecapText, formatSigned, readableOn, safeAccent } from './format';
import { parseCheckInText } from './parsers';

describe('format helpers', () => {
  it('normalizes and rejects accent colors', () => {
    expect(safeAccent('#ABC')).toBe('#aabbcc');
    expect(safeAccent('red; background:url(x)')).toBe('#4f46e5');
    expect(safeAccent(null)).toBe('#4f46e5');
  });
  it('picks readable text colors', () => {
    expect(readableOn('#ffee00')).toBe('#111827');
    expect(readableOn('#1e1b4b')).toBe('#ffffff');
  });
  it('formats signed numbers without negative zero', () => {
    expect(formatSigned(-0.04)).toBe('0.0');
    expect(formatSigned(-0.6)).toBe('-0.6');
    expect(formatSigned(1.25, 1)).toBe('+1.3');
    expect(formatSigned(null)).toBe('—');
  });
  it('builds recap text with no risk data', () => {
    const checkIns = ['2026-05-06', '2026-05-13'].map((d, i) =>
      parseCheckInText({ text: `DATE: ${d}\nCURRENT WEIGHT: ${180 - i}\nSLEEP: 7\nSTRENGTH: up` }));
    const card = buildReportCard({
      clientName: 'Sam', checkIns, asOf: '2026-05-14',
      branding: { businessName: 'Iron Pulse', logoUrl: null, accentColor: '#4f46e5' },
    });
    const text = buildRecapText(card, 'Great week.');
    expect(text).toContain('Iron Pulse recap');
    expect(text).toContain('Weight: 179.0 lb (-1.0 vs last check-in)');
    expect(text).toContain('Coach notes: Great week.');
    expect(text.toLowerCase()).not.toContain('churn');
  });
});
