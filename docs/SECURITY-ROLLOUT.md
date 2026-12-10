# Security rollout: family login + locked database

Branch: `security-hardening`. Order matters. Each step keeps the app working.

## 1. Supabase dashboard (you)
1. **Authentication → Sign In / Providers → Email**: enabled. Turn **off** "Confirm email" is not needed; OTP works either way.
2. **Authentication → Email Templates → Magic Link**: make the email show the code, e.g.
   `<h2>קוד הכניסה שלך</h2><p style="font-size:24px"><b>{{ .Token }}</b></p>`
   (the app asks for the 6-digit code, because a link opens Safari instead of the iPhone home-screen app).
3. **SQL Editor**: run `supabase/migrations/20261210000000_family_members.sql` (additive only, safe).
4. **Project Settings → API**: copy the `service_role` key.

## 2. Secrets (you)
- **Vercel → my-shopping-list-v2 → Settings → Environment Variables**: add `SUPABASE_SERVICE_ROLE_KEY` (Production + Preview). **No** `NEXT_PUBLIC_` prefix.
- **Home PC** `C:\Users\User\my-shopping-list-v2\.env.local`: add the same `SUPABASE_SERVICE_ROLE_KEY=...` line (used by the daily price refresh).
- Optional cleanup: `GOOGLE_CLOUD_VISION_API_KEY` and `CRON_SECRET` are no longer used.

## 3. Deploy the app
Merge `security-hardening` to `main` → Vercel deploys. Everyone sees the login screen.

## 4. Approve the family
1. Each family member opens the app and signs in with their email + code once.
   They'll see "החשבון עדיין לא מאושר" (not approved yet). That's expected.
2. SQL Editor, once per person:
   ```sql
   insert into public.family_members (auth_user_id, note)
   select id, email from auth.users where email = 'person@example.com';
   ```
3. They reopen the app → it works as before.
4. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up" once everyone is in.

## 5. Lock the database
Only after steps 1–4 (check: `select * from public.family_members;` lists everyone):
run `supabase/migrations/20261210000100_family_rls.sql` in the SQL Editor.
Then **Advisors → Security Advisor → Refresh**: the RLS errors should be gone.

If anything breaks: `supabase/rollback/20261210000100_family_rls_rollback.sql` re-opens the database (unsafe; temporary).

## 6. Check it's locked
From any computer (replace URL/anon key with the project's public values):
```bash
curl "https://<project>.supabase.co/rest/v1/grocery_items?select=id&limit=1" -H "apikey: <anon key>"
```
Expected: `[]` or a permission error, **not** your items.
