import { describe, expect, it } from "vitest";

import { veiculoFichaDoAgendamento } from "./veiculo-do-agendamento";

describe("veiculoFichaDoAgendamento", () => {
  it("copia placa, anos, câmbio, combustível, cor e km para o jsonb da ficha", () => {
    expect(
      veiculoFichaDoAgendamento({
        vehicle_plate: "ABC1D23",
        vehicle_brand: "Chevrolet",
        vehicle_model: "Tracker",
        vehicle_year_manufacture: 2019,
        vehicle_year_model: 2020,
        vehicle_transmission: "Automatica",
        vehicle_fuel: "FLEX",
        vehicle_color: "PRATA",
        vehicle_km: 45000,
        vehicle_km_purchase: 12000,
      }),
    ).toEqual({
      placa: "ABC1D23",
      marca: "Chevrolet",
      modelo: "Tracker",
      ano_fabricacao: 2019,
      ano_modelo: 2020,
      cambio: "Automatica",
      combustivel: "FLEX",
      cor: "PRATA",
      km_atual: 45000,
      km_compra: 12000,
    });
  });

  it("omite vazios e zera km/ano inválidos", () => {
    expect(
      veiculoFichaDoAgendamento({
        vehicle_plate: "  ",
        vehicle_brand: null,
        vehicle_year_manufacture: 1800,
        vehicle_km: -1,
        vehicle_km_purchase: null,
      }),
    ).toEqual({
      ano_fabricacao: null,
      km_atual: null,
      km_compra: null,
    });
  });
});
