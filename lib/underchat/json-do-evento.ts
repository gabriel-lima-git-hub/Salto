/**
 * O corpo gravado do evento da Underchat, em JSON indentado para a tela.
 * `JSON.stringify` devolve `undefined` quando o valor é `undefined`; a tela
 * precisa de texto mesmo nesse caso.
 */
export function jsonDoEvento(payload: unknown): string {
  try {
    return JSON.stringify(payload, null, 2) ?? "null";
  } catch {
    return String(payload);
  }
}
