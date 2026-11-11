-- Neighborhood 311 Follow-Through: run this once in Supabase (SQL Editor → New query → paste → Run).
-- Only the website's server can read or write any of this: no table or function is open to the public.

create table if not exists reports (
  id text primary key,
  token text not null,                       -- the resident's private link key
  created_at timestamptz not null default now(),
  data jsonb not null default '{}'::jsonb    -- the report, the agent's records, lookups and messages
);
create index if not exists reports_created_at on reports (created_at desc);

create table if not exists usage (
  day date not null,
  key text not null,
  n int not null default 0,
  primary key (day, key)
);

create table if not exists city_data (
  id int primary key,
  data jsonb not null,                       -- the city's open 311 cases (built daily by the server)
  updated_at timestamptz not null default now()
);

alter table reports enable row level security;
alter table usage enable row level security;
alter table city_data enable row level security;
-- No policies on purpose: the public (anon) and signed-in users get nothing. The server uses the service role key.

-- Merge fields into a report in one step, so two updates never overwrite each other
create or replace function patch_report(p_id text, p_patch jsonb) returns jsonb
language sql as $$
  update reports set data = data || p_patch where id = p_id returning data
$$;

-- Add one message to a report's conversation in one step
create or replace function append_followup(p_id text, p_item jsonb) returns jsonb
language sql as $$
  update reports
  set data = jsonb_set(data, '{followups}', coalesce(data->'followups', '[]'::jsonb) || jsonb_build_array(p_item))
  where id = p_id
  returning data
$$;

-- Count one use for today; true while still within the limit
create or replace function take_quota(p_key text, p_limit int) returns boolean
language plpgsql as $$
declare v int;
begin
  insert into usage (day, key, n) values (current_date, p_key, 1)
  on conflict (day, key) do update set n = usage.n + 1
  returning n into v;
  return v <= p_limit;
end
$$;

revoke execute on function patch_report(text, jsonb), append_followup(text, jsonb), take_quota(text, int) from public, anon, authenticated;
grant execute on function patch_report(text, jsonb), append_followup(text, jsonb), take_quota(text, int) to service_role;

-- Private storage for the blurred photos (and each original, only until its blurred copy is made)
insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict (id) do nothing;
