import { z } from "zod";

export const TIPOS_AVALIACAO = ["propria", "apoio", "repasse"] as const;
export type TipoAvaliacao = (typeof TIPOS_AVALIACAO)[number];

export const STATUS_LAUDO = ["aprovado", "apontamento", "reprovado", "incompleta"] as const;
export type StatusLaudo = (typeof STATUS_LAUDO)[number];

export const ROTULO_STATUS_LAUDO: Record<StatusLaudo, string> = {
  aprovado: "Aprovado",
  apontamento: "Apontamento",
  reprovado: "Reprovado",
  incompleta: "Incompleta",
};

export const ETAPAS_COMPLETAS = [
  "veiculo",
  "fotos",
  "historico",
  "estrutura",
  "opcionais",
  "condicao_geral",
  "dinamica",
  "negocio",
] as const;

export const ETAPAS_REPASSE = ["veiculo", "negocio", "fotos"] as const;

export type EtapaAvaliacao = (typeof ETAPAS_COMPLETAS)[number];

export const ROTULO_ETAPA: Record<EtapaAvaliacao, string> = {
  veiculo: "Veículo",
  fotos: "Fotos",
  historico: "Histórico",
  estrutura: "Estrutura",
  opcionais: "Opcionais",
  condicao_geral: "Condição geral",
  dinamica: "Dinâmica",
  negocio: "Negócio",
};

export const MINIMO_DE_FOTOS = 5;
export const BUCKET_AVALIACAO_FOTOS = "avaliacao-fotos";
export const TAMANHO_MAXIMO_FOTO_AVALIACAO = 5 * 1024 * 1024;

/**
 * Blocos jsonb da ficha. No Zod 4, `.default({})` em schema aninhado sob
 * `.optional()` **ainda injeta** `{}` quando a chave falta no PATCH — e o
 * `.update()` sobrescreve a coluna inteira (apaga placa/marca/câmbio ao
 * editar só o nome). Por isso o PATCH usa as variantes SEM default.
 */
const jsonObjCampos = z.record(z.string(), z.unknown());

const clienteResponsaveisCampos = z
  .object({
    whatsapp: z.string().trim().max(32).optional(),
    nome: z.string().trim().max(200).optional(),
    email: z.string().trim().email().max(200).optional().or(z.literal("")),
    proprietario: z
      .enum(["proprio", "parente", "conjuge", "terceiro"])
      .optional()
      .nullable(),
  })
  .passthrough();

export const clienteResponsaveisSchema = clienteResponsaveisCampos.default({});

const veiculoCampos = z
  .object({
    placa: z.string().trim().max(16).optional(),
    marca: z.string().trim().max(80).optional(),
    modelo: z.string().trim().max(120).optional(),
    versao: z.string().trim().max(120).optional(),
    ano_fabricacao: z.number().int().min(1950).max(2100).optional().nullable(),
    ano_modelo: z.number().int().min(1950).max(2100).optional().nullable(),
    cambio: z.string().trim().max(40).optional(),
    combustivel: z.string().trim().max(40).optional(),
    cor: z.string().trim().max(40).optional(),
    km_atual: z.number().int().min(0).optional().nullable(),
    km_compra: z.number().int().min(0).optional().nullable(),
    km_compra_nao_sabe: z.boolean().optional(),
    debitos: z.string().trim().max(2000).optional(),
    financiamento: z.string().trim().max(2000).optional(),
  })
  .passthrough();

export const veiculoSchema = veiculoCampos.default({});

const historicoCampos = z
  .object({
    leilao: z
      .enum(["sem_historico", "pequena_monta", "media_monta", "financeira"])
      .optional()
      .nullable(),
    observacoes: z.string().trim().max(4000).optional(),
  })
  .passthrough();

export const historicoSchema = historicoCampos.default({});

const estruturaCampos = z
  .object({
    laudo: z.enum(["aprovado", "apontamentos", "reprovado"]).optional().nullable(),
    observacoes: z.string().trim().max(4000).optional(),
  })
  .passthrough();

export const estruturaSchema = estruturaCampos.default({});

const negocioCampos = z
  .object({
    valor_fipe_cents: z.number().int().min(0).optional().nullable(),
    valor_pretendido_cents: z.number().int().min(0).optional().nullable(),
    debitos_cents: z.number().int().min(0).optional().nullable(),
    quitacao_cents: z.number().int().min(0).optional().nullable(),
    gastos: z.array(z.object({ descricao: z.string().max(200), valor_cents: z.number().int().min(0) })).optional(),
  })
  .passthrough();

export const negocioSchema = negocioCampos.default({});

/** Colunas jsonb da ficha que o PATCH mescla com o que já está gravado. */
export const BLOCOS_JSON_FICHA = [
  "cliente_responsaveis",
  "veiculo",
  "historico",
  "estrutura",
  "opcionais",
  "condicao_geral",
  "dinamica",
  "negocio",
] as const;

export type BlocoJsonFicha = (typeof BLOCOS_JSON_FICHA)[number];

