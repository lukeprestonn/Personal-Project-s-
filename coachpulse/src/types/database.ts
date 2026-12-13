// Mirrors supabase/migrations. Once linked, you can regenerate with:
//   npx supabase gen types typescript --linked > src/types/database.ts
import type { AnalyticsSettings, BiofeedbackTag, CheckInSource, StrengthStatus, WeightUnit } from './checkin';

type Table<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: [];
};

type CoachRow = { id: string; email: string | null; created_at: string };

type CoachSettingsRow = {
  coach_id: string;
  business_name: string;
  logo_path: string | null;
  accent_color: string;
  thresholds: Partial<AnalyticsSettings>;
  updated_at: string;
};

type ClientRow = { id: string; coach_id: string; name: string; created_at: string };

type RosterUploadRow = {
  id: string;
  coach_id: string;
  source: CheckInSource;
  file_name: string | null;
  row_count: number;
  created_at: string;
};

type CheckInRow = {
  id: string;
  coach_id: string;
  client_id: string;
  upload_id: string | null;
  source: CheckInSource;
  check_in_date: string;
  weeks_out: number | null;
  bodyweight: number | null;
  weight_unit: WeightUnit;
  reported_weight_delta: number | null;
  adherence_pct: number | null;
  sleep_hours: number | null;
  stress_level: number | null;
  cardio_minutes: number | null;
  steps: number | null;
  pumps_rating: number | null;
  strength_status: StrengthStatus;
  tags: Record<string, BiofeedbackTag>;
  raw_text: string;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      coaches: Table<CoachRow, 'id'>;
      coach_settings: Table<CoachSettingsRow, 'coach_id'>;
      clients: Table<ClientRow, 'coach_id' | 'name'>;
      roster_uploads: Table<RosterUploadRow, 'coach_id' | 'source'>;
      check_ins: Table<CheckInRow, 'coach_id' | 'client_id' | 'source' | 'check_in_date'>;
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
