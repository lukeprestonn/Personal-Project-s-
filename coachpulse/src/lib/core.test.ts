import { describe, expect, it } from 'vitest';
import { analyzeClient, buildReportCard } from './analytics';
import { parseCheckInCsv, parseCheckInText, readStrength } from './parsers';

const referenceDate = new Date('2026-06-01T12:00:00Z');
const lines = [
  '11 WEEKS OUT-MAY 20', 'CURRENT WEIGHT: 177.0', 'WEIGHT LOSS/GAIN FROM PREVIOUS WEEK: -0.6',
  'CARDIO DURATION: 40 min, 7k steps', 'HOW WAS SLEEP?: 8 hours/night', 'HOW ARE YOUR PUMPS?: 7/10',
  'HOW IS YOUR STRENGTH? Not decreasing yet', 'HOW ARE STRESS LEVELS? 3/10',
];
const expected = {
  weeksOut: 11, checkInDate: '2026-05-20', bodyweight: 177, reportedWeightDelta: -0.6,
  cardioMinutes: 40, steps: 7000, sleepHours: 8, pumpsRating: 7, strengthStatus: 'stable', stressLevel: 3,
};

describe('text parser', () => {
  it.each([['multi-line', '\n'], ['slash-separated', ' / ']])('reads the %s template', (_, joiner) => {
    const parsed = parseCheckInText({ text: lines.join(joiner), referenceDate });
    expect(parsed).toMatchObject(expected);
    expect(parsed.warnings).toEqual([]);
  });

  it('handles answers on the next line, chat prefixes and extra questions', () => {
    const parsed = parseCheckInText({
      referenceDate,
      text: '[5/20/26, 9:14 AM] Sam: CURRENT WEIGHT:\n80.3 kg\nADHERENCE: 9/10\nHOW IS DIGESTION? fine',
    });
    expect(parsed).toMatchObject({ bodyweight: 80.3, weightUnit: 'kg', adherencePct: 90 });
    expect(parsed.tags.digestion?.raw).toBe('fine');
  });

  it('does not turn stray numbers into metrics', () => {
    const parsed = parseCheckInText({
      referenceDate,
      text: 'How was sleep? ok, woke at 3:00\nADHERENCE: missed 2 meals\nSTRESS: 2 bad days? no, 6/10\nHow are your pumps? great\nNotes: travel',
    });
    expect(parsed).toMatchObject({ sleepHours: null, adherencePct: null, stressLevel: 6 });
    expect(parsed.tags.pumps?.raw).toBe('great');
    expect(parsed.tags.notes?.raw).toBe('travel');
  });

  it.each([['7h30', 7.5], ['7:30', 7.5], ['about 7', 7], ['6-7 hrs', 6.5]])('reads sleep "%s"', (input, hours) => {
    expect(parseCheckInText({ text: `SLEEP: ${input}`, referenceDate }).sleepHours).toBe(hours);
  });

  it('warns instead of guessing on unstructured text', () => {
    const parsed = parseCheckInText({ text: 'felt good this week coach', referenceDate });
    expect(parsed.bodyweight).toBeNull();
    expect(parsed.warnings.length).toBeGreaterThan(0);
  });

  it.each([
    ['Not decreasing yet', 'stable'], ['going down', 'down'], ['PRs on squat', 'up'],
    ['up on legs, down on press', 'mixed'], ['unsure', 'unknown'],
  ])('reads strength "%s"', (input, status) => expect(readStrength(input)).toBe(status));
});

describe('CSV parser', () => {
  it('matches flexible headers and keeps unknown columns as tags', () => {
    const csv = 'Client Name,Email,Date,Weight (lbs),Diet Adherence,How was sleep?,Daily Steps,Hunger\n'
      + 'Sam,s@x.com,5/20/2026,"177.0",95%,6-7 hrs,"8,500",6/10\n';
    const { checkIns, errors } = parseCheckInCsv(csv, referenceDate);
    expect(errors).toEqual([]);
    expect(checkIns[0]).toMatchObject({
      clientName: 'Sam', checkInDate: '2026-05-20', bodyweight: 177,
      adherencePct: 95, sleepHours: 6.5, steps: 8500,
    });
    expect(checkIns[0]!.tags).toEqual({ hunger: { raw: '6/10', rating: 6 } });
  });
});

describe('analytics', () => {
  const week = (date: string, weight: number) => parseCheckInText({
    text: `CURRENT WEIGHT: ${weight}\nDATE: ${date}\nSLEEP: 5\nSTRENGTH: dropping\nADHERENCE: 70%`,
  });
  const flat = [week('2026-05-06', 180), week('2026-05-13', 180.2), week('2026-05-20', 179.9)];

  it('computes velocity', () => {
    const losing = [week('2026-05-06', 180), week('2026-05-13', 179), week('2026-05-20', 178)];
    const result = analyzeClient(losing, '2026-05-21');
    expect(result.weight.velocityPerWeek).toBe(-1);
    expect(result.weight.totalChange).toBe(-2);
    expect(result.plateau).toBe(false);
  });

  it('flags plateau, fatigue and an overdue client', () => {
    const result = analyzeClient(flat, '2026-06-05');
    expect(result.plateau).toBe(true);
    expect(result.fatigue.level).toBe('moderate');
    expect(result.churn.level).toBe('high');
  });

  it('returns nulls for no data', () => {
    const result = analyzeClient([], '2026-06-05');
    expect(result.fatigue.score).toBeNull();
    expect(result.weight.velocityPerWeek).toBeNull();
  });

  it('keeps churn risk off the client card', () => {
    const card = buildReportCard({
      clientName: 'Sam', checkIns: flat, asOf: '2026-05-21',
      branding: { businessName: 'Demo', logoUrl: null, accentColor: '#4f46e5' },
    });
    expect(card).not.toHaveProperty('churn');
    expect(card.averages.sleepHours).toBe(5);
  });
});
