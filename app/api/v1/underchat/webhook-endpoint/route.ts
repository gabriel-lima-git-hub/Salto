import { requireSupportWrite } from "@/lib/impersonate/support";
/**
 * GET  /api/v1/underchat/webhook-endpoint — endereço da org (sem o segredo).
 * POST /api/v1/underchat/webhook-endpoint — cria o endereço se ainda não existir.
 * PATCH /api/v1/underchat/webhook-endpoint — grava o segredo e/ou pausa.
 */
import { randomBytes, randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { ok, fail } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/require-role";
import { traduzir } from "@/lib/i18n/dicionario";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { encryptWebhookSecret } from "@/lib/webhooks/secrets";

export const dynamic = "force-dynamic";

const patchSchema = z
  .object({
    secret: z.string().min(8).max(200).optional(),
    is_active: z.boolean().optional(),
  })
  .refine((v) => v.secret !== undefined || v.is_active !== undefined, {
    message: "nada para atualizar",
  });

function visivel(row: {
  id: string;
  path_token: string;
  is_active: boolean;
  last_received_at: string | null;
  secret_encrypted: string | null;
  created_at: string;
}) {
  return {
    id: row.id,
    path_token: row.path_token,
    is_active: row.is_active,
    last_received_at: row.last_received_at,
    has_secret: Boolean(row.secret_encrypted),
    created_at: row.created_at,
  };
}

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "underchat_webhook_endpoints" });
  if (!authz.ok) return authz.response;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("underchat_webhook_endpoints")
    .select("id, path_token, is_active, last_received_at, secret_encrypted, created_at")
    .eq("organization_id", authz.org.orgId)
    .maybeSingle();
  if (error) return fail("internal_error", error.message, 500, { requestId });
  return ok(data ? visivel(data) : null, { requestId });
}

export async function POST(): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "underchat_webhook_endpoints" });
  if (!authz.ok) return authz.response;

  const admin = createAdminClient();
  const { data: existente, error: lerErr } = await admin
    .from("underchat_webhook_endpoints")
    .select("id, path_token, is_active, last_received_at, secret_encrypted, created_at")
    .eq("organization_id", authz.org.orgId)
    .maybeSingle();
  if (lerErr) return fail("internal_error", lerErr.message, 500, { requestId });
  if (existente) return ok(visivel(existente), { requestId });

  const pathToken = randomBytes(24).toString("base64url");
  const { data: criado, error: insErr } = await admin
    .from("underchat_webhook_endpoints")
    .insert({
      organization_id: authz.org.orgId,
      path_token: pathToken,
    })
    .select("id, path_token, is_active, last_received_at, secret_encrypted, created_at")
    .maybeSingle();
  if (insErr) {
    if (insErr.code === "23505") {
      const { data: vencedor } = await admin
        .from("underchat_webhook_endpoints")
        .select("id, path_token, is_active, last_received_at, secret_encrypted, created_at")
        .eq("organization_id", authz.org.orgId)
        .maybeSingle();
      if (vencedor) return ok(visivel(vencedor), { requestId });
    }
    return fail("internal_error", insErr.message, 500, { requestId });
  }
  if (!criado) return fail("internal_error", "insert failed", 500, { requestId });

  void audit({
    action: "underchat.endpoint_created",
    actorUserId: authz.user.id,
    organizationId: authz.org.orgId,
    resourceType: "underchat_webhook_endpoint",
    resourceId: criado.id,
    requestId,
    bypassedRls: true,
  });

  return ok(visivel(criado), { requestId, status: 201 });
}

export async function PATCH(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "underchat_webhook_endpoints" });
  if (!authz.ok) return authz.response;
  const t = (texto: string) => traduzir(texto, authz.user.idioma);

  let raw: unknown = {};
  try {
    raw = await req.json();
  } catch {
    raw = {};
  }
  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return fail("invalid_request", t("Dados inválidos."), 400, {
      requestId,
      details: parsed.error.flatten(),
    });
  }

  const admin = createAdminClient();
  const { data: atual, error: lerErr } = await admin
    .from("underchat_webhook_endpoints")
    .select("id")
    .eq("organization_id", authz.org.orgId)
    .maybeSingle();
  if (lerErr) return fail("internal_error", lerErr.message, 500, { requestId });
  if (!atual) return fail("not_found", t("Crie o endereço antes de configurar o segredo."), 404, { requestId });

  const patch: { secret_encrypted?: string; is_active?: boolean; updated_at: string } = {
    updated_at: new Date().toISOString(),
  };

  if (parsed.data.secret !== undefined) {
    const cifrado = await encryptWebhookSecret(admin, parsed.data.secret);
    if (cifrado === null) {
      return fail(
        "encryption_unavailable",
        t("Não foi possível guardar o segredo com segurança: a chave de cifra desta instalação não está ativa. Quem administra o servidor resolve rodando o update.sh, que gera e ativa a chave."),
        422,
        { requestId },
      );
    }
    patch.secret_encrypted = cifrado;
  }
  if (parsed.data.is_active !== undefined) patch.is_active = parsed.data.is_active;

  const { data: atualizado, error: upErr } = await admin
    .from("underchat_webhook_endpoints")
    .update(patch)
    .eq("id", atual.id)
    .eq("organization_id", authz.org.orgId)
    .select("id, path_token, is_active, last_received_at, secret_encrypted, created_at")
    .maybeSingle();
  if (upErr) return fail("internal_error", upErr.message, 500, { requestId });
  if (!atualizado) return fail("internal_error", "update failed", 500, { requestId });

  void audit({
    action: parsed.data.secret !== undefined ? "underchat.secret_saved" : "underchat.endpoint_updated",
    actorUserId: authz.user.id,
    organizationId: authz.org.orgId,
    resourceType: "underchat_webhook_endpoint",
    resourceId: atualizado.id,
    requestId,
    bypassedRls: true,
    metadata: { is_active: atualizado.is_active, has_secret: Boolean(atualizado.secret_encrypted) },
  });

  return ok(visivel(atualizado), { requestId });
}
