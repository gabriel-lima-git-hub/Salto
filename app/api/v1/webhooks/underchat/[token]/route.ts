/**
 * POST /api/v1/webhooks/underchat/[token]
 *
 * A organização vem do path_token, nunca do corpo. HMAC fail-closed.
 * Persiste o evento, cria ou reencontra o contato pelo telefone e responde 2xx.
 * Não abre conversa nem lead.
 */
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { checkRateLimit } from "@/lib/ai/dispatcher/rate-limit";
import { logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import { conferirAssinaturaUnderchat } from "@/lib/underchat/assinatura";
import { headersBatemComEnvelope, lerEnvelopeUnderchat } from "@/lib/underchat/envelope";
import { garantirContatoDoEventoUnderchat } from "@/lib/underchat/garantir-contato";
import { decryptWebhookSecret } from "@/lib/webhooks/secrets";
import type { Json } from "@/lib/database.types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface RouteCtx {
  params: Promise<{ token: string }>;
}

const RATE_LIMIT_PER_MIN = 120;
const MAX_BODY_BYTES = 1_048_576;

export async function POST(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const requestId = randomUUID();
  const { token } = await ctx.params;
  if (!token || token.length < 8) {
    return fail("not_found", "unknown webhook token", 404, { requestId });
  }

  const rl = await checkRateLimit(`webhook_underchat:${token}`, RATE_LIMIT_PER_MIN, 60);
  if (!rl.allowed) {
    return fail("rate_limited", "Too many requests.", 429, {
      requestId,
      headers: { "Retry-After": "60" },
    });
  }

  const admin = createAdminClient();
  const { data: endpoint, error: epErr } = await admin
    .from("underchat_webhook_endpoints")
    .select("id, organization_id, secret_encrypted, is_active, path_token")
    .eq("path_token", token)
    .maybeSingle();
  if (epErr) return fail("internal_error", epErr.message, 500, { requestId });
  if (!endpoint || !endpoint.is_active) {
    return fail("not_found", "unknown webhook token", 404, { requestId });
  }

  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return fail("invalid_request", "payload too large", 413, { requestId });
  }

  const timestampHeader = req.headers.get("x-underchat-timestamp");
  const signatureHeader = req.headers.get("x-underchat-signature");
  const eventIdHeader = req.headers.get("x-underchat-event-id");
  const eventHeader = req.headers.get("x-underchat-event");
  const deliveryId = req.headers.get("x-underchat-delivery-id");
  const attemptHeader = req.headers.get("x-underchat-attempt");

  const secretPlain = endpoint.secret_encrypted
    ? await decryptWebhookSecret(admin, endpoint.secret_encrypted)
    : null;

  const assinatura = secretPlain
    ? conferirAssinaturaUnderchat({
        rawBody,
        timestampHeader,
        signatureHeader,
        secret: secretPlain,
      })
    : { ok: false as const, motivo: "header_ausente" as const };

  const logBase = {
    organization_id: endpoint.organization_id,
    provider: "underchat",
    webhook_path_token: endpoint.path_token,
    http_method: "POST",
    headers: {
      "x-underchat-event": eventHeader,
      "x-underchat-event-id": eventIdHeader,
      "x-underchat-delivery-id": deliveryId,
      "x-underchat-attempt": attemptHeader,
      "x-underchat-timestamp": timestampHeader,
    } as Json,
    raw_body: rawBody,
    signature_header: signatureHeader,
    valid_signature: assinatura.ok,
    event_type: eventHeader,
    external_id: eventIdHeader,
  };

  if (!assinatura.ok) {
    await admin.from("webhook_events_log").insert({
      ...logBase,
      status: "error",
      error_message: secretPlain ? assinatura.motivo : "secret_ausente",
      payload_parsed: null,
    });
    void audit({
      action: "webhook.hmac_invalid",
      organizationId: endpoint.organization_id,
      resourceType: "underchat_webhook_endpoint",
      resourceId: endpoint.id,
      requestId,
      bypassedRls: true,
      metadata: { motivo: secretPlain ? assinatura.motivo : "secret_ausente" },
    });
    return fail("unauthorized", "invalid signature", 401, { requestId });
  }

  const envelope = lerEnvelopeUnderchat(rawBody);
  if (!envelope || !headersBatemComEnvelope(envelope, eventIdHeader, eventHeader)) {
    await admin.from("webhook_events_log").insert({
      ...logBase,
      status: "error",
      error_message: "envelope_invalido",
      payload_parsed: envelope?.payload as Json | undefined,
    });
    return fail("invalid_request", "invalid envelope", 400, { requestId });
  }

  const attempt = attemptHeader && /^\d+$/.test(attemptHeader) ? Number(attemptHeader) : null;
  let occurredAt: string | null = null;
  if (envelope.occurred_at) {
    const d = new Date(envelope.occurred_at);
    if (!Number.isNaN(d.getTime())) occurredAt = d.toISOString();
  }

  const { error: insErr } = await admin.from("underchat_webhook_events").insert({
    organization_id: endpoint.organization_id,
    endpoint_id: endpoint.id,
    event_id: envelope.id,
    event_type: envelope.type,
    delivery_id: deliveryId,
    attempt,
    occurred_at: occurredAt,
    payload: envelope.payload as Json,
  });

  if (insErr && insErr.code !== "23505") {
    logger.error("[underchat.webhook] falha ao gravar evento", {
      requestId,
      organization_id: endpoint.organization_id,
      error: insErr.message,
    });
    await admin.from("webhook_events_log").insert({
      ...logBase,
      status: "error",
      error_message: insErr.message,
      payload_parsed: envelope.payload as Json,
    });
    return fail("internal_error", "persist failed", 500, { requestId });
  }

  const duplicado = insErr?.code === "23505";

  const contato = await garantirContatoDoEventoUnderchat(admin, endpoint.organization_id, {
    id: envelope.id,
    type: envelope.type,
    payload: envelope.payload,
  });
  if (!contato.ok) {
    logger.error("[underchat.webhook] falha ao gravar contato", {
      requestId,
      organization_id: endpoint.organization_id,
      error: contato.error,
    });
    await admin.from("webhook_events_log").insert({
      ...logBase,
      status: "error",
      error_message: contato.error,
      payload_parsed: envelope.payload as Json,
    });
    return fail("internal_error", "contact persist failed", 500, { requestId });
  }

  const { error: logErr } = await admin.from("webhook_events_log").insert({
    ...logBase,
    status: "processed",
    payload_parsed: envelope.payload as Json,
    processed_at: new Date().toISOString(),
  });
  if (logErr) {
    logger.warn("[underchat.webhook] arquivo do webhook não gravou; o registro do evento já existe", {
      requestId,
      organization_id: endpoint.organization_id,
      error: logErr.message,
    });
  }

  await admin
    .from("underchat_webhook_endpoints")
    .update({ last_received_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", endpoint.id)
    .eq("organization_id", endpoint.organization_id);

  if (!duplicado) {
    void audit({
      action: "underchat.event_received",
      organizationId: endpoint.organization_id,
      resourceType: "underchat_webhook_event",
      resourceId: envelope.id,
      requestId,
      bypassedRls: true,
      metadata: { event_type: envelope.type, delivery_id: deliveryId },
    });
  }

  if (contato.created) {
    void audit({
      action: "contact.created",
      organizationId: endpoint.organization_id,
      resourceType: "contact",
      resourceId: contato.contactId,
      requestId,
      bypassedRls: true,
      metadata: { source: "underchat", event_id: envelope.id, event_type: envelope.type },
    });
  }

  return ok(
    {
      received: true,
      duplicate: duplicado,
      contact_id: contato.contactId,
      contact_created: contato.created,
    },
    { requestId },
  );
}
