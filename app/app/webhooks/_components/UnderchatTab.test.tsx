/**
 * A lista de eventos da Underchat abre o JSON gravado.
 * Sem o painel, o gestor vê só tipo e id e não consegue decidir o que o CRM
 * deve criar a partir do corpo.
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { IdiomaProvider } from "@/lib/i18n/IdiomaProvider";
import type { UnderchatEndpointRow, UnderchatEventRow } from "@/hooks/underchat/useUnderchatWebhook";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const estado = vi.hoisted(() => ({
  endpoint: {
    id: "ep-1",
    path_token: "tok-underchat",
    is_active: true,
    last_received_at: "2026-12-26T18:00:00.000Z",
    has_secret: true,
    created_at: "2026-12-26T17:00:00.000Z",
  } satisfies UnderchatEndpointRow,
  eventos: [
    {
      id: "row-1",
      event_id: "evt-mensagem-1",
      event_type: "message.received",
      delivery_id: "del-1",
      attempt: 1,
      occurred_at: "2026-12-26T18:00:00.000Z",
      received_at: "2026-12-26T18:00:01.000Z",
      payload: {
        id: "evt-mensagem-1",
        type: "message.received",
        data: { message: { content: { type: "text", message: "quero orçamento" } } },
      },
    },
  ] satisfies UnderchatEventRow[],
}));

vi.mock("@/hooks/underchat/useUnderchatWebhook", () => ({
  useUnderchatEndpoint: () => ({ isLoading: false, data: { data: estado.endpoint } }),
  useUnderchatEvents: () => ({ isLoading: false, data: { data: estado.eventos } }),
  useCreateUnderchatEndpoint: () => ({ mutate: vi.fn(), isPending: false }),
  usePatchUnderchatEndpoint: () => ({ mutate: vi.fn(), isPending: false }),
}));

window.HTMLElement.prototype.scrollIntoView = vi.fn();
window.HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
window.HTMLElement.prototype.setPointerCapture = vi.fn();
window.HTMLElement.prototype.releasePointerCapture = vi.fn();
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import { UnderchatTab } from "./UnderchatTab";

describe("UnderchatTab — JSON do evento", () => {
  it("abre o corpo gravado ao pedir o JSON da linha", () => {
    render(
      <IdiomaProvider locale="pt-BR">
        <UnderchatTab />
      </IdiomaProvider>,
    );

    expect(screen.getByText("message.received")).toBeTruthy();
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Quando",
      "Tipo",
      "Contato",
      "Id do evento",
      "JSON",
    ]);
    expect(screen.getAllByRole("cell")).toHaveLength(5);
    expect(screen.queryByTestId("underchat-evento-json")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Ver JSON" }));

    const bloco = screen.getByTestId("underchat-evento-json");
    expect(bloco.textContent).toContain('"type": "message.received"');
    expect(bloco.textContent).toContain('"message": "quero orçamento"');
    expect(screen.getByText("JSON do evento")).toBeTruthy();
  });
});
