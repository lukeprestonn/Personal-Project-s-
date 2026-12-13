// Pure, deterministic functions. No LLM calls and no hidden clock: pass `asOf` in.
import type {
  AnalyticsResult, AnalyticsSettings, CoachBranding, ISODate, ParsedCheckIn, ReportCardData,
  RiskAssessment, RiskSignal, StrengthStatus, WeightTrend, WeightUnit,
} from '../types/checkin';

/** Starting heuristics, not validated science. Tune per coach. */
export const DEFAULT_SETTINGS: AnalyticsSettings = {
  goal: 'cut',
  checkInCadenceDays: 7,
  trendWindowDays: 28,
  plateauCutPctPerWeek: 0.25,
  plateauGainPctPerWeek: 0.1,
  rapidLossPctPerWeek: 1.25,
  minSleepHours: 6.5,
  highStress: 7,
  lowPumps: 4,
  minAdherencePct: 80,
};

type Dated = ParsedCheckIn & { checkInDate: ISODate };

const round = (n: number, places = 2) => Number(n.toFixed(places));
const dayNumber = (date: ISODate) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
const present = (values: (number | null)[]) => values.filter((v): v is number => v !== null);

export function mean(values: (number | null)[]): number | null {
  const nums = present(values);
  return nums.length ? round(nums.reduce((a, b) => a + b, 0) / nums.length) : null;
}

/** Trailing average over the previous `window` entries, including the current one. */
export function rollingAverage(values: number[], window = 3): number[] {
  return values.map((_, i) => mean(values.slice(Math.max(0, i - window + 1), i + 1))!);
}

/** Dated check-ins, oldest first. A later entry for the same date replaces the earlier one. */
export function toTimeline(checkIns: ParsedCheckIn[]): Dated[] {
  const byDate = new Map<ISODate, Dated>();
  for (const c of checkIns) if (c.checkInDate) byDate.set(c.checkInDate, c as Dated);
  return [...byDate.values()].sort((a, b) => a.checkInDate.localeCompare(b.checkInDate));
}

const convert = (value: number, from: WeightUnit, to: WeightUnit) =>
  from === to ? value : round(from === 'kg' ? value * 2.20462 : value / 2.20462);

/** Least-squares slope in units per week. Needs 2+ points spanning at least 6 days. */
export function weightVelocity(points: { date: ISODate; weight: number }[]): number | null {
  if (points.length < 2) return null;
  const xs = points.map((p) => dayNumber(p.date));
  if (Math.max(...xs) - Math.min(...xs) < 6) return null;
  const xBar = xs.reduce((a, b) => a + b, 0) / xs.length;
  const yBar = points.reduce((a, p) => a + p.weight, 0) / points.length;
  const top = points.reduce((a, p, i) => a + (xs[i]! - xBar) * (p.weight - yBar), 0);
  const bottom = xs.reduce((a, x) => a + (x - xBar) ** 2, 0);
  return round((top / bottom) * 7);
}

function weightTrend(timeline: Dated[], windowDays: number): WeightTrend {
  const weighed = timeline.filter((c) => c.bodyweight !== null);
  const unit: WeightUnit = weighed.at(-1)?.weightUnit ?? 'lb';
  const weights = weighed.map((c) => convert(c.bodyweight!, c.weightUnit, unit));
  const averages = rollingAverage(weights);
  const points = weighed.map((c, i) => ({ date: c.checkInDate, weight: weights[i]!, rollingAvg: averages[i]! }));

  const last = points.at(-1);
  const recent = last ? points.filter((p) => dayNumber(last.date) - dayNumber(p.date) <= windowDays) : [];
  const velocity = weightVelocity(recent);
  const average = mean(recent.map((p) => p.weight));

  return {
    unit,
    latest: last?.weight ?? null,
    delta: points.length > 1 ? round(last!.weight - points.at(-2)!.weight) : null,
    totalChange: points.length > 1 ? round(last!.weight - points[0]!.weight) : null,
    velocityPerWeek: velocity,
    velocityPctPerWeek: velocity !== null && average ? round((velocity / average) * 100) : null,
    points,
  };
}

/** A plateau needs 3+ weigh-ins covering 2+ weeks, so one flat week never triggers it. */
function detectPlateau(trend: WeightTrend, settings: AnalyticsSettings): boolean {
  const last = trend.points.at(-1);
  if (!last || settings.goal === 'maintain') return false;
  const recent = trend.points.filter((p) => dayNumber(last.date) - dayNumber(p.date) <= 21);
  if (recent.length < 3 || dayNumber(last.date) - dayNumber(recent[0]!.date) < 14) return false;
  const velocity = weightVelocity(recent)!;
  const pct = (velocity / mean(recent.map((p) => p.weight))!) * 100;
  return settings.goal === 'cut' ? pct > -settings.plateauCutPctPerWeek : pct < settings.plateauGainPctPerWeek;
}

function assess(signals: RiskSignal[], hasData: boolean): RiskAssessment {
  if (!hasData) return { score: null, level: null, signals: [] };
  const score = Math.min(100, signals.reduce((sum, s) => sum + s.points, 0));
  return { score, level: score >= 60 ? 'high' : score >= 30 ? 'moderate' : 'low', signals };
}

const signal = (condition: boolean, label: string, points: number): RiskSignal[] =>
  condition ? [{ label, points }] : [];

const latestStrength = (timeline: Dated[]): StrengthStatus =>
  [...timeline].reverse().find((c) => c.strengthStatus !== 'unknown')?.strengthStatus ?? 'unknown';

