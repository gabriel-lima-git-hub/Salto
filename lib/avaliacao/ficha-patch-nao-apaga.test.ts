import { describe, expect, it } from "vitest";

import {
  aplicarPatchFicha,
  atualizarAvaliacaoSchema,
  mesclarBlocoJsonb,
} from "./ficha";

describe("atualizarAvaliacaoSchema — patch parcial não inventa blocos vazios", () => {
  it("PATCH só de cliente NÃO injeta veiculo/historico vazios", () => {
    const r = atualizarAvaliacaoSchema.safeParse({
      cliente_responsaveis: { nome: "Maria", whatsapp: "11999998888" },
    });
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data).toEqual({
      cliente_responsaveis: { nome: "Maria", whatsapp: "11999998888" },
    });
    expect(r.data).not.toHaveProperty("veiculo");
    expect(r.data).not.toHaveProperty("historico");
    expect(r.data).not.toHaveProperty("estrutura");
    expect(r.data).not.toHaveProperty("negocio");
  });

  it("PATCH de veiculo parcial preserva só o que veio (sem default {})", () => {
    const r = atualizarAvaliacaoSchema.safeParse({
      veiculo: { placa: "ABC1D23", marca: "Fiat" },
    });
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.veiculo).toMatchObject({ placa: "ABC1D23", marca: "Fiat" });
  });
});

describe("aplicarPatchFicha — merge superficial dos jsonb", () => {
  it("editar nome não apaga veiculo já gravado", () => {
    const atual = {
      cliente_responsaveis: { nome: "Ana" },
      veiculo: { placa: "ABC1D23", marca: "Fiat", cambio: "Automatica", cor: "PRATA" },
    };
    const patch = atualizarAvaliacaoSchema.parse({
      cliente_responsaveis: { nome: "Maria", whatsapp: "11999998888" },
    });
    const out = aplicarPatchFicha(atual, patch as Record<string, unknown>);
    expect(out).not.toHaveProperty("veiculo");
    expect(out.cliente_responsaveis).toEqual({
      nome: "Maria",
      whatsapp: "11999998888",
    });
  });

  it("PATCH parcial de veiculo preserva câmbio/cor do atual", () => {
    const atual = {
      veiculo: {
        placa: "ABC1D23",
        marca: "Fiat",
        modelo: "Argo",
        cambio: "Automatica",
        combustivel: "FLEX",
        cor: "PRATA",
      },
    };
    const out = aplicarPatchFicha(atual, {
      veiculo: { km_atual: 42000 },
    });
    expect(out.veiculo).toMatchObject({
      placa: "ABC1D23",
      marca: "Fiat",
      modelo: "Argo",
      cambio: "Automatica",
      combustivel: "FLEX",
      cor: "PRATA",
      km_atual: 42000,
    });
  });

  it("mesclarBlocoJsonb com patch vazio mantém o atual", () => {
    expect(mesclarBlocoJsonb({ placa: "ABC1D23", cambio: "Manual" }, {})).toEqual({
      placa: "ABC1D23",
      cambio: "Manual",
    });
  });
});
