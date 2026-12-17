-- Additive only: no drop, truncate, delete or rewrite of existing rows.
alter table public.user_memory_entries add column if not exists pinned boolean not null default false;
alter table public.user_memory_entries add column if not exists pinned_at timestamptz;
create index if not exists user_memory_entries_pinned_idx
on public.user_memory_entries(user_id, pinned_at desc) where pinned;
