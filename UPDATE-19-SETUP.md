# Update 19 – Duplicate-name dialog, 24-hour edit window, Excel download, Settings page

## 1. Run the SQL FIRST (in EVERY branch's Supabase)
Supabase > SQL Editor > paste `supabase-update-18-data-cleanup.sql` > Run.
Do it for Canlubang, Cabuyao, Talisay, Bay and Cancer Institute (each has its own Supabase).
Safe to run again. For any new branch, run it after that branch's setup SQL.
It: changes the staff edit window from 30 minutes to 24 hours, and adds the admin-only
"delete all completed records" function.

## 2. Copy the files into your project (same paths), then deploy
Needs no new packages.

## What changed
- Staff: same name today -> dialog with Cancel / Delete old record(s) / Continue.
- Staff can reopen/edit/delete a Done record for 24 hours (was 30 minutes).
- Admin > Done tab: "Download Excel" (respects the date filter and search).
- Admin > Settings: download ALL completed records to Excel, and delete ALL completed
  records (must tick the box and type DELETE). Only the Done list is touched.
- Profile icon + initial with dropdown: Settings and Log out.

## Notes
- The Activity log and Insights history are NOT erased by the clean-up (one "Data cleared" line is added).
- Download first, then delete. Deleted data cannot be recovered.
