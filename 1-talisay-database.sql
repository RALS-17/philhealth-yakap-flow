-- =====================================================================
--  GLOBAL CARE TALISAY (gcmct) - COMPLETE DATABASE SETUP  (STEP 1 of 2)
--  Run ONCE in the Talisay Supabase project: SQL Editor -> New query -> paste ALL -> Run.
--  Safe to run again. It contains, in order:
--    A. tables, branch/role security (RLS)              (base setup)
--    B. activity log + who-did-what stamps              (update 3)
--    C. sign everyone out when a password is changed    (update 17)
--  Expected result: "Success. No rows returned".
-- =====================================================================

-- ===== A. BASE SETUP =====
-- =====================================================================
-- GCare PhilHealth Benefits Programs — Supabase setup for GLOBAL CARE TALISAY ONLY
-- (this branch has its OWN Supabase project; nothing is shared with other branches)
-- Run this whole file once in: Supabase Dashboard → SQL Editor.
-- Safe to re-run (idempotent). Replaces supabase-benefits-completions.sql.
--
-- What it does
--   1. benefits_profiles   : which branch + role each login belongs to
--   2. benefits_sessions   : paused / in-progress patients   (was missing)
--   3. benefits_completions: finished patients  + UNIQUE key to stop duplicates
--   4. benefits_events     : pause / abandon / finish log (for the Insights page)
--   5. Row-Level Security  : every user can only touch their OWN branch
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. PROFILES (branch + role per Supabase Auth user)
-- ---------------------------------------------------------------------
create table if not exists public.benefits_profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text,
  role       text not null check (role in ('staff', 'admin')),
  site_code  text not null check (site_code = 'gcmct'),
  created_at timestamptz not null default now()
);

-- Helper functions used by the policies (SECURITY DEFINER so they can read profiles)
create or replace function public.benefits_my_site()
returns text
language sql stable security definer set search_path = public
as $$ select site_code from public.benefits_profiles where user_id = auth.uid() $$;

create or replace function public.benefits_my_role()
returns text
language sql stable security definer set search_path = public
as $$ select role from public.benefits_profiles where user_id = auth.uid() $$;

revoke all on function public.benefits_my_site() from public;
revoke all on function public.benefits_my_role() from public;
grant execute on function public.benefits_my_site() to authenticated;
grant execute on function public.benefits_my_role() to authenticated;


