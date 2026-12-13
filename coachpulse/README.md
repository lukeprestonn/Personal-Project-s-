# CoachPulse

```bash
npm install
cp .env.example .env.local   # optional: the app boots without it
npm run dev
npm test && npm run build
```

Database: paste `supabase/migrations/0001_init.sql` into the Supabase SQL editor
(or `npx supabase db push` after `supabase init` and `supabase link`).

## Parser and analytics notes
- Template answers need a label ending in `:` or `?`. Free-form prose produces a warning.
- Dates without a year resolve to the most recent past date. Numeric dates are US month/day.
- `4x30 min` cardio is left blank with a warning rather than guessed.
- Risk scores are starting heuristics. Tune `DEFAULT_SETTINGS` in `src/lib/analytics.ts`.
- `churn` is coach-only and is excluded from `ReportCardData`.
