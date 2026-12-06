-- QUANTUM AI account profiles and role boundary.
-- Supabase Auth owns passwords, email verification, JWT issuance and recovery.
-- The service-role key is server-only and must never be shipped in Android.

create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null default '',
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_profiles_role_idx on public.user_profiles(role);

create or replace function public.handle_new_quantum_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_profiles (id, email, display_name, role)
  values (
    new.id,
    lower(new.email),
    coalesce(left(new.raw_user_meta_data ->> 'display_name', 80), ''),
    'user'
  )
  on conflict (id) do update
    set email = excluded.email,
        display_name = case
          when public.user_profiles.display_name = '' then excluded.display_name
          else public.user_profiles.display_name
        end,
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_quantum_auth_user_created on auth.users;
create trigger on_quantum_auth_user_created
after insert or update of email on auth.users
for each row execute procedure public.handle_new_quantum_user();

alter table public.user_profiles enable row level security;

drop policy if exists "Users can read their own QUANTUM profile" on public.user_profiles;
create policy "Users can read their own QUANTUM profile"
on public.user_profiles for select
to authenticated
using (auth.uid() = id);

-- No client INSERT/UPDATE/DELETE policies are created. Role changes are
-- administrative operations performed only by a trusted server/database owner.
revoke all on public.user_profiles from anon, authenticated;
grant select on public.user_profiles to authenticated;
grant all on public.user_profiles to service_role;

comment on table public.user_profiles is
'QUANTUM AI account profile. Supabase Auth owns credentials; role is server-controlled.';

-- Opt-in, durable per-account memory. Values are JSON data, never executable instructions.
create table if not exists public.user_memory_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  namespace text not null default 'default' check (char_length(namespace) between 1 and 80),
  entry_key text not null check (char_length(entry_key) between 1 and 160),
  content jsonb not null,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, namespace, entry_key),
  check (cardinality(tags) <= 20)
);

create index if not exists user_memory_entries_owner_updated_idx
  on public.user_memory_entries(user_id, updated_at desc);
create index if not exists user_memory_entries_tags_idx
  on public.user_memory_entries using gin(tags);

alter table public.user_memory_entries enable row level security;
drop policy if exists "Users can manage their own QUANTUM memory" on public.user_memory_entries;
create policy "Users can manage their own QUANTUM memory"
on public.user_memory_entries for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Cloud memory is accessed through the authenticated backend API only. Do not
-- grant direct client table access; this keeps API size/count/consent checks
-- enforceable and prevents clients from bypassing the app's memory controls.
revoke all on public.user_memory_entries from anon, authenticated;
grant all on public.user_memory_entries to service_role;

create or replace function public.enforce_quantum_memory_bounds()
returns trigger language plpgsql set search_path = ''
as $
declare
  existing_count integer;
begin
  if pg_column_size(new.content) > 32768 then
    raise exception 'QUANTUM memory content exceeds 32 KiB' using errcode = '22001';
  end if;
  if cardinality(new.tags) > 20 then
    raise exception 'QUANTUM memory tag count exceeds 20' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(new.tags) as tag where char_length(tag) > 50) then
    raise exception 'QUANTUM memory tag exceeds 50 characters' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' then
    -- Serialize inserts for this account so concurrent requests cannot race
    -- past the per-user entry cap. An UPSERT of an existing key is an update
    -- semantically and must remain possible when the account is at the cap.
    perform pg_advisory_xact_lock(hashtext(new.user_id::text));
    if not exists (
      select 1 from public.user_memory_entries
      where user_id = new.user_id
        and namespace = new.namespace
        and entry_key = new.entry_key
    ) then
      select count(*) into existing_count
      from public.user_memory_entries
      where user_id = new.user_id;
      if existing_count >= 100 then
        raise exception 'QUANTUM memory entry limit reached' using errcode = '54000';
      end if;
    end if;
  end if;
  return new;
end;
$;

drop trigger if exists enforce_quantum_memory_bounds on public.user_memory_entries;
create trigger enforce_quantum_memory_bounds
before insert or update on public.user_memory_entries
for each row execute procedure public.enforce_quantum_memory_bounds();

create or replace function public.touch_quantum_memory_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists touch_quantum_memory_updated_at on public.user_memory_entries;
create trigger touch_quantum_memory_updated_at
before update on public.user_memory_entries
for each row execute procedure public.touch_quantum_memory_updated_at();
