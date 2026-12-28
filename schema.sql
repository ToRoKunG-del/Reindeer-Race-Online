-- Run once in a new Supabase project. Results never include student names.
create table if not exists public.race_history (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  race_id uuid not null,
  saved_at timestamptz not null default now(),
  report jsonb not null check (jsonb_typeof(report)='object' and octet_length(report::text) <= 480000),
  primary key(owner_id, race_id)
);
alter table public.race_history enable row level security;
revoke all on public.race_history from public, anon, authenticated;
grant select, insert, update, delete on public.race_history to authenticated;
create policy "Teachers manage their own reports" on public.race_history
  for all to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create index if not exists race_history_recent on public.race_history(owner_id,saved_at desc);