/** Uses the last two check-ins so a single bad night does not dominate. */
function fatigueRisk(timeline: Dated[], rapidLoss: boolean, s: AnalyticsSettings): RiskAssessment {
  const recent = timeline.slice(-2);
  const sleep = mean(recent.map((c) => c.sleepHours));
  const stress = mean(recent.map((c) => c.stressLevel));
  const pumps = mean(recent.map((c) => c.pumpsRating));
  const strength = latestStrength(recent);
  const hasData = sleep !== null || stress !== null || pumps !== null || strength !== 'unknown';

  return assess([
    ...signal(sleep !== null && sleep < s.minSleepHours, `Sleep averaging ${sleep} h`, 25),
    ...signal(stress !== null && stress >= s.highStress, `Stress averaging ${stress}/10`, 20),
    ...signal(strength === 'down', 'Strength declining', 30),
    ...signal(strength === 'mixed', 'Strength mixed', 10),
    ...signal(pumps !== null && pumps <= s.lowPumps, `Pumps averaging ${pumps}/10`, 15),
    ...signal(rapidLoss, 'Weight dropping quickly', 20),
  ], hasData);
}

/** Churn/stall: is this client drifting away or stuck? */
function churnRisk(
  timeline: Dated[], daysSince: number | null, plateau: boolean, s: AnalyticsSettings,
): RiskAssessment {
  const recent = timeline.slice(-2);
  const adherence = mean(recent.map((c) => c.adherencePct));
  const prior = mean(timeline.slice(-5, -2).map((c) => c.adherencePct));
  const stress = mean(recent.map((c) => c.stressLevel));
  const overdue = daysSince === null ? 0 : daysSince - s.checkInCadenceDays;
  const gaps = timeline.slice(-4).map((c, i, list) =>
    i ? dayNumber(c.checkInDate) - dayNumber(list[i - 1]!.checkInDate) : 0);
  const irregular = gaps.some((gap) => gap > s.checkInCadenceDays * 1.5);

  return assess([
    // 2+ days late is a warning; a whole missed cycle is serious.
    ...signal(overdue >= s.checkInCadenceDays, `No check-in for ${daysSince} days`, 60),
    ...signal(overdue >= 2 && overdue < s.checkInCadenceDays, `Check-in ${overdue} days late`, 30),
    ...signal(irregular, 'Recent gaps between check-ins', 15),
    ...signal(adherence !== null && adherence < s.minAdherencePct, `Adherence averaging ${adherence}%`, 25),
    ...signal(adherence !== null && prior !== null && prior - adherence >= 10, 'Adherence falling', 15),
    ...signal(plateau, 'Weight trend stalled', 20),
    ...signal(stress !== null && stress >= s.highStress, 'High stress', 10),
  ], timeline.length > 0);
}

export function analyzeClient(
  checkIns: ParsedCheckIn[], asOf: ISODate, overrides: Partial<AnalyticsSettings> = {},
): AnalyticsResult {
  const settings = { ...DEFAULT_SETTINGS, ...overrides };
  // Ignore anything dated after `asOf`, so past reports can be reproduced.
  const timeline = toTimeline(checkIns).filter((c) => c.checkInDate <= asOf);
  const weight = weightTrend(timeline, settings.trendWindowDays);
  const lastDate = timeline.at(-1)?.checkInDate;
  const daysSince = lastDate ? dayNumber(asOf) - dayNumber(lastDate) : null;
  const plateau = detectPlateau(weight, settings);
  const rapidLoss = settings.goal === 'cut'
    && weight.velocityPctPerWeek !== null
    && weight.velocityPctPerWeek < -settings.rapidLossPctPerWeek;

  return {
    checkInCount: timeline.length,
    undatedCount: checkIns.filter((c) => !c.checkInDate).length,
    daysSinceLastCheckIn: daysSince,
    weight,
    plateau,
    rapidLoss,
    fatigue: fatigueRisk(timeline, rapidLoss, settings),
    churn: churnRisk(timeline, daysSince, plateau, settings),
  };
}

/** Pass one client's check-ins. Averages cover the last four. */
export function buildReportCard(input: {
  clientName: string;
  checkIns: ParsedCheckIn[];
  branding: CoachBranding;
  asOf: ISODate;
  settings?: Partial<AnalyticsSettings>;
  takeaway?: string;
}): ReportCardData {
  const timeline = toTimeline(input.checkIns).filter((c) => c.checkInDate <= input.asOf);
  const recent = timeline.slice(-4);
  const { weight } = analyzeClient(timeline, input.asOf, input.settings);

  return {
    branding: input.branding,
    clientName: input.clientName,
    periodStart: timeline[0]?.checkInDate ?? null,
    periodEnd: timeline.at(-1)?.checkInDate ?? null,
    weeksOut: timeline.at(-1)?.weeksOut ?? null,
    weight,
    averages: {
      adherencePct: mean(recent.map((c) => c.adherencePct)),
      sleepHours: mean(recent.map((c) => c.sleepHours)),
      stressLevel: mean(recent.map((c) => c.stressLevel)),
      steps: mean(recent.map((c) => c.steps)),
      cardioMinutes: mean(recent.map((c) => c.cardioMinutes)),
    },
    strengthStatus: latestStrength(recent),
    pumpsRating: recent.at(-1)?.pumpsRating ?? null,
    takeaway: input.takeaway ?? null,
  };
}
