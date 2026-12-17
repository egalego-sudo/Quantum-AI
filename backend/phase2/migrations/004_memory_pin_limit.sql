-- Enforce the per-user pin cap in PostgreSQL, including concurrent requests.
-- Additive schema change: this creates/replaces only the trigger function and trigger.
-- It does not delete, truncate, rewrite, or reset user memory rows.
create or replace function public.enforce_quantum_memory_pin_limit()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  pinned_count integer;
begin
  if tg_op = 'UPDATE' then
    if old.pinned is true
       and new.pinned is true
       and old.user_id is not distinct from new.user_id then
      return new;
    end if;
  end if;

  if new.pinned is not true then
    new.pinned_at := null;
    return new;
  end if;

  -- Serialize pin changes per user so concurrent requests cannot exceed 20.
  perform pg_advisory_xact_lock(hashtext('quantum-memory-pin:' || new.user_id::text));

  select count(*)::integer
    into pinned_count
    from public.user_memory_entries
   where user_id = new.user_id
     and pinned is true
     and id is distinct from new.id;

  if pinned_count >= 20 then
    raise exception 'A user may pin at most 20 memory entries.'
      using errcode = '54000', detail = 'PIN_LIMIT_REACHED';
  end if;

  if new.pinned_at is null then
    new.pinned_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_quantum_memory_pin_limit on public.user_memory_entries;
create trigger enforce_quantum_memory_pin_limit
before insert or update of pinned, user_id
on public.user_memory_entries
for each row
execute function public.enforce_quantum_memory_pin_limit();
