-- Distributed request counters for QUANTUM AI.
-- Enable on the backend with RATE_LIMIT_STORE=supabase.
-- Only the service role may call the counter function; the Android app never
-- receives the service-role key.

create table if not exists public.api_rate_limit_counters (
  client_key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (client_key, window_start)
);

create index if not exists api_rate_limit_counters_window_start_idx
  on public.api_rate_limit_counters (window_start);

create or replace function public.quantum_rate_limit_hit(
  p_key text,
  p_window_start timestamptz,
  p_window_ms integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  current_hits integer;
begin
  if p_key is null or length(p_key) = 0 or length(p_key) > 200 then
    raise exception 'invalid rate-limit key';
  end if;
  if p_window_ms is null or p_window_ms < 1000 or p_window_ms > 3600000 then
    raise exception 'invalid rate-limit window';
  end if;

  insert into public.api_rate_limit_counters (client_key, window_start, hits)
  values (p_key, p_window_start, 1)
  on conflict (client_key, window_start)
  do update set hits = public.api_rate_limit_counters.hits + 1
  returning hits into current_hits;

  delete from public.api_rate_limit_counters
  where window_start < p_window_start - (p_window_ms * 2) * interval '1 millisecond';

  return current_hits;
end;
$$;

revoke all on function public.quantum_rate_limit_hit(text, timestamptz, integer) from public;
revoke all on table public.api_rate_limit_counters from anon, authenticated;
grant execute on function public.quantum_rate_limit_hit(text, timestamptz, integer) to service_role;
