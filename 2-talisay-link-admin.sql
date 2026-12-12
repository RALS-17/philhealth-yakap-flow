-- =====================================================================
--  GLOBAL CARE TALISAY - STEP 2 of 2: attach the first admin login to the branch
--  Run AFTER you created the user in Authentication -> Users -> Add user
--  (email below, "Auto Confirm User" ticked). Change the email here if you used another one.
--  Check: Table Editor -> benefits_profiles shows 1 row, role admin, site_code gcmct.
-- =====================================================================
insert into public.benefits_profiles (user_id, email, role, site_code)
select u.id, u.email, 'admin', 'gcmct'
from auth.users u
where lower(u.email) = lower('benefitsadmin@gcmct.com')
on conflict (user_id) do update
  set role = excluded.role, site_code = excluded.site_code, email = excluded.email;

-- Shows what was linked (should list your admin):
select email, role, site_code from public.benefits_profiles;
