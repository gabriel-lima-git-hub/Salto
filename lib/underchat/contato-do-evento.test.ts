import { describe, expect, it } from "vitest";

import { contatoDoEnvelopeUnderchat } from "./contato-do-evento";

const chatCreated = {
  id: "evt-chat-1",
  type: "chat.created",
  data: {
    chat: {
      chat_id: "chat-1",
      name: "Maria Silva",
      phone: "11999998888",
      contact: {
        id: "ct-1",
        name: "Maria Silva",
        phone: "11999998888",
        phone_ddi: "55",
      },
    },
  },
};

describe("contatoDoEnvelopeUnderchat", () => {
  it("lê nome e telefone de data.chat.contact em chat.created", () => {
    expect(contatoDoEnvelopeUnderchat(chatCreated)).toEqual({
      phone: "+5511999998888",
      name: "Maria Silva",
      underchat_contact_id: "ct-1",
      underchat_chat_id: "chat-1",
    });
  });

  it("lê o telefone do exemplo oficial de message.received", () => {
    expect(
      contatoDoEnvelopeUnderchat({
        id: "0197e2c9-29d4-7ec3-b68e-f2d613ff4b36",
        type: "message.received",
        data: {
          message: {
            message_id: "0197e2c8-1680-7a9e-94af-dbb92d9fc315",
            chat_id: "0197dfde-ca22-74df-b245-e29d4458bdaa",
            phone: "5511999999999",
            phone_ddi: "55",
          },
        },
      }),
    ).toEqual({
      phone: "+5511999999999",
      name: null,
      underchat_contact_id: null,
      underchat_chat_id: "0197dfde-ca22-74df-b245-e29d4458bdaa",
    });
  });

  it("lê o telefone da mensagem quando o chat não veio no envelope", () => {
    expect(
      contatoDoEnvelopeUnderchat({
        id: "evt-msg-1",
        type: "message.received",
        data: {
          message: {
            chat_id: "chat-1",
            phone: "5511999998888",
            phone_ddi: "55",
          },
        },
      }),
    ).toEqual({
      phone: "+5511999998888",
      name: null,
      underchat_contact_id: null,
      underchat_chat_id: "chat-1",
    });
  });

  it("ignora webhook.test, payload omitido e telefone mascarado", () => {
    expect(
      contatoDoEnvelopeUnderchat({
        id: "evt-test",
        type: "webhook.test",
        data: { verification: { webhook_id: "wh-1" } },
      }),
    ).toBeNull();
    expect(
      contatoDoEnvelopeUnderchat({
        id: "evt-omit",
        type: "chat.created",
        data: { payload_omitted: true, omission_reason: "payload_too_large" },
      }),
    ).toBeNull();
    expect(
      contatoDoEnvelopeUnderchat({
        id: "evt-mask",
        type: "contact.created",
        data: { contact: { id: "ct-1", name: "Maria", phone: "55****8888" } },
      }),
    ).toBeNull();
  });
});
