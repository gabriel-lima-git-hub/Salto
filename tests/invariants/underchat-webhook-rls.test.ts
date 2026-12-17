import { beforeAll, describe, expect, it } from "vitest";

import {
  GOV_AGENT_A,
  GOV_MANAGER,
  GOV_ORG,
  countAs,
  seedGov,
  sql,
} from "./gov-helpers";

/**
 * RLS das tabelas do receptor Underchat (migration 0680).
 * Leitura org-scoped para membro autenticado; escrita direta recusada —
 * só o service_role grava (rota pública e APIs de manager).
 */

const ORG_B = "dddddddd-0000-4000-8000-000000000002";
const MANAGER_B = "dddddddd-1111-4000-8000-000000000002";
const EP_A = "dddddddd-5555-4000-8000-000000000001";
const EP_B = "dddddddd-5555-4000-8000-000000000002";
const EV_A = "dddddddd-6666-4000-8000-000000000001";
const EV_B = "dddddddd-6666-4000-8000-000000000002";

beforeAll(() => {
  seedGov();
  sql(`
    insert into auth.users (id, email)
      values ('${MANAGER_B}', 'underchat-manager-b@invariant.test')
      on conflict do nothing;
    insert into public.organizations (id, slug, legal_name, display_name)
      values ('${ORG_B}', 'underchat-inv-b', 'Underchat Invariant B', 'Underchat B')
      on conflict do nothing;
    insert into public.user_organizations (user_id, organization_id, role, accepted_at)
      values ('${MANAGER_B}', '${ORG_B}', 'manager', now())
      on conflict do nothing;

    insert into public.underchat_webhook_endpoints (id, organization_id, path_token)
      values
        ('${EP_A}', '${GOV_ORG}', 'underchat-tok-a-invariant'),
        ('${EP_B}', '${ORG_B}', 'underchat-tok-b-invariant')
      on conflict (id) do nothing;

    insert into public.underchat_webhook_events
      (id, organization_id, endpoint_id, event_id, event_type, payload)
      values
        ('${EV_A}', '${GOV_ORG}', '${EP_A}', 'evt-a', 'webhook.test', '{"id":"evt-a"}'::jsonb),
        ('${EV_B}', '${ORG_B}', '${EP_B}', 'evt-b', 'webhook.test', '{"id":"evt-b"}'::jsonb)
      on conflict (id) do nothing;
  `);
});

describe("underchat_webhook_endpoints + underchat_webhook_events — RLS", () => {
  it("membro da org A lê o próprio endereço e zero do vizinho", () => {
    expect(
      countAs(GOV_AGENT_A, `select count(*) from public.underchat_webhook_endpoints where id = '${EP_A}';`),
    ).toBe(1);
    expect(
      countAs(GOV_AGENT_A, `select count(*) from public.underchat_webhook_endpoints where id = '${EP_B}';`),
    ).toBe(0);
    expect(
      countAs(
        GOV_AGENT_A,
        `select count(*) from public.underchat_webhook_endpoints where organization_id = '${ORG_B}';`,
      ),
    ).toBe(0);
  });

  it("manager B não vê o endereço nem o evento da org A", () => {
    expect(
      countAs(MANAGER_B, `select count(*) from public.underchat_webhook_endpoints where id = '${EP_A}';`),
    ).toBe(0);
    expect(
      countAs(MANAGER_B, `select count(*) from public.underchat_webhook_events where id = '${EV_A}';`),
    ).toBe(0);
    expect(
      countAs(MANAGER_B, `select count(*) from public.underchat_webhook_events where id = '${EV_B}';`),
    ).toBe(1);
  });

  it("membro da org A lê o próprio evento e zero do vizinho", () => {
    expect(
      countAs(GOV_MANAGER, `select count(*) from public.underchat_webhook_events where id = '${EV_A}';`),
    ).toBe(1);
    expect(
      countAs(GOV_MANAGER, `select count(*) from public.underchat_webhook_events where organization_id = '${ORG_B}';`),
    ).toBe(0);
  });

  it("authenticated não tem INSERT — só o servidor grava", () => {
    expect(
      sql(`select has_table_privilege('authenticated', 'public.underchat_webhook_endpoints', 'INSERT')::text;`),
    ).toBe("false");
    expect(
      sql(`select has_table_privilege('authenticated', 'public.underchat_webhook_events', 'INSERT')::text;`),
    ).toBe("false");
    expect(
      sql(`select has_table_privilege('anon', 'public.underchat_webhook_events', 'SELECT')::text;`),
    ).toBe("false");
  });
});