-- ---------------------------------------------------------------------
-- 2. SESSIONS (paused / in-progress patients)
-- ---------------------------------------------------------------------
create table if not exists public.benefits_sessions (
  id         text primary key,
  label      text,
  site_code  text not null,
  snapshot   jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists benefits_sessions_site_updated_idx
  on public.benefits_sessions (site_code, updated_at desc);


-- ---------------------------------------------------------------------
-- 3. COMPLETIONS (finished patients)
-- ---------------------------------------------------------------------
create table if not exists public.benefits_completions (
  id           bigserial primary key,
  patient_name text,
  program_id   text,
  program_name text,
  path         text,
  site_code    text,
  started_at   timestamptz,
  created_at   timestamptz default now()
);

-- Clean up older rows so the constraints below can be applied
update public.benefits_completions set started_at   = coalesce(started_at, created_at, now()) where started_at is null;
update public.benefits_completions set patient_name = coalesce(patient_name, 'Patient')       where patient_name is null;
update public.benefits_completions set program_id   = coalesce(program_id, '')                where program_id is null;
update public.benefits_completions set site_code    = coalesce(site_code, 'gcmcc')            where site_code is null;
update public.benefits_completions set created_at   = coalesce(created_at, now())             where created_at is null;

-- Remove exact duplicates that already exist (keeps the oldest row of each group)
delete from public.benefits_completions a
using public.benefits_completions b
where a.id > b.id
  and a.site_code    = b.site_code
  and a.patient_name = b.patient_name
  and a.program_id   = b.program_id
  and a.started_at   = b.started_at;

alter table public.benefits_completions alter column started_at   set not null;
alter table public.benefits_completions alter column patient_name set not null;
alter table public.benefits_completions alter column program_id   set not null;
alter table public.benefits_completions alter column site_code    set not null;
alter table public.benefits_completions alter column created_at   set not null;
alter table public.benefits_completions alter column created_at   set default now();

-- DATABASE-LEVEL DUPLICATE PROTECTION (two devices can no longer insert the same case twice)
create unique index if not exists benefits_completions_unique_case
  on public.benefits_completions (site_code, patient_name, program_id, started_at);

create index if not exists benefits_completions_site_created_idx
  on public.benefits_completions (site_code, created_at desc);


-- ---------------------------------------------------------------------
-- 4. EVENTS (feeds "where staff pause / abandon flows" on the Insights page)
-- ---------------------------------------------------------------------
create table if not exists public.benefits_events (
  id           bigserial primary key,
  site_code    text not null,
  session_id   text,
  event        text not null check (event in ('pause', 'abandon', 'finish', 'reopen')),
  program_id   text,
  program_name text,
  step_index   int,
  created_at   timestamptz not null default now()
);
create index if not exists benefits_events_site_created_idx
  on public.benefits_events (site_code, created_at desc);


-- ---------------------------------------------------------------------
-- 5. ROW-LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.benefits_profiles    enable row level security;
alter table public.benefits_sessions    enable row level security;
alter table public.benefits_completions enable row level security;
alter table public.benefits_events      enable row level security;

-- Remove ANY older policies (including the old open anon ones) so nothing stays exposed
do $$
declare r record;
begin
  for r in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('benefits_profiles', 'benefits_sessions', 'benefits_completions', 'benefits_events')
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Nobody who is not logged in gets anything
revoke all on public.benefits_profiles    from anon;
revoke all on public.benefits_sessions    from anon;
revoke all on public.benefits_completions from anon;
revoke all on public.benefits_events      from anon;

grant select                         on public.benefits_profiles    to authenticated;
grant select, insert, update, delete on public.benefits_sessions    to authenticated;
grant select, insert, update, delete on public.benefits_completions to authenticated;
grant select, insert                 on public.benefits_events      to authenticated;
grant usage, select on sequence public.benefits_completions_id_seq to authenticated;
grant usage, select on sequence public.benefits_events_id_seq      to authenticated;

-- profiles: you can read only your own row. Nobody can write from the app.
create policy profiles_read_own on public.benefits_profiles
  for select to authenticated
  using (user_id = auth.uid());

-- sessions: staff + admin of a branch can fully manage that branch's sessions
create policy sessions_select on public.benefits_sessions
  for select to authenticated
  using (site_code = public.benefits_my_site());
create policy sessions_insert on public.benefits_sessions
  for insert to authenticated
  with check (site_code = public.benefits_my_site());
create policy sessions_update on public.benefits_sessions
  for update to authenticated
  using (site_code = public.benefits_my_site())
  with check (site_code = public.benefits_my_site());
create policy sessions_delete on public.benefits_sessions
  for delete to authenticated
  using (site_code = public.benefits_my_site());

-- completions: own branch only.
--   staff can edit / reopen (update / delete) only within 30 minutes of finishing
--   admin can edit any record of their branch
--   (keep the 30 minutes in sync with COMPLETION_EDIT_WINDOW_MS in benefitsStore.ts)
create policy completions_select on public.benefits_completions
  for select to authenticated
  using (site_code = public.benefits_my_site());
create policy completions_insert on public.benefits_completions
  for insert to authenticated
  with check (site_code = public.benefits_my_site());
create policy completions_update on public.benefits_completions
  for update to authenticated
  using (
    site_code = public.benefits_my_site()
    and (public.benefits_my_role() = 'admin' or created_at > now() - interval '30 minutes')
  )
  with check (site_code = public.benefits_my_site());
create policy completions_delete on public.benefits_completions
  for delete to authenticated
  using (
    site_code = public.benefits_my_site()
    and (public.benefits_my_role() = 'admin' or created_at > now() - interval '30 minutes')
  );

-- events: own branch, append-only
create policy events_select on public.benefits_events
  for select to authenticated
  using (site_code = public.benefits_my_site());
create policy events_insert on public.benefits_events
  for insert to authenticated
  with check (site_code = public.benefits_my_site());


-- ===== B. ACTIVITY LOG / AUDIT =====
-- =====================================================================
-- PBUP Benefits — UPDATE 3: audit trail + cancel reasons
-- Run ONCE in EACH branch's Supabase  (SQL Editor -> paste all -> Run).
-- Safe to re-run. Does not touch your existing data.
--
--  • who completed / renamed / deleted each record  (recorded by the DATABASE,
--    from the signed-in login, so it cannot be faked from the website)
--  • cancel reason + note, patient name on pause/cancel events
--  • benefits_audit table = the Activity log (admins of that branch can read it)
-- =====================================================================

-- 1. New columns (all optional, old rows simply stay empty) --------------
alter table public.benefits_completions
  add column if not exists created_by text,
  add column if not exists updated_by text,
  add column if not exists updated_at timestamptz;

alter table public.benefits_events
  add column if not exists patient_name text,
  add column if not exists reason       text,
  add column if not exists note         text,
  add column if not exists actor_email  text;

-- 2. Activity log table ---------------------------------------------------
create table if not exists public.benefits_audit (
  id           bigserial primary key,
  site_code    text not null,
  action       text not null,            -- complete | rename | delete | pause | cancel | reopen | user_*
  actor_email  text,
  patient_name text,
  program_id   text,
  program_name text,
  detail       jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index if not exists benefits_audit_site_time on public.benefits_audit (site_code, created_at desc);

alter table public.benefits_audit enable row level security;
drop policy if exists audit_select on public.benefits_audit;
create policy audit_select on public.benefits_audit
  for select to authenticated
  using (site_code = public.benefits_my_site() and public.benefits_my_role() = 'admin');

revoke all on public.benefits_audit from anon, authenticated;
grant select on public.benefits_audit to authenticated;
grant all on public.benefits_audit to service_role;
grant usage, select on sequence public.benefits_audit_id_seq to service_role;

-- 3. Who is making this change? (the email inside the login token) --------
create or replace function public.benefits_actor()
returns text language sql stable as
$$ select nullif(lower(auth.jwt() ->> 'email'), '') $$;

-- 4. Completions: stamp who/when, and write the log ------------------------
create or replace function public.benefits_completions_stamp()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(public.benefits_actor(), new.created_by);
    new.updated_by := null;
    new.updated_at := null;
  else
    new.created_by := old.created_by;               -- can't be rewritten
    new.updated_by := coalesce(public.benefits_actor(), new.updated_by);
    new.updated_at := now();
  end if;
  return new;
end $$;

create or replace function public.benefits_completions_log()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.benefits_audit (site_code, action, actor_email, patient_name, program_id, program_name, detail)
    values (new.site_code, 'complete', new.created_by, new.patient_name, new.program_id, new.program_name,
            jsonb_build_object('started_at', new.started_at));
  elsif tg_op = 'UPDATE' then
    if new.patient_name is distinct from old.patient_name then
      insert into public.benefits_audit (site_code, action, actor_email, patient_name, program_id, program_name, detail)
      values (new.site_code, 'rename', new.updated_by, new.patient_name, new.program_id, new.program_name,
              jsonb_build_object('from', old.patient_name, 'to', new.patient_name));
    end if;
  elsif tg_op = 'DELETE' then
    insert into public.benefits_audit (site_code, action, actor_email, patient_name, program_id, program_name, detail)
    values (old.site_code, 'delete', public.benefits_actor(), old.patient_name, old.program_id, old.program_name,
            jsonb_build_object('completed_by', old.created_by, 'finished_at', old.created_at));
  end if;
  return null;
end $$;

drop trigger if exists benefits_completions_stamp_t on public.benefits_completions;
create trigger benefits_completions_stamp_t
  before insert or update on public.benefits_completions
  for each row execute function public.benefits_completions_stamp();

drop trigger if exists benefits_completions_log_t on public.benefits_completions;
create trigger benefits_completions_log_t
  after insert or update or delete on public.benefits_completions
  for each row execute function public.benefits_completions_log();

-- 5. Events (pause / cancel / reopen): stamp who, and write the log --------
create or replace function public.benefits_events_stamp()
returns trigger language plpgsql as $$
begin
  new.actor_email := coalesce(public.benefits_actor(), new.actor_email);
  return new;
end $$;

create or replace function public.benefits_events_log()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.event in ('pause', 'abandon', 'reopen') then
    insert into public.benefits_audit (site_code, action, actor_email, patient_name, program_id, program_name, detail)
    values (new.site_code,
            case new.event when 'abandon' then 'cancel' else new.event end,
            new.actor_email, new.patient_name, new.program_id, new.program_name,
            jsonb_strip_nulls(jsonb_build_object('step_index', new.step_index, 'reason', new.reason, 'note', new.note)));
  end if;
  return null;
end $$;

drop trigger if exists benefits_events_stamp_t on public.benefits_events;
create trigger benefits_events_stamp_t
  before insert on public.benefits_events
  for each row execute function public.benefits_events_stamp();

drop trigger if exists benefits_events_log_t on public.benefits_events;
create trigger benefits_events_log_t
  after insert on public.benefits_events
  for each row execute function public.benefits_events_log();

-- 6. Make sure the server-side role can use everything (needed by the Users function)
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Check: should list the new columns
select table_name, column_name from information_schema.columns
where table_schema = 'public'
  and ((table_name = 'benefits_completions' and column_name in ('created_by', 'updated_by', 'updated_at'))
    or (table_name = 'benefits_events' and column_name in ('patient_name', 'reason', 'note', 'actor_email')))
order by 1, 2;


-- ===== C. SIGN OUT ON PASSWORD CHANGE =====
-- =====================================================================
--  Sign everyone out when a password is changed or reset
--  Run ONCE in each branch's Supabase project: SQL Editor -> New query -> Run.
--  Works for resets from the website's Users tab AND from the Supabase dashboard.
--  Safe to run again.
-- =====================================================================
create or replace function public.revoke_sessions_on_password_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Deleting the sessions also deletes their refresh tokens (cascade), so no device can stay logged in.
  delete from auth.sessions where user_id = new.id;
  return new;
end;
$$;

drop trigger if exists revoke_sessions_on_password_change on auth.users;
create trigger revoke_sessions_on_password_change
  after update of encrypted_password on auth.users
  for each row
  when (old.encrypted_password is distinct from new.encrypted_password)
  execute function public.revoke_sessions_on_password_change();
