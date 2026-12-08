import type { SupabaseClient } from "@supabase/supabase-js";

import { moduloAvaliacaoNaoInstalado } from "@/lib/avaliacao/modulo";
import {
  SELECT_VEICULO_AGENDAMENTO,
  veiculoFichaDoAgendamento,
} from "@/lib/avaliacao/veiculo-do-agendamento";

export type ResultadoCriarDaAgenda =
  | { ok: true; avaliacao_id: string; criada: boolean }
  | { ok: false; code: "not_found" | "module_not_installed" | "conflict" | "internal_error"; message: string };

function embedUm<T>(v: T | T[] | null | undefined): T | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

/**
 * Garante uma linha em `avaliacao_avaliacoes` ligada ao agendamento e grava
 * `evaluation_record_id`. Idempotente: se o ponteiro já existe, devolve-o.
 */
export async function garantirAvaliacaoDoAgendamento(
  db: SupabaseClient,
  params: {
    organizationId: string;
    agendamentoId: string;
    actorUserId: string;
  },
): Promise<ResultadoCriarDaAgenda> {
  const { data: ag, error: agErr } = await db
    .from("avaliacao_agendamentos")
    .select(
      `id, organization_id, contact_id, unit_id, consultant_user_id, attendant_user_id, client_email, ${SELECT_VEICULO_AGENDAMENTO}, evaluation_record_id, status, contacts(name, phone_number)`,
    )
    .eq("id", params.agendamentoId)
    .eq("organization_id", params.organizationId)
    .maybeSingle();

  if (agErr) {
    if (moduloAvaliacaoNaoInstalado(agErr)) {
      return { ok: false, code: "module_not_installed", message: agErr.message };
    }
    return { ok: false, code: "internal_error", message: agErr.message };
  }
  if (!ag) return { ok: false, code: "not_found", message: "Agendamento não encontrado." };

  if (ag.evaluation_record_id) {
    return { ok: true, avaliacao_id: ag.evaluation_record_id as string, criada: false };
  }

  const { data: existente } = await db
    .from("avaliacao_avaliacoes")
    .select("id")
    .eq("organization_id", params.organizationId)
    .eq("agendamento_id", params.agendamentoId)
    .maybeSingle();

  if (existente?.id) {
    await db
      .from("avaliacao_agendamentos")
      .update({ evaluation_record_id: existente.id, updated_at: new Date().toISOString() })
      .eq("id", params.agendamentoId)
      .eq("organization_id", params.organizationId);
    return { ok: true, avaliacao_id: existente.id as string, criada: false };
  }

  const contato = embedUm(
    ag.contacts as
      | { name?: string | null; phone_number?: string | null }
      | { name?: string | null; phone_number?: string | null }[]
      | null
      | undefined,
  );
  const nome = contato?.name?.trim() || undefined;
  const whatsapp = contato?.phone_number?.trim() || undefined;

  const { data: criada, error: insErr } = await db
    .from("avaliacao_avaliacoes")
    .insert({
      organization_id: params.organizationId,
      contact_id: ag.contact_id,
      unit_id: ag.unit_id,
      consultant_user_id: ag.consultant_user_id,
      attendant_user_id: ag.attendant_user_id ?? params.actorUserId,
      agendamento_id: params.agendamentoId,
      tipo: "propria",
      status_laudo: "incompleta",
      cliente_responsaveis: {
        ...(nome ? { nome } : {}),
        ...(whatsapp ? { whatsapp } : {}),
        ...(ag.client_email ? { email: ag.client_email } : {}),
      },
      veiculo: veiculoFichaDoAgendamento(ag),
    })
    .select("id")
    .single();

  if (insErr || !criada) {
    if (moduloAvaliacaoNaoInstalado(insErr)) {
      return { ok: false, code: "module_not_installed", message: insErr?.message ?? "módulo" };
    }
    return { ok: false, code: "internal_error", message: insErr?.message ?? "falha ao criar avaliação" };
  }

  const { error: linkErr } = await db
    .from("avaliacao_agendamentos")
    .update({ evaluation_record_id: criada.id, updated_at: new Date().toISOString() })
    .eq("id", params.agendamentoId)
    .eq("organization_id", params.organizationId);

  if (linkErr) {
    return { ok: false, code: "internal_error", message: linkErr.message };
  }

  return { ok: true, avaliacao_id: criada.id as string, criada: true };
}
