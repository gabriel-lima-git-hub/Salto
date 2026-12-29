/**
 * Cria ou reencontra o contato do CRM a partir do evento já aceito da Underchat.
 *
 * A organização vem do endpoint (path token), nunca do corpo. Telefone é a
 * chave: o mesmo número não vira segundo cadastro. Nome existente não é
 * sobrescrito. Esta etapa não abre conversa nem lead.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { encontrarContatoPorTelefoneComNome } from "@/lib/channels/contato-por-telefone";
import { contatoDoEnvelopeUnderchat } from "@/lib/underchat/contato-do-evento";

export type ResultadoContatoUnderchat =
  | { ok: true; skipped: true; contactId: null; created: false }
  | { ok: true; skipped: false; contactId: string; created: boolean }
  | { ok: false; error: string };

function metadataMesclada(
  atual: unknown,
  entrada: {
    eventId: string;
    eventType: string;
    underchat_contact_id: string | null;
    underchat_chat_id: string | null;
  },
): Record<string, unknown> {
  const base =
    atual && typeof atual === "object" && !Array.isArray(atual)
      ? { ...(atual as Record<string, unknown>) }
      : {};
  return {
    ...base,
    underchat_event_id: entrada.eventId,
    underchat_event_type: entrada.eventType,
    ...(entrada.underchat_contact_id
      ? { underchat_contact_id: entrada.underchat_contact_id }
      : {}),
    ...(entrada.underchat_chat_id ? { underchat_chat_id: entrada.underchat_chat_id } : {}),
  };
}

export async function garantirContatoDoEventoUnderchat(
  admin: SupabaseClient,
  organizationId: string,
  envelope: { id: string; type: string; payload: Record<string, unknown> },
): Promise<ResultadoContatoUnderchat> {
  const extraido = contatoDoEnvelopeUnderchat(envelope.payload);
  if (!extraido) return { ok: true, skipped: true, contactId: null, created: false };

  const existente = await encontrarContatoPorTelefoneComNome(admin, organizationId, extraido.phone);
  if (existente) {
    const { data: atual } = await admin
      .from("contacts")
      .select("id, name, source_metadata, is_anonymized")
      .eq("id", existente.id)
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (!atual || atual.is_anonymized) {
      return { ok: true, skipped: true, contactId: null, created: false };
    }

    const patch: { name?: string; source_metadata: Record<string, unknown>; updated_at: string } = {
      source_metadata: metadataMesclada(atual.source_metadata, {
        eventId: envelope.id,
        eventType: envelope.type,
        underchat_contact_id: extraido.underchat_contact_id,
        underchat_chat_id: extraido.underchat_chat_id,
      }),
      updated_at: new Date().toISOString(),
    };
    if ((!atual.name || atual.name.trim() === "") && extraido.name) {
      patch.name = extraido.name;
    }

    const { error } = await admin
      .from("contacts")
      .update(patch)
      .eq("id", existente.id)
      .eq("organization_id", organizationId);
    if (error) return { ok: false, error: error.message };
    return { ok: true, skipped: false, contactId: existente.id, created: false };
  }

  const { data: criado, error: insertErr } = await admin
    .from("contacts")
    .insert({
      organization_id: organizationId,
      name: extraido.name ?? extraido.phone,
      phone_number: extraido.phone,
      source: "underchat",
      source_metadata: metadataMesclada(
        {},
        {
          eventId: envelope.id,
          eventType: envelope.type,
          underchat_contact_id: extraido.underchat_contact_id,
          underchat_chat_id: extraido.underchat_chat_id,
        },
      ),
    })
    .select("id")
    .maybeSingle();

  if (insertErr?.code === "23505") {
    const vencedor = await encontrarContatoPorTelefoneComNome(admin, organizationId, extraido.phone);
    if (vencedor) {
      return { ok: true, skipped: false, contactId: vencedor.id, created: false };
    }
  }
  if (insertErr) return { ok: false, error: insertErr.message };
  if (!criado?.id) return { ok: false, error: "contact insert failed" };
  return { ok: true, skipped: false, contactId: criado.id, created: true };
}
