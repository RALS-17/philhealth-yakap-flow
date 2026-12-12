# Add Global Care Talisay (gcmct) - step by step

Talisay gets its OWN Supabase project (already created) and uses the same website:
https://YOUR-SITE/talisay        (staff and admin both sign in here)

Do the steps in this order. Steps 1-5 are in Supabase, 6-8 are website/Vercel.

## 1. Run the database setup (Talisay Supabase only)
1. Open the Talisay project at supabase.com/dashboard.
2. Left menu -> **SQL Editor** -> **New query**.
3. Open `1-talisay-database.sql`, copy EVERYTHING, paste it, click **Run**.
4. Expect "Success. No rows returned". (Safe to run again if unsure.)
   This creates the tables, the branch-only security rules, the Activity log, and the
   "password reset signs everyone out" rule, all in one go.

## 2. Create the first admin login
1. Left menu -> **Authentication** -> **Users** -> **Add user** -> **Create new user**.
2. Email: `benefitsadmin@gcmct.com` (or the real admin email; if you change it, change it in step 3 too).
3. Password: a strong, NEW one (do not reuse another branch's). Tick **Auto Confirm User**. Create.

## 3. Attach that admin to Talisay
SQL Editor -> New query -> paste `2-talisay-link-admin.sql` -> Run.
It should show one row: your email, `admin`, `gcmct`. (No row = the email in the file does not match step 2.)

## 4. Turn off self sign-up
**Authentication** -> **Sign In / Providers** (or "Providers") -> **Email** -> turn OFF **Allow new users to sign up** -> Save.
Also under Authentication -> URL Configuration, set **Site URL** to your website address.

## 5. Deploy the "admin-users" function (powers the Users tab)
1. Left menu -> **Edge Functions** -> **Deploy a new function** -> **Via Editor**.
2. Name it exactly: `admin-users`
3. Delete the sample code, paste ALL of `admin-users-index.ts` (from this zip), click **Deploy**.
4. Open the function's settings and turn **Verify JWT** OFF, save.
(The grants the function needs were already done in step 1.)

## 6. Copy the two keys
Project Settings -> **API**:
- **Project URL**  -> for `VITE_GCMCT_SUPABASE_URL`
- **anon / publishable key** -> for `VITE_GCMCT_SUPABASE_ANON_KEY`
NEVER use the `service_role` / secret key.

## 7. Add them to Vercel BEFORE deploying the code
Vercel -> your project -> **Settings** -> **Environment Variables** -> add (Production, Preview, Development):

    VITE_GCMCT_SUPABASE_URL        = (Project URL)
    VITE_GCMCT_SUPABASE_ANON_KEY   = (anon key)

Also add the same two lines to your local `.env` if you run `npm run dev`. (Do NOT commit `.env`.)

## 8. Push the code, then redeploy
Copy the files from this zip into your project (same paths):
- `src/lib/branchConfig.ts`   (adds Talisay as a live branch)
- `.env.example`              (documentation only)

Push only those files:

    git add src/lib/branchConfig.ts .env.example
    git commit -m "Add Global Care Talisay branch"
    git push origin main

Vercel builds on push. If you added the variables AFTER a build already ran, open Deployments -> latest -> **Redeploy**
(Vite bakes the values in at build time).

## 9. Test (once, before staff use it)
- [ ] Home page shows Talisay as a live branch (not "Coming soon"); it opens `/talisay`.
- [ ] Sign in with the admin email -> Dashboard opens. A Cabuyao/Canlubang login is refused here.
- [ ] **Users** tab -> **Add a user** -> create a Staff login for the front desk (use Generate, then copy the email + password).
- [ ] Sign out, sign in as that staff -> add a test patient and finish it -> badge says Synced.
- [ ] Admin Dashboard / Patient List shows it; Activity tab shows who did it.
- [ ] Delete the test row (Supabase -> Table Editor -> benefits_completions) before go-live.

## Troubleshooting
- "Server connection is not configured" -> the two VITE_GCMCT_ variables are missing or the build ran before you added them: add, then Redeploy.
- "This account is not set up for Global Care Talisay" -> step 3 not run, or the email differs.
- Users tab says "not set up" -> step 5 (function name must be exactly `admin-users`, Verify JWT off).
- Users tab says "permission denied" -> re-run `1-talisay-database.sql` (it contains the grants).
