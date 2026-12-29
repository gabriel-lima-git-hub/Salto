import { beforeEach, describe, expect, it, vi } from "vitest";

import { garantirContatoDoEventoUnderchat } from "./garantir-contato";

const encontrar = vi.fn();

vi.mock("@/lib/channels/contato-por-telefone", () => ({
  encontrarContatoPorTelefoneComNome: (...args: unknown[]) => encontrar(...args),
}));

const envelope = {
  id: "evt-chat-1",
  type: "chat.created",
  payload: {
    id: "evt-chat-1",
    type: "chat.created",
    data: {
      chat: {
        chat_id: "chat-1",
        contact: { id: "ct-1", name: "Maria Silva", phone: "11999998888", phone_ddi: "55" },
      },
    },
  },
};

describe("garantirContatoDoEventoUnderchat", () => {
  beforeEach(() => {
    encontrar.mockReset();
  });

  it("cria contato novo com telefone canônico e source underchat", async () => {
    encontrar.mockResolvedValue(null);
    const insert = vi.fn(() => ({
      select: () => ({
        maybeSingle: async () => ({ data: { id: "contato-novo" }, error: null }),
      }),
    }));
    const admin = {
      from: (tabela: string) => {
        expect(tabela).toBe("contacts");
        return { insert };
      },
    };

    const out = await garantirContatoDoEventoUnderchat(admin as never, "org-1", envelope);
    expect(out).toEqual({
      ok: true,
      skipped: false,
      contactId: "contato-novo",
      created: true,
    });
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        organization_id: "org-1",
        name: "Maria Silva",
        phone_number: "+5511999998888",
        source: "underchat",
      }),
    );
  });

  it("reencontra o contato do mesmo telefone e não cria outro", async () => {
    encontrar.mockResolvedValue({
      id: "contato-existente",
      phone_number: "+5511999998888",
      name: "Maria",
      email: null,
    });
    const update = vi.fn(() => ({
      eq: () => ({
        eq: async () => ({ error: null }),
      }),
    }));
    const admin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "contato-existente",
                  name: "Maria",
                  source_metadata: {},
                  is_anonymized: false,
                },
                error: null,
              }),
            }),
          }),
        }),
        update,
      }),
    };

    const out = await garantirContatoDoEventoUnderchat(admin as never, "org-1", envelope);
    expect(out).toEqual({
      ok: true,
      skipped: false,
      contactId: "contato-existente",
      created: false,
    });
    expect(update).toHaveBeenCalled();
  });

  it("não cria contato no teste assinado", async () => {
    const admin = { from: vi.fn() };
    const out = await garantirContatoDoEventoUnderchat(admin as never, "org-1", {
      id: "evt-test",
      type: "webhook.test",
      payload: { id: "evt-test", type: "webhook.test", data: { verification: {} } },
    });
    expect(out).toEqual({ ok: true, skipped: true, contactId: null, created: false });
    expect(admin.from).not.toHaveBeenCalled();
    expect(encontrar).not.toHaveBeenCalled();
  });
});
