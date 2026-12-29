// @vitest-environment node
//
// O receptor da Underchat cria o contato DEPOIS de gravar o evento.
// Sem esta chamada a lista de Webhooks continua enchendo e Contatos fica vazio.
// Sabotagem: tirar `garantirContatoDoEventoUnderchat` da rota deixa o caso vermelho.

import { createHmac } from "node:crypto";

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TOKEN = "token-underchat-teste";
const SECRET = "uc_whsec_teste";
const EVENT_ID = "evt-chat-1";

const garantir = vi.fn();
const inserts: { tabela: string; linha: Record<string, unknown> }[] = [];

vi.mock("@/lib/ai/dispatcher/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true }),
}));

vi.mock("@/lib/webhooks/secrets", () => ({
  decryptWebhookSecret: async () => SECRET,
}));

vi.mock("@/lib/audit", () => ({
  audit: async () => undefined,
}));

vi.mock("@/lib/underchat/garantir-contato", () => ({
  garantirContatoDoEventoUnderchat: (...args: unknown[]) => garantir(...args),
}));

function cadeia(tabela: string) {
  const resultado =
    tabela === "underchat_webhook_endpoints"
      ? {
          data: {
            id: "endp-1",
            organization_id: ORG,
            secret_encrypted: "cifrado",
            is_active: true,
            path_token: TOKEN,
          },
          error: null,
        }
      : { data: null, error: null };

  const proxy: Record<string, unknown> = {};
  const mesmo = () => proxy;
  proxy.select = mesmo;
  proxy.eq = mesmo;
  proxy.update = mesmo;
  proxy.insert = (linha: Record<string, unknown>) => {
    inserts.push({ tabela, linha });
    return proxy;
  };
  proxy.maybeSingle = async () => resultado;
  proxy.then = (ok: (v: unknown) => unknown) => ok({ data: null, error: null });
  return proxy;
}

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (tabela: string) => cadeia(tabela),
  }),
}));

import { POST } from "@/app/api/v1/webhooks/underchat/[token]/route";

const envelope = {
  id: EVENT_ID,
  type: "chat.created",
  data: {
    chat: {
      chat_id: "chat-1",
      contact: { id: "ct-1", name: "Maria Silva", phone: "11999998888", phone_ddi: "55" },
    },
  },
};

function pedido(corpo: unknown): NextRequest {
  const raw = JSON.stringify(corpo);
  const ts = String(Math.floor(Date.now() / 1000));
  const hex = createHmac("sha256", SECRET).update(`${ts}.${raw}`).digest("hex");
  return new NextRequest(`http://localhost/api/v1/webhooks/underchat/${TOKEN}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-underchat-timestamp": ts,
      "x-underchat-signature": `v1=${hex}`,
      "x-underchat-event-id": EVENT_ID,
      "x-underchat-event": "chat.created",
    },
    body: raw,
  });
}

describe("POST /api/v1/webhooks/underchat/[token] cria contato", () => {
  beforeEach(() => {
    garantir.mockReset();
    inserts.length = 0;
    garantir.mockResolvedValue({
      ok: true,
      skipped: false,
      contactId: "contato-1",
      created: true,
    });
  });

  it("grava o evento, pede o contato da organização do token e devolve o id", async () => {
    const res = await POST(pedido(envelope), { params: Promise.resolve({ token: TOKEN }) });
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      data: { received: boolean; contact_id: string; contact_created: boolean };
    };
    expect(json.data).toMatchObject({
      received: true,
      contact_id: "contato-1",
      contact_created: true,
    });
    expect(inserts.some((i) => i.tabela === "underchat_webhook_events")).toBe(true);
    expect(garantir).toHaveBeenCalledWith(
      expect.anything(),
      ORG,
      expect.objectContaining({ id: EVENT_ID, type: "chat.created" }),
    );
  });

  it("responde 500 quando o contato não grava, para a Underchat reenviar", async () => {
    garantir.mockResolvedValue({ ok: false, error: "insert failed" });
    const res = await POST(pedido(envelope), { params: Promise.resolve({ token: TOKEN }) });
    expect(res.status).toBe(500);
  });
});
