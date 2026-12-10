-- Step B of the security lockdown: only signed-in family members can touch data.
--
-- Run ONLY after ALL of these are true, or the app stops working:
--   1. Step A (20261210000000_family_members.sql) has run.
--   2. SUPABASE_SERVICE_ROLE_KEY is set in Vercel (and in .env.local on the home PC).
--   3. The login version of the app is deployed.
--   4. Every family member has signed in once and is in public.family_members.
--      Check: select * from public.family_members;
--
-- No data is changed or deleted. It replaces the "anyone can do anything"
-- policies. Emergency undo: supabase/rollback/20261210000100_family_rls_rollback.sql

-- 1. Every table in public (except family_members): RLS on, old open policies
--    dropped, anon access revoked, one family-only policy.
do $$
declare
  t record;
  p record;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public' and tablename <> 'family_members'
  loop
    for p in
      select policyname from pg_policies
      where schemaname = 'public' and tablename = t.tablename
    loop
      execute format('drop policy %I on public.%I', p.policyname, t.tablename);
    end loop;

    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from anon', t.tablename);
    execute format(
      'create policy "family only" on public.%I for all to authenticated '
      'using ((select public.is_family())) with check ((select public.is_family()))',
      t.tablename
    );
  end loop;
end $$;

-- 2. Storage (item-images = product photos, receipt-images = receipt photos).
--    Files stay viewable by their direct link (both buckets are "public" and
--    file names are random), but listing, uploading, replacing and deleting
--    files is family-only. Drops every storage policy open to anon/public.
do $$
declare
  p record;
begin
  for p in
    select tablename, policyname from pg_policies
    where schemaname = 'storage'
      and tablename in ('objects', 'buckets')
      and (roles && array['public', 'anon']::name[])
  loop
    execute format('drop policy %I on storage.%I', p.policyname, p.tablename);
  end loop;
end $$;

create policy "family read images" on storage.objects
  for select to authenticated
  using (bucket_id in ('item-images', 'receipt-images') and (select public.is_family()));
create policy "family upload images" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('item-images', 'receipt-images') and (select public.is_family()));
create policy "family update images" on storage.objects
  for update to authenticated
  using (bucket_id in ('item-images', 'receipt-images') and (select public.is_family()))
  with check (bucket_id in ('item-images', 'receipt-images') and (select public.is_family()));
create policy "family delete images" on storage.objects
  for delete to authenticated
  using (bucket_id in ('item-images', 'receipt-images') and (select public.is_family()));

-- 3. Security Advisor "Function Search Path Mutable".
alter function public.update_item_images_updated_at() set search_path = '';

-- 4. Check: every public table should show rowsecurity = true.
select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;
