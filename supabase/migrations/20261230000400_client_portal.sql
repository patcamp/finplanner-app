-- Apply fourth, after assistant records. Do not apply from the application deploy.
-- Clients read a published snapshot. They do not read the advisor plan JSON.

create table public.client_accounts (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id),
  client_id uuid not null references public.clients (id),
  user_id uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (client_id, user_id)
);

create table public.client_visibility (
  client_id uuid primary key references public.clients (id),
  firm_id uuid not null references public.firms (id),
  show_net_worth boolean not null default true,
  show_goals boolean not null default true,
  show_readiness boolean not null default true,
  show_scenarios boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.client_portal_snapshots (
  client_id uuid primary key references public.clients (id),
  firm_id uuid not null references public.firms (id),
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index client_accounts_user_id_idx
  on public.client_accounts (user_id)
  where deleted_at is null;
create index client_accounts_firm_id_idx
  on public.client_accounts (firm_id)
  where deleted_at is null;
create index client_visibility_firm_id_idx on public.client_visibility (firm_id);
create index client_portal_snapshots_firm_id_idx on public.client_portal_snapshots (firm_id);

create trigger client_accounts_set_updated_at
  before update on public.client_accounts
  for each row execute procedure private.set_updated_at();

create trigger client_visibility_set_updated_at
  before update on public.client_visibility
  for each row execute procedure private.set_updated_at();

create trigger client_portal_snapshots_set_updated_at
  before update on public.client_portal_snapshots
  for each row execute procedure private.set_updated_at();

create or replace function private.is_client_for(target_client uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.client_accounts
    where client_id = target_client
      and user_id = (select auth.uid())
      and deleted_at is null
  );
$$;

revoke all on function private.is_client_for(uuid) from public, anon, authenticated;
grant execute on function private.is_client_for(uuid) to authenticated;

alter table public.client_accounts enable row level security;
alter table public.client_accounts force row level security;
alter table public.client_visibility enable row level security;
alter table public.client_visibility force row level security;
alter table public.client_portal_snapshots enable row level security;
alter table public.client_portal_snapshots force row level security;

revoke all on table public.client_accounts from anon, authenticated;
revoke all on table public.client_visibility from anon, authenticated;
revoke all on table public.client_portal_snapshots from anon, authenticated;

grant select, insert, update on table public.client_accounts to authenticated;
grant select, insert, update on table public.client_visibility to authenticated;
grant select, insert, update on table public.client_portal_snapshots to authenticated;
grant all on table public.client_accounts to service_role;
grant all on table public.client_visibility to service_role;
grant all on table public.client_portal_snapshots to service_role;

create policy client_accounts_firm_access
  on public.client_accounts
  for all
  to authenticated
  using ((select private.is_firm_member(firm_id)))
  with check ((select private.is_firm_member(firm_id)));

create policy client_visibility_advisor_access
  on public.client_visibility
  for all
  to authenticated
  using ((select private.is_firm_member(firm_id)))
  with check ((select private.is_firm_member(firm_id)));

create policy client_portal_snapshots_advisor_write
  on public.client_portal_snapshots
  for all
  to authenticated
  using ((select private.is_firm_member(firm_id)))
  with check ((select private.is_firm_member(firm_id)));

create policy client_portal_snapshots_client_read
  on public.client_portal_snapshots
  for select
  to authenticated
  using ((select private.is_client_for(client_id)));

-- Advisors publish only the fields allowed by client_visibility.
-- A hidden field must be absent from snapshot, so a client cannot read it.
create or replace function private.snapshot_matches_visibility()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  rules public.client_visibility%rowtype;
begin
  select * into rules from public.client_visibility where client_id = new.client_id;
  if not found then
    raise exception 'client visibility is required before publishing a portal snapshot';
  end if;
  if rules.show_net_worth is false and new.snapshot ? 'netWorth' then
    raise exception 'net worth is hidden for this household';
  end if;
  if rules.show_goals is false and new.snapshot ? 'goals' then
    raise exception 'goals are hidden for this household';
  end if;
  if rules.show_readiness is false and new.snapshot ? 'readiness' then
    raise exception 'readiness is hidden for this household';
  end if;
  if rules.show_scenarios is false and new.snapshot ? 'scenarios' then
    raise exception 'scenarios are hidden for this household';
  end if;
  return new;
end;
$$;

revoke all on function private.snapshot_matches_visibility() from public, anon, authenticated;

create trigger client_portal_snapshots_visibility
  before insert or update on public.client_portal_snapshots
  for each row execute procedure private.snapshot_matches_visibility();
