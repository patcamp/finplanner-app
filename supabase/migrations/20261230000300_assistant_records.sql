-- Apply third. Assistant memory, chat history, and the AI audit log.

create table public.assistant_memory (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id),
  client_id uuid not null references public.clients (id),
  scenario_local_id text,
  local_id text not null,
  kind text not null,
  body text not null,
  approved boolean not null default true,
  occurred_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (client_id, local_id)
);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id),
  client_id uuid not null references public.clients (id),
  role text not null check (role in ('user', 'assistant')),
  body text not null,
  drafted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.ai_audit_log (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms (id),
  client_id uuid not null references public.clients (id),
  advisor_id uuid not null references public.advisors (id),
  model text not null,
  prompt_summary text not null,
  tools text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index assistant_memory_client_id_idx
  on public.assistant_memory (client_id)
  where deleted_at is null;
create index chat_messages_client_id_idx
  on public.chat_messages (client_id, created_at)
  where deleted_at is null;
create index ai_audit_log_client_id_idx
  on public.ai_audit_log (client_id, created_at);

create trigger assistant_memory_set_updated_at
  before update on public.assistant_memory
  for each row execute procedure private.set_updated_at();

create trigger chat_messages_set_updated_at
  before update on public.chat_messages
  for each row execute procedure private.set_updated_at();

create trigger ai_audit_log_set_updated_at
  before update on public.ai_audit_log
  for each row execute procedure private.set_updated_at();

alter table public.assistant_memory enable row level security;
alter table public.assistant_memory force row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_messages force row level security;
alter table public.ai_audit_log enable row level security;
alter table public.ai_audit_log force row level security;

revoke all on table public.assistant_memory from anon, authenticated;
revoke all on table public.chat_messages from anon, authenticated;
revoke all on table public.ai_audit_log from anon, authenticated;

grant select, insert, update on table public.assistant_memory to authenticated;
grant select, insert, update on table public.chat_messages to authenticated;
grant select, insert on table public.ai_audit_log to authenticated;
grant all on table public.assistant_memory to service_role;
grant all on table public.chat_messages to service_role;
grant all on table public.ai_audit_log to service_role;

create policy assistant_memory_firm_access
  on public.assistant_memory
  for all
  to authenticated
  using (
    (select private.is_firm_member(firm_id))
  )
  with check (
    (select private.is_firm_member(firm_id))
  );

create policy chat_messages_firm_access
  on public.chat_messages
  for all
  to authenticated
  using (
    (select private.is_firm_member(firm_id))
  )
  with check (
    (select private.is_firm_member(firm_id))
  );

create policy ai_audit_log_select_firm
  on public.ai_audit_log
  for select
  to authenticated
  using (
    (select private.is_firm_member(firm_id))
  );

create policy ai_audit_log_insert_firm
  on public.ai_audit_log
  for insert
  to authenticated
  with check (
    advisor_id = (select auth.uid())
    and (select private.is_firm_member(firm_id))
  );
