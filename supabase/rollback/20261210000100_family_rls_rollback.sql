-- EMERGENCY ONLY: undoes 20261210000100_family_rls.sql if the app breaks
-- after the lockdown. This RE-OPENS the database to anyone (the old, unsafe
-- state). Run, fix the problem, then run the lockdown again.

do $$
declare
  t record;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public' and tablename <> 'family_members'
  loop
    execute format('drop policy if exists "family only" on public.%I', t.tablename);
    execute format('grant all on public.%I to anon', t.tablename);
    execute format(
      'create policy "temporary open access" on public.%I for all to public using (true) with check (true)',
      t.tablename
    );
  end loop;
end $$;

drop policy if exists "family read images" on storage.objects;
drop policy if exists "family upload images" on storage.objects;
drop policy if exists "family update images" on storage.objects;
drop policy if exists "family delete images" on storage.objects;

create policy "temporary open images" on storage.objects
  for all to public
  using (bucket_id in ('item-images', 'receipt-images'))
  with check (bucket_id in ('item-images', 'receipt-images'));
