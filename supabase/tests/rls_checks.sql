-- Manual RLS checks. Do not run these against production data you care about.
-- Apply the three migrations on a scratch database first, then run this file as postgres.
--
-- Expected results:
-- 1. Advisor A can read firm A clients.
-- 2. Advisor B cannot read firm A clients.
-- 3. Anonymous role cannot read clients.
-- 4. Every public table in this app has row level security enabled.

select relname, relrowsecurity, relforcerowsecurity
from pg_class
where relnamespace = 'public'::regnamespace
  and relkind = 'r'
  and relname in (
    'firms',
    'advisors',
    'firm_memberships',
    'clients',
    'scenarios',
    'assistant_memory',
    'chat_messages',
    'ai_audit_log'
  )
order by relname;

-- After creating two auth users in a scratch project:
-- set request.jwt.claim.sub to advisor A, then:
--   select count(*) from public.clients; -- only firm A rows
-- set request.jwt.claim.sub to advisor B, then:
--   select count(*) from public.clients where firm_id = '<firm A>'; -- 0
