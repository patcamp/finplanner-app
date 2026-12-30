-- Apply second. Household plans are versioned JSONB. Scenarios are stored beside the plan.

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id),
  local_id text not null,
  plan jsonb not null,
  plan_version integer not null default 3,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (firm_id, local_id)
);

create table public.scenarios (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id),
  client_id uuid not null references public.clients (id),
  local_id text not null,
  name text not null,
  scenario jsonb not null,
  why text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (client_id, local_id)
);

create index clients_firm_id_idx on public.clients (firm_id) where deleted_at is null;
create index scenarios_client_id_idx on public.scenarios (client_id) where deleted_at is null;
create index scenarios_firm_id_idx on public.scenarios (firm_id) where deleted_at is null;

create trigger clients_set_updated_at
  before update on public.clients
  for each row execute procedure private.set_updated_at();

create trigger scenarios_set_updated_at
  before update on public.scenarios
  for each row execute procedure private.set_updated_at();

alter table public.clients enable row level security;
alter table public.clients force row level security;
alter table public.scenarios enable row level security;
alter table public.scenarios force row level security;

revoke all on table public.clients from anon, authenticated;
revoke all on table public.scenarios from anon, authenticated;
grant select, insert, update on table public.clients to authenticated;
grant select, insert, update on table public.scenarios to authenticated;
grant all on table public.clients to service_role;
grant all on table public.scenarios to service_role;

create policy clients_firm_access
  on public.clients
  for all
  to authenticated
  using (
    (select private.is_firm_member(firm_id))
  )
  with check (
    (select private.is_firm_member(firm_id))
  );

create policy scenarios_firm_access
  on public.scenarios
  for all
  to authenticated
  using (
    (select private.is_firm_member(firm_id))
  )
  with check (
    (select private.is_firm_member(firm_id))
  );
