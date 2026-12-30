-- Apply first. Creates firms, advisors, and memberships.
-- The first sign-up creates a firm for that advisor.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.firms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.advisors (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.firm_memberships (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id),
  advisor_id uuid not null references public.advisors (id),
  role text not null default 'advisor' check (role in ('owner', 'advisor')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (firm_id, advisor_id)
);

create index firm_memberships_advisor_id_idx
  on public.firm_memberships (advisor_id)
  where deleted_at is null;

create index firm_memberships_firm_id_idx
  on public.firm_memberships (firm_id)
  where deleted_at is null;

create trigger firms_set_updated_at
  before update on public.firms
  for each row execute procedure private.set_updated_at();

create trigger advisors_set_updated_at
  before update on public.advisors
  for each row execute procedure private.set_updated_at();

create trigger firm_memberships_set_updated_at
  before update on public.firm_memberships
  for each row execute procedure private.set_updated_at();

create or replace function private.handle_new_advisor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_firm uuid;
  firm_label text;
begin
  firm_label := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Advisor');

  insert into public.advisors (id, email, display_name)
  values (new.id, new.email, firm_label);

  insert into public.firms (name)
  values (firm_label || '''s firm')
  returning id into new_firm;

  insert into public.firm_memberships (firm_id, advisor_id, role)
  values (new_firm, new.id, 'owner');

  return new;
end;
$$;

create or replace function private.is_firm_member(target_firm uuid)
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
      and deleted_at is null
  );
$$;

revoke all on function private.handle_new_advisor() from public, anon, authenticated;
revoke all on function private.set_updated_at() from public, anon, authenticated;
revoke all on function private.is_firm_member(uuid) from public, anon, authenticated;
grant execute on function private.is_firm_member(uuid) to authenticated;
grant usage on schema private to authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure private.handle_new_advisor();

alter table public.firms enable row level security;
alter table public.firms force row level security;
alter table public.advisors enable row level security;
alter table public.advisors force row level security;
alter table public.firm_memberships enable row level security;
alter table public.firm_memberships force row level security;

revoke all on table public.firms from anon, authenticated;
revoke all on table public.advisors from anon, authenticated;
revoke all on table public.firm_memberships from anon, authenticated;

grant select, update on table public.firms to authenticated;
grant select, update on table public.advisors to authenticated;
grant select on table public.firm_memberships to authenticated;
grant all on table public.firms to service_role;
grant all on table public.advisors to service_role;
grant all on table public.firm_memberships to service_role;

create policy firms_select_member
  on public.firms
  for select
  to authenticated
  using (
    deleted_at is null
    and (select private.is_firm_member(id))
  );

create policy firms_update_member
  on public.firms
  for update
  to authenticated
  using (
    (select private.is_firm_member(id))
  )
  with check (
    (select private.is_firm_member(id))
  );

create policy advisors_select_same_firm
  on public.advisors
  for select
  to authenticated
  using (
    deleted_at is null
    and (
      id = (select auth.uid())
      or id in (
        select membership.advisor_id
        from public.firm_memberships membership
        where membership.deleted_at is null
          and (select private.is_firm_member(membership.firm_id))
      )
    )
  );

create policy advisors_update_self
  on public.advisors
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy memberships_select_own_firm
  on public.firm_memberships
  for select
  to authenticated
  using (
    deleted_at is null
    and (select private.is_firm_member(firm_id))
  );
