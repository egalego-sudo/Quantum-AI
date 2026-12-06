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
