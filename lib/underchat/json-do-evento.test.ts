import { describe, expect, it } from "vitest";

import { jsonDoEvento } from "./json-do-evento";

describe("jsonDoEvento", () => {
  it("indenta o envelope gravado", () => {
    const texto = jsonDoEvento({
      id: "evt_1",
      type: "message.received",
      data: { message: { content: { type: "text", message: "oi" } } },
    });
    expect(texto).toContain('\n  "id": "evt_1"');
    expect(texto).toContain('"type": "message.received"');
    expect(texto).toContain('"message": "oi"');
  });

  it("undefined vira o texto null, para a tela ter o que mostrar", () => {
    expect(jsonDoEvento(undefined)).toBe("null");
  });
});
