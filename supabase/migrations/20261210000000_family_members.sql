-- Step A of the security lockdown. ADDITIVE ONLY: changes nothing for the
-- running app. Run this BEFORE deploying the login version of the app.
--
-- family_members = the Supabase Auth accounts allowed into the app.
-- Add a person after they have signed in once (their id is shown on the
-- "account not approved" screen, or in Dashboard -> Authentication -> Users):
--   insert into public.family_members (auth_user_id, note)
--   select id, email from auth.users where email = 'someone@example.com';

create table if not exists public.family_members (
  auth_user_id uuid primary key references auth.users (id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);

alter table public.family_members enable row level security;
revoke all on public.family_members from anon;

drop policy if exists "member can see own row" on public.family_members;
create policy "member can see own row" on public.family_members
  for select to authenticated
  using (auth_user_id = (select auth.uid()));

-- True when the caller is a signed-in family member. SECURITY DEFINER so it
-- can read family_members regardless of RLS; fixed empty search_path so it
-- can't be hijacked by objects in other schemas.
create or replace function public.is_family()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.family_members where auth_user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_family() from public, anon;
grant execute on function public.is_family() to authenticated;

-- Atomic +/- for list quantities: two phones tapping the same item at the
-- same moment both count (the app used to send the absolute new value, so
-- the second write overwrote the first). SECURITY INVOKER: the caller's RLS applies.
create or replace function public.increment_item_quantity(p_item_id uuid, p_delta integer)
returns public.grocery_items
language sql
security invoker
set search_path = ''
as $$
  update public.grocery_items
     set quantity = greatest(1, quantity + p_delta)
   where id = p_item_id
  returning *;
$$;

revoke all on function public.increment_item_quantity(uuid, integer) from public, anon;
grant execute on function public.increment_item_quantity(uuid, integer) to authenticated;
