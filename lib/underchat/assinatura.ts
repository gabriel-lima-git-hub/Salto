/**
 * Conferência HMAC do webhook de saída da Underchat.
 *
 * A assinatura cobre `<timestamp>.<corpo bruto>`. Fail-closed: header ausente,
 * formato errado, timestamp fora da janela ou HMAC divergente recusam.
 * Comparação com timingSafeEqual — nunca === no hex.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const JANELA_TIMESTAMP_UNDERCHAT_S = 300;

export type ResultadoAssinaturaUnderchat =
  | { ok: true }
  | { ok: false; motivo: "header_ausente" | "timestamp_invalido" | "timestamp_fora_da_janela" | "assinatura_invalida" };

function hexParaBuffer(hex: string): Buffer | null {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  return Buffer.from(hex, "hex");
}

export function conferirAssinaturaUnderchat(entrada: {
  rawBody: string;
  timestampHeader: string | null;
  signatureHeader: string | null;
  secret: string;
  agoraSegundos?: number;
}): ResultadoAssinaturaUnderchat {
  const { rawBody, timestampHeader, signatureHeader, secret } = entrada;
  if (!timestampHeader || !signatureHeader) {
    return { ok: false, motivo: "header_ausente" };
  }
  if (!/^\d+$/.test(timestampHeader)) {
    return { ok: false, motivo: "timestamp_invalido" };
  }
  const timestamp = Number(timestampHeader);
  const agora = entrada.agoraSegundos ?? Math.floor(Date.now() / 1000);
  if (Math.abs(agora - timestamp) > JANELA_TIMESTAMP_UNDERCHAT_S) {
    return { ok: false, motivo: "timestamp_fora_da_janela" };
  }
  if (!signatureHeader.startsWith("v1=")) {
    return { ok: false, motivo: "assinatura_invalida" };
  }
  const recebido = hexParaBuffer(signatureHeader.slice(3));
  if (!recebido) return { ok: false, motivo: "assinatura_invalida" };

  const esperado = createHmac("sha256", secret)
    .update(`${timestampHeader}.${rawBody}`)
    .digest();
  if (recebido.length !== esperado.length) {
    return { ok: false, motivo: "assinatura_invalida" };
  }
  if (!timingSafeEqual(recebido, esperado)) {
    return { ok: false, motivo: "assinatura_invalida" };
  }
  return { ok: true };
}
