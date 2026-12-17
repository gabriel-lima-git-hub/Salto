/**
 * Envelope do webhook da Underchat. Os headers Event-Id e Event repetem
 * `id` e `type` do corpo assinado: divergência recusa, porque o header sozinho
 * não é prova.
 */

export type EnvelopeUnderchat = {
  id: string;
  type: string;
  occurred_at: string | null;
  payload: Record<string, unknown>;
};

export function lerEnvelopeUnderchat(rawBody: string): EnvelopeUnderchat | null {
  let parsed: unknown;
  try {
    parsed = rawBody ? JSON.parse(rawBody) : null;
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.id !== "string" || obj.id.trim() === "") return null;
  if (typeof obj.type !== "string" || obj.type.trim() === "") return null;
  const occurred =
    typeof obj.occurred_at === "string" && obj.occurred_at.trim() !== ""
      ? obj.occurred_at
      : null;
  return { id: obj.id, type: obj.type, occurred_at: occurred, payload: obj };
}

export function headersBatemComEnvelope(
  envelope: EnvelopeUnderchat,
  eventIdHeader: string | null,
  eventHeader: string | null,
): boolean {
  if (!eventIdHeader || !eventHeader) return false;
  return eventIdHeader === envelope.id && eventHeader === envelope.type;
}
