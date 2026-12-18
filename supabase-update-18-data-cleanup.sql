-- =====================================================================
-- PBUP Benefits — UPDATE 18: 24-hour edit window + yearly data clean-up
-- Run ONCE in EACH branch's Supabase  (SQL Editor -> New query -> paste all -> Run).
-- Safe to re-run. Does not change or delete any existing data.
--
--  1. Staff can now rename / reopen / delete a finished record for 24 HOURS
--     (was 30 minutes). Admins can always do it.
--  2. benefits_delete_all_done(): lets a branch ADMIN delete ALL finished (Done)
--     records of THEIR OWN branch in one go (Settings page -> Delete).
--     It writes ONE line in the Activity log instead of one line per record,
--     so clearing the data really frees storage. Ongoing patients are not touched.
-- =====================================================================

-- 1. 24-hour window (keep in sync with COMPLETION_EDIT_WINDOW_MS in benefitsStore.ts)
drop policy if exists completions_update on public.benefits_completions;
create policy completions_update on public.benefits_completions
  for update to authenticated
  using (
    site_code = public.benefits_my_site()
    and (public.benefits_my_role() = 'admin' or created_at > now() - interval '24 hours')
  )
  with check (site_code = public.benefits_my_site());

drop policy if exists completions_delete on public.benefits_completions;
create policy completions_delete on public.benefits_completions
  for delete to authenticated
  using (
    site_code = public.benefits_my_site()
    and (public.benefits_my_role() = 'admin' or created_at > now() - interval '24 hours')
  );

-- 2a. The completion log skips per-row lines while a bulk clean-up is running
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
    if coalesce(current_setting('benefits.bulk_cleanup', true), '') = '1' then
      return null;   -- yearly clean-up: one summary line is written by benefits_delete_all_done()
    end if;
    insert into public.benefits_audit (site_code, action, actor_email, patient_name, program_id, program_name, detail)
    values (old.site_code, 'delete', public.benefits_actor(), old.patient_name, old.program_id, old.program_name,
            jsonb_build_object('completed_by', old.created_by, 'finished_at', old.created_at));
  end if;
  return null;
end $$;

-- 2b. Delete ALL finished records of the caller's own branch (admins only)
create or replace function public.benefits_delete_all_done()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n    integer;
  site text := public.benefits_my_site();
begin
  if auth.uid() is null or site is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if public.benefits_my_role() is distinct from 'admin' then
    raise exception 'Only a branch administrator can delete this data' using errcode = '42501';
  end if;

  perform set_config('benefits.bulk_cleanup', '1', true);   -- this transaction only
  delete from public.benefits_completions where site_code = site;
  get diagnostics n = row_count;
  perform set_config('benefits.bulk_cleanup', '', true);

  insert into public.benefits_audit (site_code, action, actor_email, detail)
  values (site, 'bulk_delete', public.benefits_actor(), jsonb_build_object('records', n));

  return n;
end $$;

revoke all on function public.benefits_delete_all_done() from public, anon;
grant execute on function public.benefits_delete_all_done() to authenticated;

-- Check: should show both policies with "24 hours" and the new function
select policyname, qual from pg_policies
 where tablename = 'benefits_completions' and policyname in ('completions_update', 'completions_delete');
select proname from pg_proc where proname = 'benefits_delete_all_done';
