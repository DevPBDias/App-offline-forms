create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  account_status text not null default 'active'
    check (account_status in ('invited', 'active', 'disabled')),
  full_name text,
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.user_profiles enable row level security;
revoke all on public.user_profiles from public, anon, authenticated;
grant select on public.user_profiles to authenticated;

insert into public.user_profiles (user_id, role, account_status, full_name)
select
  u.id,
  case
    when lower(coalesce(u.email, '')) in (
      'ricdias1969@gmail.com',
      'devpbdias@gmail.com'
    ) then 'admin'
    else 'member'
  end,
  case
    when lower(coalesce(u.email, '')) in (
      'ricdias1969@gmail.com',
      'devpbdias@gmail.com'
    ) or u.email_confirmed_at is not null then 'active'
    else 'invited'
  end,
  nullif(btrim(coalesce(
    u.raw_user_meta_data ->> 'full_name',
    u.raw_user_meta_data ->> 'name',
    ''
  )), '')
from auth.users u
on conflict (user_id) do nothing;

update auth.users u
set raw_app_meta_data =
  coalesce(u.raw_app_meta_data, '{}'::jsonb) ||
  jsonb_build_object('siga_role', p.role)
from public.user_profiles p
where p.user_id = u.id;

create or replace function public.is_siga_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_profiles p
    where p.user_id = auth.uid()
      and p.account_status = 'active'
  );
$$;

create or replace function public.is_siga_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_profiles p
    where p.user_id = auth.uid()
      and p.role = 'admin'
      and p.account_status = 'active'
  );
$$;

revoke all on function public.is_siga_active_user() from public, anon, authenticated;
revoke all on function public.is_siga_admin() from public, anon, authenticated;
grant execute on function public.is_siga_active_user() to authenticated;
grant execute on function public.is_siga_admin() to authenticated;

