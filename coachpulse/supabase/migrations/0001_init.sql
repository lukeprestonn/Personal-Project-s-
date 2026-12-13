-- CoachPulse initial schema. Every row belongs to one coach and is protected by RLS.

create table public.coaches (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

create table public.coach_settings (
  coach_id uuid primary key references public.coaches (id) on delete cascade,
  business_name text not null default '',
  logo_path text,
  accent_color text not null default '#4f46e5',
  thresholds jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (id, coach_id)
);
create index on public.clients (coach_id);

create table public.roster_uploads (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  source text not null check (source in ('text', 'csv')),
  file_name text,
  row_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, coach_id)
);
create index on public.roster_uploads (coach_id);

create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coaches (id) on delete cascade,
  client_id uuid not null,
  upload_id uuid,
  source text not null check (source in ('text', 'csv')),
  check_in_date date not null,
  weeks_out numeric,
  bodyweight numeric check (bodyweight > 0),
  weight_unit text not null default 'lb' check (weight_unit in ('lb', 'kg')),
  reported_weight_delta numeric,
  adherence_pct numeric check (adherence_pct between 0 and 100),
  sleep_hours numeric check (sleep_hours between 0 and 24),
  stress_level numeric check (stress_level between 0 and 10),
  cardio_minutes numeric check (cardio_minutes >= 0),
  steps integer check (steps >= 0),
  pumps_rating numeric check (pumps_rating between 0 and 10),
  strength_status text not null default 'unknown'
    check (strength_status in ('up', 'stable', 'down', 'mixed', 'unknown')),
  tags jsonb not null default '{}'::jsonb,
  raw_text text not null default '',
  created_at timestamptz not null default now(),
  -- Composite keys stop one coach from attaching rows to another coach's records.
  foreign key (client_id, coach_id) references public.clients (id, coach_id) on delete cascade,
  foreign key (upload_id, coach_id) references public.roster_uploads (id, coach_id),
  unique (client_id, check_in_date)
);
create index on public.check_ins (coach_id, check_in_date);

alter table public.coaches enable row level security;
alter table public.coach_settings enable row level security;
alter table public.clients enable row level security;
alter table public.roster_uploads enable row level security;
alter table public.check_ins enable row level security;

create policy "own profile" on public.coaches
  for select to authenticated using (id = (select auth.uid()));
create policy "own settings" on public.coach_settings
  for all to authenticated
  using (coach_id = (select auth.uid())) with check (coach_id = (select auth.uid()));
create policy "own clients" on public.clients
  for all to authenticated
  using (coach_id = (select auth.uid())) with check (coach_id = (select auth.uid()));
create policy "own uploads" on public.roster_uploads
  for all to authenticated
  using (coach_id = (select auth.uid())) with check (coach_id = (select auth.uid()));
create policy "own check-ins" on public.check_ins
  for all to authenticated
  using (coach_id = (select auth.uid())) with check (coach_id = (select auth.uid()));

grant select on public.coaches to authenticated;
grant select, insert, update, delete
  on public.coach_settings, public.clients, public.roster_uploads, public.check_ins
  to authenticated;

-- Create the coach profile automatically on signup.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.coaches (id, email) values (new.id, new.email);
  insert into public.coach_settings (coach_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
