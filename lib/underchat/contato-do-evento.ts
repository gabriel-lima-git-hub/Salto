/**
 * Lê o contato público do envelope da Underchat.
 *
 * Telefone mascarado (`contact.*`, ligação) não serve: o CRM casa cadastro
 * pelo número. `webhook.test` e payload omitido também não geram contato.
 */
import { normalizePhoneBR } from "@/lib/channels/phone-variants";

export type ContatoDoEventoUnderchat = {
  phone: string;
  name: string | null;
  underchat_contact_id: string | null;
  underchat_chat_id: string | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function telefoneUtilizavel(phone: unknown, ddi: unknown): string | null {
  const rawPhone = asString(phone);
  if (!rawPhone || /[*xX]/.test(rawPhone)) return null;
  const digitsPhone = rawPhone.replace(/\D/g, "");
  if (digitsPhone.length < 8) return null;
  const digitsDdi = asString(ddi)?.replace(/\D/g, "") ?? "";
  const junto =
    digitsDdi && !digitsPhone.startsWith(digitsDdi) ? `${digitsDdi}${digitsPhone}` : digitsPhone;
  return normalizePhoneBR(junto) ?? normalizePhoneBR(`+${junto}`);
}

function nomeDe(...candidatos: unknown[]): string | null {
  for (const candidato of candidatos) {
    const nome = asString(candidato);
    if (nome) return nome;
  }
  return null;
}

export function contatoDoEnvelopeUnderchat(
  payload: Record<string, unknown>,
): ContatoDoEventoUnderchat | null {
  const type = asString(payload.type);
  if (!type || type === "webhook.test") return null;

  const data = asRecord(payload.data);
  if (!data || data.payload_omitted === true) return null;

  const chat = asRecord(data.chat);
  const contact = (chat ? asRecord(chat.contact) : null) ?? asRecord(data.contact);
  const message = asRecord(data.message);

  const phone =
    telefoneUtilizavel(contact?.phone, contact?.phone_ddi) ??
    telefoneUtilizavel(chat?.phone, chat?.phone_ddi) ??
    telefoneUtilizavel(message?.phone, message?.phone_ddi);
  if (!phone) return null;

  return {
    phone,
    name: nomeDe(contact?.name, chat?.name, message?.name),
    underchat_contact_id: asString(contact?.id) ?? asString(contact?.contact_id),
    underchat_chat_id: asString(chat?.chat_id) ?? asString(message?.chat_id),
  };
}
