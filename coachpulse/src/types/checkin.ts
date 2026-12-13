/** Calendar date as YYYY-MM-DD (no time or timezone). */
export type ISODate = string;

export type CheckInSource = 'text' | 'csv';
export type WeightUnit = 'lb' | 'kg';
export type StrengthStatus = 'up' | 'stable' | 'down' | 'mixed' | 'unknown';
export type GoalDirection = 'cut' | 'gain' | 'maintain';
export type RiskLevel = 'low' | 'moderate' | 'high';

export type RawCheckInText = {
  text: string;
  /** Templates rarely include a name, so the coach picks the client. */
  clientName?: string;
  /** Used to infer the year of "MAY 20". Defaults to today. */
  referenceDate?: Date;
};

/** A free-form signal such as pumps, digestion, hunger or energy. */
export type BiofeedbackTag = {
  raw: string;
  /** Normalized to 0-10 when the answer was numeric. */
  rating: number | null;
};

export type ParsedCheckIn = {
  source: CheckInSource;
  clientName: string | null;
  checkInDate: ISODate | null;
  weeksOut: number | null;
  bodyweight: number | null;
  weightUnit: WeightUnit;
  /** Change as the client reported it. Analytics computes its own. */
  reportedWeightDelta: number | null;
  /** 0-100 */
  adherencePct: number | null;
  /** Average hours per night */
  sleepHours: number | null;
  /** 0-10 */
  stressLevel: number | null;
  /** Minutes as written (usually per session or per day) */
  cardioMinutes: number | null;
  /** Daily steps */
  steps: number | null;
  /** 0-10 */
  pumpsRating: number | null;
  strengthStatus: StrengthStatus;
  tags: Record<string, BiofeedbackTag>;
  /** Things the coach should double-check before saving. */
  warnings: string[];
  rawText: string;
};

export type AnalyticsSettings = {
  goal: GoalDirection;
  checkInCadenceDays: number;
  /** Trailing window for the weight trend. */
  trendWindowDays: number;
  /** Cutting: losing less than this (% bodyweight/week) is a plateau. */
  plateauCutPctPerWeek: number;
  /** Gaining: gaining less than this (% bodyweight/week) is a plateau. */
  plateauGainPctPerWeek: number;
  /** Cutting: losing faster than this is flagged. */
  rapidLossPctPerWeek: number;
  minSleepHours: number;
  highStress: number;
  lowPumps: number;
  minAdherencePct: number;
};

export type TrendPoint = {
  date: ISODate;
  weight: number;
  rollingAvg: number;
};

export type WeightTrend = {
  unit: WeightUnit;
  latest: number | null;
  /** Difference from the previous weigh-in. */
  delta: number | null;
  /** Total change from the first weigh-in. */
  totalChange: number | null;
  /** Least-squares slope over the trend window. Null if too little data. */
  velocityPerWeek: number | null;
  velocityPctPerWeek: number | null;
  points: TrendPoint[];
};

export type RiskSignal = { label: string; points: number };

export type RiskAssessment = {
  /** 0-100, or null when there is nothing to score. */
  score: number | null;
  level: RiskLevel | null;
  signals: RiskSignal[];
};

export type AnalyticsResult = {
  checkInCount: number;
  /** Check-ins skipped because they have no date. */
  undatedCount: number;
  daysSinceLastCheckIn: number | null;
  weight: WeightTrend;
  plateau: boolean;
  rapidLoss: boolean;
  fatigue: RiskAssessment;
  /** Coach-only. Never put this on a client-facing card. */
  churn: RiskAssessment;
};

export type CoachBranding = {
  businessName: string;
  logoUrl: string | null;
  accentColor: string;
};

/** Everything a client-facing recap card may show. */
export type ReportCardData = {
  branding: CoachBranding;
  clientName: string;
  periodStart: ISODate | null;
  periodEnd: ISODate | null;
  weeksOut: number | null;
  weight: WeightTrend;
  averages: {
    adherencePct: number | null;
    sleepHours: number | null;
    stressLevel: number | null;
    steps: number | null;
    cardioMinutes: number | null;
  };
  strengthStatus: StrengthStatus;
  pumpsRating: number | null;
  /** Written by the AI layer later, or typed by the coach. */
  takeaway: string | null;
};
