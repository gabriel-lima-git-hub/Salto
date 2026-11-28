/**
 * Ponte entre as colunas de `avaliacao_agendamentos` e o bloco `veiculo`
 * jsonb de `avaliacao_avaliacoes`. Mesmas chaves em todo o fluxo de tela.
 */

export type DetalhesVeiculoAgendamento = {
  vehicle_plate?: string | null;
  vehicle_brand?: string | null;
  vehicle_model?: string | null;
  vehicle_year_manufacture?: number | null;
  vehicle_year_model?: number | null;
  vehicle_transmission?: string | null;
  vehicle_fuel?: string | null;
  vehicle_color?: string | null;
  vehicle_km?: number | null;
  vehicle_km_purchase?: number | null;
};

export type VeiculoFicha = {
  placa?: string;
  marca?: string;
  modelo?: string;
  ano_fabricacao?: number | null;
  ano_modelo?: number | null;
  cambio?: string;
  combustivel?: string;
  cor?: string;
  km_atual?: number | null;
  km_compra?: number | null;
};

function texto(v: string | null | undefined): string | undefined {
  const t = v?.trim();
  return t ? t : undefined;
}

function ano(v: number | null | undefined): number | null | undefined {
  if (v === null || v === undefined) return v;
  if (!Number.isFinite(v) || v < 1950 || v > 2100) return null;
  return Math.trunc(v);
}

function km(v: number | null | undefined): number | null | undefined {
  if (v === null || v === undefined) return v;
  if (!Number.isFinite(v) || v < 0) return null;
  return Math.trunc(v);
}

/** Colunas do agendamento → objeto `veiculo` da ficha. */
export function veiculoFichaDoAgendamento(ag: DetalhesVeiculoAgendamento): VeiculoFicha {
  return {
    ...(texto(ag.vehicle_plate) ? { placa: texto(ag.vehicle_plate) } : {}),
    ...(texto(ag.vehicle_brand) ? { marca: texto(ag.vehicle_brand) } : {}),
    ...(texto(ag.vehicle_model) ? { modelo: texto(ag.vehicle_model) } : {}),
    ...(ag.vehicle_year_manufacture !== undefined
      ? { ano_fabricacao: ano(ag.vehicle_year_manufacture) ?? null }
      : {}),
    ...(ag.vehicle_year_model !== undefined
      ? { ano_modelo: ano(ag.vehicle_year_model) ?? null }
      : {}),
    ...(texto(ag.vehicle_transmission) ? { cambio: texto(ag.vehicle_transmission) } : {}),
    ...(texto(ag.vehicle_fuel) ? { combustivel: texto(ag.vehicle_fuel) } : {}),
    ...(texto(ag.vehicle_color) ? { cor: texto(ag.vehicle_color) } : {}),
    ...(ag.vehicle_km !== undefined ? { km_atual: km(ag.vehicle_km) ?? null } : {}),
    ...(ag.vehicle_km_purchase !== undefined
      ? { km_compra: km(ag.vehicle_km_purchase) ?? null }
      : {}),
  };
}

export const SELECT_VEICULO_AGENDAMENTO =
  "vehicle_plate, vehicle_brand, vehicle_model, vehicle_year_manufacture, vehicle_year_model, vehicle_transmission, vehicle_fuel, vehicle_color, vehicle_km, vehicle_km_purchase";
