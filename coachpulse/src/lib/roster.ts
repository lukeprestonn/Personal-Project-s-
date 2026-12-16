import type { AnalyticsResult, AnalyticsSettings, ISODate, ParsedCheckIn } from '../types/checkin';
import { analyzeClient } from './analytics';

export type RosterClient = { id: string; name: string; checkIns: ParsedCheckIn[] };
export type RosterRow = { client: RosterClient; analytics: AnalyticsResult };

/** Higher means "look at this client first". Coach-only. */
export function attentionScore(a: AnalyticsResult): number {
  return Math.max(a.churn.score ?? 0, a.fatigue.score ?? 0) + (a.plateau ? 5 : 0);
}

export const NEEDS_ATTENTION_AT = 30;

export function buildRosterRows(
  roster: RosterClient[],
  asOf: ISODate,
  settings: Partial<AnalyticsSettings> = {},
): RosterRow[] {
  return roster.map((client) => ({ client, analytics: analyzeClient(client.checkIns, asOf, settings) }));
}
