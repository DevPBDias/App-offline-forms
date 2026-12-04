create table if not exists public.anexo_a (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  schema_version integer not null default 1,
  data jsonb not null default '{}'::jsonb,
  sync_status text not null default 'pending',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create table if not exists public.anexo_b (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  schema_version integer not null default 1,
  data jsonb not null default '{}'::jsonb,
  sync_status text not null default 'pending',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create table if not exists public.anexo_c (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  schema_version integer not null default 1,
  data jsonb not null default '{}'::jsonb,
  sync_status text not null default 'pending',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz
);

create table if not exists public.photographs (
  id uuid primary key,
  record_id uuid not null,
  record_type text not null check (record_type in ('anexo_a', 'anexo_b', 'anexo_c')),
  owner_id uuid not null references auth.users(id) on delete cascade,
  mime_type text not null,
  size bigint not null,
  captured_at timestamptz not null,
  latitude double precision,
  longitude double precision,
  original_name text,
  "order" integer not null default 0,
  storage_path text not null,
  uploaded_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.sync_operations (
  id uuid primary key,
  idempotency_key text not null unique,
  record_id uuid not null,
  record_type text not null,
  operation_type text not null,
  payload jsonb not null,
  created_at timestamptz not null default timezone('utc', now()),
  owner_id uuid not null references auth.users(id) on delete cascade
);

alter table public.anexo_a enable row level security;
alter table public.anexo_b enable row level security;
alter table public.anexo_c enable row level security;
alter table public.photographs enable row level security;
alter table public.sync_operations enable row level security;

create policy "owners can read own anexo_a" on public.anexo_a for select using (owner_id = auth.uid());
create policy "owners can insert own anexo_a" on public.anexo_a for insert with check (owner_id = auth.uid());
create policy "owners can update own anexo_a" on public.anexo_a for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owners can delete own anexo_a" on public.anexo_a for delete using (owner_id = auth.uid());

create policy "owners can read own anexo_b" on public.anexo_b for select using (owner_id = auth.uid());
create policy "owners can insert own anexo_b" on public.anexo_b for insert with check (owner_id = auth.uid());
create policy "owners can update own anexo_b" on public.anexo_b for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owners can delete own anexo_b" on public.anexo_b for delete using (owner_id = auth.uid());

create policy "owners can read own anexo_c" on public.anexo_c for select using (owner_id = auth.uid());
create policy "owners can insert own anexo_c" on public.anexo_c for insert with check (owner_id = auth.uid());
create policy "owners can update own anexo_c" on public.anexo_c for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owners can delete own anexo_c" on public.anexo_c for delete using (owner_id = auth.uid());

create policy "owners can manage own photographs" on public.photographs
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "owners can manage own sync operations" on public.sync_operations
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

insert into storage.buckets (id, name, public)
values ('siga-photographs', 'siga-photographs', false)
on conflict (id) do nothing;

create policy "owners can read own photographs bucket" on storage.objects
  for select using (
    bucket_id = 'siga-photographs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "owners can upload own photographs bucket" on storage.objects
  for insert with check (
    bucket_id = 'siga-photographs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "owners can update own photographs bucket" on storage.objects
  for update using (
    bucket_id = 'siga-photographs'
    and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id = 'siga-photographs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "owners can delete own photographs bucket" on storage.objects
  for delete using (
    bucket_id = 'siga-photographs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
