/**
 * GET /api/v1/underchat/webhook-events — últimos registros recebidos da Underchat.
 * Leitura pela sessão (RLS); organization_id filtrado de novo.
 */
import { randomUUID } from "node:crypto";

import { ok, fail } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "underchat_webhook_events" });
  if (!authz.ok) return authz.response;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("underchat_webhook_events")
    .select("id, event_id, event_type, delivery_id, attempt, occurred_at, received_at, payload")
    .eq("organization_id", authz.org.orgId)
    .order("received_at", { ascending: false })
    .limit(50);
  if (error) return fail("internal_error", error.message, 500, { requestId });
  return ok(data ?? [], { requestId });
}
