-- Apply fifth, after the client portal migration. Do not apply from the application deploy.
-- Roles stay scoped to a firm. Clients are linked through client_accounts, not advisor memberships.

alter table public.firm_memberships
  drop constraint if exists firm_memberships_role_check;

alter table public.firm_memberships
  add constraint firm_memberships_role_check
  check (role in ('owner', 'admin', 'advisor'));

alter table public.firms
  add column if not exists display_name text,
  add column if not exists accent_color text,
  add column if not exists logo_url text;

create or replace function private.is_firm_admin(target_firm uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.firm_memberships
    where firm_id = target_firm
      and advisor_id = (select auth.uid())
      and role in ('owner', 'admin')
      and deleted_at is null
  );
$$;

revoke all on function private.is_firm_admin(uuid) from public, anon, authenticated;
grant execute on function private.is_firm_admin(uuid) to authenticated;

drop policy if exists firms_update_member on public.firms;

create policy firms_update_admin
  on public.firms
  for update
  to authenticated
  using ((select private.is_firm_admin(id)))
  with check ((select private.is_firm_admin(id)));

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id),
  actor_id uuid not null references auth.users (id),
  action text not null check (action in ('sign_in', 'plan_change', 'visibility_change')),
  client_id uuid references public.clients (id),
  detail text not null,
  created_at timestamptz not null default now()
);

create index audit_events_firm_id_created_at_idx
  on public.audit_events (firm_id, created_at desc);

alter table public.audit_events enable row level security;
alter table public.audit_events force row level security;

revoke all on table public.audit_events from anon, authenticated;
grant select, insert on table public.audit_events to authenticated;
grant all on table public.audit_events to service_role;

create policy audit_events_firm_read
  on public.audit_events
  for select
  to authenticated
  using ((select private.is_firm_member(firm_id)));

create policy audit_events_actor_insert
  on public.audit_events
  for insert
  to authenticated
  with check (
    actor_id = (select auth.uid())
    and (select private.is_firm_member(firm_id))
  );