/**
 * Mescla superficial de um bloco jsonb: chaves do patch ganham; as demais
 * do atual permanecem. Assim um PATCH parcial de `veiculo` (só km) não apaga
 * placa/câmbio, e um `{}` injetado por engano também não limpa a coluna.
 */
export function mesclarBlocoJsonb(
  atual: unknown,
  patch: unknown,
): Record<string, unknown> {
  const base =
    atual && typeof atual === "object" && !Array.isArray(atual)
      ? (atual as Record<string, unknown>)
      : {};
  const novo =
    patch && typeof patch === "object" && !Array.isArray(patch)
      ? (patch as Record<string, unknown>)
      : {};
  return { ...base, ...novo };
}

/** Aplica `mesclarBlocoJsonb` a cada bloco presente no patch. */
export function aplicarPatchFicha(
  atual: Partial<Record<BlocoJsonFicha, unknown>>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...patch };
  for (const chave of BLOCOS_JSON_FICHA) {
    if (!(chave in patch)) continue;
    out[chave] = mesclarBlocoJsonb(atual[chave], patch[chave]);
  }
  return out;
}

export const criarAvaliacaoSchema = z
  .object({
    contact_id: z.string().uuid().optional(),
    client_name: z.string().trim().min(1).max(200).optional(),
    client_phone: z.string().trim().min(8).max(32).optional(),
    client_email: z.string().trim().email().max(200).optional().or(z.literal("")),
    unit_id: z.string().uuid(),
    consultant_user_id: z.string().uuid().nullable().optional(),
    attendant_user_id: z.string().uuid().nullable().optional(),
    agendamento_id: z.string().uuid().optional(),
    tipo: z.enum(TIPOS_AVALIACAO).default("propria"),
    origem_lead: z.string().trim().max(120).optional().nullable(),
    avaliadores: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
    veiculo: veiculoSchema.optional(),
    cliente_responsaveis: clienteResponsaveisSchema.optional(),
  })
  .superRefine((v, ctx) => {
    if (!v.contact_id && (!v.client_name || !v.client_phone)) {
      ctx.addIssue({
        code: "custom",
        message: "Informe o contato existente ou nome e WhatsApp do cliente.",
      });
    }
  });

export const atualizarAvaliacaoSchema = z
  .object({
    tipo: z.enum(TIPOS_AVALIACAO).optional(),
    origem_lead: z.string().trim().max(120).nullable().optional(),
    avaliadores: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
    consultant_user_id: z.string().uuid().nullable().optional(),
    attendant_user_id: z.string().uuid().nullable().optional(),
    unit_id: z.string().uuid().optional(),
    // Sem `.default({})` — ver comentário em BLOCOS_JSON_FICHA.
    cliente_responsaveis: clienteResponsaveisCampos.optional(),
    veiculo: veiculoCampos.optional(),
    historico: historicoCampos.optional(),
    estrutura: estruturaCampos.optional(),
    opcionais: jsonObjCampos.optional(),
    condicao_geral: jsonObjCampos.optional(),
    dinamica: jsonObjCampos.optional(),
    negocio: negocioCampos.optional(),
    /** `null` reabre a ficha (Retomar). */
    concluida_at: z.null().optional(),
    status_laudo: z.enum(STATUS_LAUDO).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "Nenhum campo para atualizar." });

export const listarAvaliacoesSchema = z.object({
  unit_id: z.string().uuid().optional(),
  consultant_user_id: z.string().uuid().optional(),
  de: z.string().datetime({ offset: true }).optional(),
  ate: z.string().datetime({ offset: true }).optional(),
  aba: z.enum(["todas", "concluido", "incompleta"]).default("todas"),
  q: z.string().trim().max(120).optional(),
});

export const concluirAvaliacaoSchema = z.object({
  status_laudo: z.enum(["aprovado", "apontamento", "reprovado"]),
});

const FORMA_ARQUIVO =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export function fotoPertenceAAvaliacao(caminho: string, orgId: string, avaliacaoId: string): boolean {
  const prefixo = `${orgId}/${avaliacaoId}/`;
  return caminho.startsWith(prefixo) && FORMA_ARQUIVO.test(caminho.slice(prefixo.length));
}

/** Campos mínimos do bloco Veículo para concluir (doc Avaliasys). */
export function veiculoProntoParaConcluir(veiculo: unknown, cliente: unknown): string | null {
  const v = veiculoSchema.safeParse(veiculo);
  const c = clienteResponsaveisSchema.safeParse(cliente);
  if (!v.success || !c.success) return "Dados do veículo inválidos.";
  if (!c.data.nome?.trim() && !c.data.whatsapp?.trim()) {
    return "Informe nome ou WhatsApp do cliente.";
  }
  if (!v.data.placa?.trim()) return "Informe a placa do veículo.";
  if (!v.data.marca?.trim() || !v.data.modelo?.trim()) return "Informe marca e modelo.";
  return null;
}
