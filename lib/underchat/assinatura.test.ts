import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { conferirAssinaturaUnderchat } from "./assinatura";

const SECRET = "uc_whsec_teste";
const BODY = '{"id":"evt_1","type":"webhook.test"}';
const TS = "1700000000";

function assinar(secret: string, timestamp: string, body: string): string {
  const hex = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return `v1=${hex}`;
}

describe("conferirAssinaturaUnderchat", () => {
  it("aceita HMAC válido dentro da janela", () => {
    const r = conferirAssinaturaUnderchat({
      rawBody: BODY,
      timestampHeader: TS,
      signatureHeader: assinar(SECRET, TS, BODY),
      secret: SECRET,
      agoraSegundos: 1700000010,
    });
    expect(r).toEqual({ ok: true });
  });

  it("recusa segredo diferente", () => {
    const r = conferirAssinaturaUnderchat({
      rawBody: BODY,
      timestampHeader: TS,
      signatureHeader: assinar("outro", TS, BODY),
      secret: SECRET,
      agoraSegundos: 1700000010,
    });
    expect(r).toEqual({ ok: false, motivo: "assinatura_invalida" });
  });

  it("recusa timestamp fora da janela de 300s", () => {
    const r = conferirAssinaturaUnderchat({
      rawBody: BODY,
      timestampHeader: TS,
      signatureHeader: assinar(SECRET, TS, BODY),
      secret: SECRET,
      agoraSegundos: 1700000000 + 301,
    });
    expect(r).toEqual({ ok: false, motivo: "timestamp_fora_da_janela" });
  });

  it("recusa header sem prefixo v1=", () => {
    const hex = createHmac("sha256", SECRET).update(`${TS}.${BODY}`).digest("hex");
    const r = conferirAssinaturaUnderchat({
      rawBody: BODY,
      timestampHeader: TS,
      signatureHeader: hex,
      secret: SECRET,
      agoraSegundos: 1700000010,
    });
    expect(r).toEqual({ ok: false, motivo: "assinatura_invalida" });
  });

  it("recusa corpo alterado depois da assinatura", () => {
    const r = conferirAssinaturaUnderchat({
      rawBody: BODY.replace("webhook.test", "message.received"),
      timestampHeader: TS,
      signatureHeader: assinar(SECRET, TS, BODY),
      secret: SECRET,
      agoraSegundos: 1700000010,
    });
    expect(r).toEqual({ ok: false, motivo: "assinatura_invalida" });
  });
});
