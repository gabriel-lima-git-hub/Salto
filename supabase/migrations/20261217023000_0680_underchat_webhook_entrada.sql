-- manifest: Receptor do webhook de saída da Underchat: endereço por organização, segredo cifrado e um registro por evento (idempotente pelo id do fato). O arquivo geral de webhook passa a aceitar o provedor underchat no bloco único do CHECK.

-- ── tabelas ────────────────────────────────────────────────────────────────
-- Um endereço por organização: a URL com path_token é a identidade pública;
-- o segredo uc_whsec_ só entra cifrado. Sem o segredo a rota recusa — fail-closed.
create table if not exists public.underchat_webhook_endpoints (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  path_token text not null unique,
  secret_encrypted bytea,
  is_active boolean not null default true,
  last_received_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists underchat_webhook_endpoints_org_idx
  on public.underchat_webhook_endpoints (organization_id);

-- O registro do fato. unique (organization_id, event_id): reentrega devolve 200
-- sem criar segunda linha. payload é o envelope assinado; não vira contato nem
-- lead nesta etapa.
create table if not exists public.underchat_webhook_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  endpoint_id uuid not null references public.underchat_webhook_endpoints(id) on delete cascade,
  event_id text not null,
  event_type text not null,
  delivery_id text,
  attempt integer,
  occurred_at timestamptz,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  constraint underchat_webhook_events_org_event unique (organization_id, event_id)
);

create index if not exists underchat_webhook_events_org_received_idx
  on public.underchat_webhook_events (organization_id, received_at desc);

alter table public.underchat_webhook_endpoints enable row level security;
alter table public.underchat_webhook_events enable row level security;

drop policy if exists tenant_isolation_underchat_webhook_endpoints_select
  on public.underchat_webhook_endpoints;
create policy tenant_isolation_underchat_webhook_endpoints_select
  on public.underchat_webhook_endpoints
  for select using (
    (organization_id in (select public.fn_user_org_ids()))
    or public.fn_is_platform_admin()
  );

drop policy if exists tenant_isolation_underchat_webhook_events_select
  on public.underchat_webhook_events;
create policy tenant_isolation_underchat_webhook_events_select
  on public.underchat_webhook_events
  for select using (
    (organization_id in (select public.fn_user_org_ids()))
    or public.fn_is_platform_admin()
  );

revoke all on public.underchat_webhook_endpoints from public, anon, authenticated;
grant select on public.underchat_webhook_endpoints to authenticated;
grant all on public.underchat_webhook_endpoints to service_role;

revoke all on public.underchat_webhook_events from public, anon, authenticated;
grant select on public.underchat_webhook_events to authenticated;
grant all on public.underchat_webhook_events to service_role;

-- Lista COMPLETA do bloco único (issue #159) mais 'underchat'. Alargamento puro.
alter table public.webhook_events_log
  drop constraint if exists webhook_events_log_provider_check;
alter table public.webhook_events_log
  add constraint webhook_events_log_provider_check check (provider in (
    'waha', 'nuvemshop', 'generic', 'meta_cloud', 'zernio', 'datafy',
    'stripe', 'asaas', 'underchat'
  ));