drop policy if exists "active users can read permitted profiles" on public.user_profiles;
create policy "active users can read permitted profiles"
  on public.user_profiles for select
  using (
    (user_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  );

create or replace function public.handle_new_siga_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_profiles (user_id, role, account_status, full_name)
  values (
    new.id,
    'member',
    case when new.email_confirmed_at is null then 'invited' else 'active' end,
    nullif(btrim(coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      ''
    )), '')
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create or replace function public.activate_confirmed_siga_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    update public.user_profiles
    set account_status = 'active',
        updated_at = timezone('utc', now())
    where user_id = new.id
      and account_status = 'invited';
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_siga_profile on auth.users;
create trigger on_auth_user_created_siga_profile
  after insert on auth.users
  for each row execute function public.handle_new_siga_user();

drop trigger if exists on_auth_user_confirmed_siga_profile on auth.users;
create trigger on_auth_user_confirmed_siga_profile
  after update of email_confirmed_at on auth.users
  for each row execute function public.activate_confirmed_siga_user();

drop policy if exists "owners can read own anexo_a" on public.anexo_a;
drop policy if exists "owners and admins can read anexo_a" on public.anexo_a;
create policy "active owners and admins can read anexo_a"
  on public.anexo_a for select
  using (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  );

drop policy if exists "owners can insert own anexo_a" on public.anexo_a;
drop policy if exists "owners and admins can insert anexo_a" on public.anexo_a;
create policy "active owners and admins can insert anexo_a"
  on public.anexo_a for insert
  with check (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  );

drop policy if exists "owners can update own anexo_a" on public.anexo_a;
drop policy if exists "owners and admins can update anexo_a" on public.anexo_a;
create policy "active owners and admins can update anexo_a"
  on public.anexo_a for update
  using (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  )
  with check (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  );

drop policy if exists "owners can delete own anexo_a" on public.anexo_a;
create policy "active owners can delete own anexo_a"
  on public.anexo_a for delete
  using (owner_id = auth.uid() and public.is_siga_active_user());

drop policy if exists "owners can read own anexo_b" on public.anexo_b;
drop policy if exists "owners and admins can read anexo_b" on public.anexo_b;
create policy "active owners and admins can read anexo_b"
  on public.anexo_b for select
  using (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  );

drop policy if exists "owners can insert own anexo_b" on public.anexo_b;
drop policy if exists "owners and admins can insert anexo_b" on public.anexo_b;
create policy "active owners and admins can insert anexo_b"
  on public.anexo_b for insert
  with check (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  );

drop policy if exists "owners can update own anexo_b" on public.anexo_b;
drop policy if exists "owners and admins can update anexo_b" on public.anexo_b;
create policy "active owners and admins can update anexo_b"
  on public.anexo_b for update
  using (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  )
  with check (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  );

drop policy if exists "owners can delete own anexo_b" on public.anexo_b;
create policy "active owners can delete own anexo_b"
  on public.anexo_b for delete
  using (owner_id = auth.uid() and public.is_siga_active_user());

drop policy if exists "owners can read own anexo_c" on public.anexo_c;
drop policy if exists "owners and admins can read anexo_c" on public.anexo_c;
create policy "active owners and admins can read anexo_c"
  on public.anexo_c for select
  using (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  );

drop policy if exists "owners can insert own anexo_c" on public.anexo_c;
drop policy if exists "owners and admins can insert anexo_c" on public.anexo_c;
create policy "active owners and admins can insert anexo_c"
  on public.anexo_c for insert
  with check (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  );

drop policy if exists "owners can update own anexo_c" on public.anexo_c;
drop policy if exists "owners and admins can update anexo_c" on public.anexo_c;
create policy "active owners and admins can update anexo_c"
  on public.anexo_c for update
  using (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  )
  with check (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  );

drop policy if exists "owners can delete own anexo_c" on public.anexo_c;
create policy "active owners can delete own anexo_c"
  on public.anexo_c for delete
  using (owner_id = auth.uid() and public.is_siga_active_user());

drop policy if exists "owners can manage own photographs" on public.photographs;
drop policy if exists "owners manage and admins read photographs" on public.photographs;
create policy "active owners and admins can manage photographs"
  on public.photographs for all
  using (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  )
  with check (
    (owner_id = auth.uid() and public.is_siga_active_user())
    or public.is_siga_admin()
  );

drop policy if exists "owners can manage own sync operations" on public.sync_operations;
create policy "active owners can manage own sync operations"
  on public.sync_operations for all
  using (owner_id = auth.uid() and public.is_siga_active_user())
  with check (owner_id = auth.uid() and public.is_siga_active_user());

drop policy if exists "owners can read own photographs bucket" on storage.objects;
create policy "active owners can read own photographs bucket"
  on storage.objects for select
  using (
    bucket_id = 'siga-photographs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_siga_active_user()
  );

drop policy if exists "owners can upload own photographs bucket" on storage.objects;
create policy "active owners can upload own photographs bucket"
  on storage.objects for insert
  with check (
    bucket_id = 'siga-photographs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_siga_active_user()
  );

drop policy if exists "owners can update own photographs bucket" on storage.objects;
create policy "active owners can update own photographs bucket"
  on storage.objects for update
  using (
    bucket_id = 'siga-photographs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_siga_active_user()
  )
  with check (
    bucket_id = 'siga-photographs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_siga_active_user()
  );

drop policy if exists "owners can delete own photographs bucket" on storage.objects;
create policy "active owners can delete own photographs bucket"
  on storage.objects for delete
  using (
    bucket_id = 'siga-photographs'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_siga_active_user()
  );

drop policy if exists "admins can read all photographs bucket" on storage.objects;
drop policy if exists "admins can manage all photographs bucket" on storage.objects;
create policy "active admins can manage all photographs bucket"
  on storage.objects for all
  using (
    bucket_id = 'siga-photographs'
    and public.is_siga_admin()
  )
  with check (
    bucket_id = 'siga-photographs'
    and public.is_siga_admin()
  );
