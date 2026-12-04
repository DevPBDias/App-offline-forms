create or replace function public.is_siga_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) in (
    'ricdias1969@gmail.com',
    'devpbdias@gmail.com'
  );
$$;

revoke all on function public.is_siga_admin() from public;
grant execute on function public.is_siga_admin() to anon, authenticated;

drop policy if exists "owners can read own anexo_a" on public.anexo_a;
create policy "owners and admins can read anexo_a"
  on public.anexo_a for select
  using (owner_id = auth.uid() or public.is_siga_admin());

drop policy if exists "owners can read own anexo_b" on public.anexo_b;
create policy "owners and admins can read anexo_b"
  on public.anexo_b for select
  using (owner_id = auth.uid() or public.is_siga_admin());

drop policy if exists "owners can read own anexo_c" on public.anexo_c;
create policy "owners and admins can read anexo_c"
  on public.anexo_c for select
  using (owner_id = auth.uid() or public.is_siga_admin());

drop policy if exists "owners can insert own anexo_a" on public.anexo_a;
create policy "owners and admins can insert anexo_a"
  on public.anexo_a for insert
  with check (owner_id = auth.uid() or public.is_siga_admin());
drop policy if exists "owners can update own anexo_a" on public.anexo_a;
create policy "owners and admins can update anexo_a"
  on public.anexo_a for update
  using (owner_id = auth.uid() or public.is_siga_admin())
  with check (owner_id = auth.uid() or public.is_siga_admin());

drop policy if exists "owners can insert own anexo_b" on public.anexo_b;
create policy "owners and admins can insert anexo_b"
  on public.anexo_b for insert
  with check (owner_id = auth.uid() or public.is_siga_admin());
drop policy if exists "owners can update own anexo_b" on public.anexo_b;
create policy "owners and admins can update anexo_b"
  on public.anexo_b for update
  using (owner_id = auth.uid() or public.is_siga_admin())
  with check (owner_id = auth.uid() or public.is_siga_admin());

drop policy if exists "owners can insert own anexo_c" on public.anexo_c;
create policy "owners and admins can insert anexo_c"
  on public.anexo_c for insert
  with check (owner_id = auth.uid() or public.is_siga_admin());
drop policy if exists "owners can update own anexo_c" on public.anexo_c;
create policy "owners and admins can update anexo_c"
  on public.anexo_c for update
  using (owner_id = auth.uid() or public.is_siga_admin())
  with check (owner_id = auth.uid() or public.is_siga_admin());

drop policy if exists "owners can manage own photographs" on public.photographs;
create policy "owners manage and admins read photographs"
  on public.photographs for all
  using (owner_id = auth.uid() or public.is_siga_admin())
  with check (owner_id = auth.uid() or public.is_siga_admin());

create or replace function public.admin_list_records()
returns table (
  record_id uuid,
  record_type text,
  owner_id uuid,
  schema_version integer,
  owner_email text,
  data jsonb,
  sync_status text,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_siga_admin() then
    raise exception 'Acesso restrito ao administrador.' using errcode = '42501';
  end if;

  return query
    select a.id, 'anexo_a'::text, a.owner_id, a.schema_version, u.email::text, a.data,
      a.sync_status, a.created_at, a.updated_at
    from public.anexo_a a
    left join auth.users u on u.id = a.owner_id
    where a.deleted_at is null
    union all
    select b.id, 'anexo_b'::text, b.owner_id, b.schema_version, u.email::text, b.data,
      b.sync_status, b.created_at, b.updated_at
    from public.anexo_b b
    left join auth.users u on u.id = b.owner_id
    where b.deleted_at is null
    union all
    select c.id, 'anexo_c'::text, c.owner_id, c.schema_version, u.email::text, c.data,
      c.sync_status, c.created_at, c.updated_at
    from public.anexo_c c
    left join auth.users u on u.id = c.owner_id
    where c.deleted_at is null
    order by 8 desc;
end;
$$;

revoke all on function public.admin_list_records() from public;
grant execute on function public.admin_list_records() to authenticated;

create or replace function public.admin_delete_record(target_record_id uuid, target_record_type text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_siga_admin() then
    raise exception 'Acesso restrito ao administrador.' using errcode = '42501';
  end if;

  if target_record_type = 'anexo_a' then
    update public.anexo_a set deleted_at = pg_catalog.now(), sync_status = 'synced', updated_at = pg_catalog.now() where id = target_record_id;
  elsif target_record_type = 'anexo_b' then
    update public.anexo_b set deleted_at = pg_catalog.now(), sync_status = 'synced', updated_at = pg_catalog.now() where id = target_record_id;
  elsif target_record_type = 'anexo_c' then
    update public.anexo_c set deleted_at = pg_catalog.now(), sync_status = 'synced', updated_at = pg_catalog.now() where id = target_record_id;
  else
    raise exception 'Tipo de formulário inválido.' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.admin_delete_record(uuid, text) from public;
grant execute on function public.admin_delete_record(uuid, text) to authenticated;

create policy "admins can read all photographs bucket" on storage.objects
  for select using (
    bucket_id = 'siga-photographs'
    and public.is_siga_admin()
  );

create policy "admins can manage all photographs bucket" on storage.objects
  for all using (
    bucket_id = 'siga-photographs'
    and public.is_siga_admin()
  ) with check (
    bucket_id = 'siga-photographs'
    and public.is_siga_admin()
  );
