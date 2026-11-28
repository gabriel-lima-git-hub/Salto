"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useConsultaPlaca } from "@/hooks/avaliacao/useConsultaPlaca";
import { useContatoPorTelefone } from "@/hooks/avaliacao/useContatoPorTelefone";
import type { UnidadeAvaliacao } from "@/hooks/avaliacao/useUnidadesAvaliacao";
import { useT } from "@/hooks/i18n/useT";
import { useAssignableMembers } from "@/hooks/inbox/useAssignableMembers";
import { flagsCatalogoParaUi, normalizarPlaca } from "@/lib/apibrasil/mapear-veiculo";
import { apiClient } from "@/lib/api/client";
import { liberarMarcaModeloAposConsulta } from "@/lib/avaliacao/consulta-placa-agendamento";
import {
  ehMarcaDoCatalogo,
  ehModeloDoCatalogo,
  marcaCanonica,
  MARCAS_CATALOGO,
  modelosDaMarca,
} from "@/lib/avaliacao/catalogo-veiculos";

import { SeletorCatalogoComManual } from "./SeletorCatalogoComManual";
import type { AgendamentoAvaliacao } from "./tipos";

function embedContato(item: AgendamentoAvaliacao | null) {
  if (!item?.contacts) return { name: "", phone: "", email: "" };
  const c = Array.isArray(item.contacts) ? item.contacts[0] : item.contacts;
  return {
    name: c?.name ?? "",
    phone: c?.phone_number ?? "",
    email: c?.email ?? item.client_email ?? "",
  };
}

export function FormularioAgendamento({
  aberto,
  onAbertoChange,
  edicao,
  unidades,
  aoSalvar,
  onAgendamentoSalvo,
  prefillData,
  prefillHora,
}: {
  aberto: boolean;
  onAbertoChange: (v: boolean) => void;
  edicao: AgendamentoAvaliacao | null;
  unidades: UnidadeAvaliacao[];
  aoSalvar?: () => void;
  /** Leva a agenda para a semana do horário salvo (evita lista “vazia” fora do filtro). */
  onAgendamentoSalvo?: (scheduledAtIso: string) => void;
  /** Prefill ao clicar numa célula vazia da grade semanal. */
  prefillData?: string;
  prefillHora?: string;
}) {
  const t = useT();
  const qc = useQueryClient();
  const membros = useAssignableMembers(aberto);

  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [unitId, setUnitId] = useState("");
  const [consultantAuto, setConsultantAuto] = useState(true);
  const [consultantId, setConsultantId] = useState<string | "">("");
  const [attendantId, setAttendantId] = useState<string | "">("");
  const [data, setData] = useState("");
  const [hora, setHora] = useState("09:00");
  const [placa, setPlaca] = useState("");
  const [marca, setMarca] = useState("");
  const [modelo, setModelo] = useState("");
  const [anoFabricacao, setAnoFabricacao] = useState("");
  const [anoModelo, setAnoModelo] = useState("");
  const [cambio, setCambio] = useState("");
  const [combustivel, setCombustivel] = useState("");
  const [cor, setCor] = useState("");
  const [kmAtual, setKmAtual] = useState("");
  const [kmCompra, setKmCompra] = useState("");
  const [marcaManual, setMarcaManual] = useState(false);
  const [modeloManual, setModeloManual] = useState(false);
  /** Placa cujos dados da API ainda valem. Mudou a placa, limpa o bloco. */
  const [placaVinculada, setPlacaVinculada] = useState<string | null>(null);
  /** Só depois que a consulta não devolve o veículo. */
  const [dadosVeiculoLiberados, setDadosVeiculoLiberados] = useState(false);
  const [notas, setNotas] = useState("");

  function limparDadosDaPlaca() {
    setMarca("");
    setModelo("");
    setAnoFabricacao("");
    setAnoModelo("");
    setCambio("");
    setCombustivel("");
    setCor("");
    setMarcaManual(false);
    setModeloManual(false);
  }

  const contatoLookup = useContatoPorTelefone(telefone);
  const consultaPlaca = useConsultaPlaca();
  const modelosDisponiveis = useMemo(() => modelosDaMarca(marca), [marca]);

  useEffect(() => {
    if (!aberto) return;
    if (edicao) {
      const c = embedContato(edicao);
      setNome(c.name);
      setTelefone(c.phone);
      setEmail(c.email);
      setUnitId(edicao.unit_id);
      setConsultantAuto(false);
      setConsultantId(edicao.consultant_user_id ?? "");
      setAttendantId(edicao.attendant_user_id ?? "");
      const quando = new Date(edicao.scheduled_at);
      setData(format(quando, "yyyy-MM-dd"));
      setHora(
        `${String(quando.getHours()).padStart(2, "0")}:${String(quando.getMinutes()).padStart(2, "0")}`,
      );
      const placaSalva = edicao.vehicle_plate ?? "";
      setPlaca(placaSalva);
      setPlacaVinculada(normalizarPlaca(placaSalva));
      setDadosVeiculoLiberados(false);
      const brand = edicao.vehicle_brand ?? "";
      const model = edicao.vehicle_model ?? "";
      // Compatível com legado: valor fora do catálogo = preenchimento manual.
      const brandManual = Boolean(brand) && !ehMarcaDoCatalogo(brand);
      setMarca(brandManual ? brand : (marcaCanonica(brand) ?? ""));
      setMarcaManual(brandManual);
      const modelManual =
        Boolean(model) && !ehModeloDoCatalogo(brandManual ? null : brand, model);
      setModelo(model);
      setModeloManual(modelManual);
      setAnoFabricacao(
        edicao.vehicle_year_manufacture != null ? String(edicao.vehicle_year_manufacture) : "",
      );
      setAnoModelo(edicao.vehicle_year_model != null ? String(edicao.vehicle_year_model) : "");
      setCambio(edicao.vehicle_transmission ?? "");
      setCombustivel(edicao.vehicle_fuel ?? "");
      setCor(edicao.vehicle_color ?? "");
      setKmAtual(edicao.vehicle_km != null ? String(edicao.vehicle_km) : "");
      setKmCompra(edicao.vehicle_km_purchase != null ? String(edicao.vehicle_km_purchase) : "");
      setNotas(edicao.notes ?? "");
    } else {
      setNome("");
      setTelefone("");
      setEmail("");
      setUnitId(unidades.find((u) => u.is_active)?.id ?? "");
      setConsultantAuto(true);
      setConsultantId("");
      setAttendantId("");
      setData(prefillData ?? format(new Date(), "yyyy-MM-dd"));
      setHora(prefillHora ?? "09:00");
      setPlaca("");
      setPlacaVinculada(null);
      setDadosVeiculoLiberados(false);
      limparDadosDaPlaca();
      setKmAtual("");
      setKmCompra("");
      setNotas("");
    }
  }, [aberto, edicao, unidades, prefillData, prefillHora]);

  useEffect(() => {
    // Na criação e na edição: se o WhatsApp casar com um contato, preenche o que
    // estiver vazio (não sobrescreve o que a pessoa já digitou).
    if (!contatoLookup.data) return;
    const c = contatoLookup.data;
    setNome((n) => (n.trim() ? n : c.name ?? n));
    setEmail((e) => (e.trim() ? e : c.email ?? e));
  }, [contatoLookup.data]);

  const salvar = useMutation({
    mutationFn: async () => {
      if (!unitId) throw new Error("Selecione a unidade.");
      if (!telefone.trim() || !nome.trim()) {
        throw new Error("Informe WhatsApp e nome do cliente.");
      }
      if (!data || !hora) {
        throw new Error("Informe data e horário do agendamento.");
      }
      const placaOk = normalizarPlaca(placa);
      if (!placaOk) {
        throw new Error("Informe uma placa válida (ex.: ABC1D23 ou ABC1234).");
      }
      const quando = new Date(`${data}T${hora}:00`);
      if (Number.isNaN(quando.getTime())) {
        throw new Error("Data ou horário inválidos.");
      }
      const scheduledAt = quando.toISOString();
      // Só colunas de `avaliacao_agendamentos` (+ updated_at no servidor).
      // `client_name` / `client_phone` / `consultant_auto` NÃO entram no PATCH:
      // não existem na tabela e o PostgREST recusa com PGRST204.
      const persistivel = {
        unit_id: unitId,
        scheduled_at: scheduledAt,
        duration_minutes: 20,
        client_email: email.trim() || undefined,
        consultant_user_id: consultantAuto ? null : consultantId || null,
        attendant_user_id: attendantId || null,
        vehicle_plate: placaOk,
        vehicle_brand: marca.trim() || undefined,
        vehicle_model: modelo.trim() || undefined,
        vehicle_year_manufacture: anoFabricacao.trim() ? Number(anoFabricacao) : null,
        vehicle_year_model: anoModelo.trim() ? Number(anoModelo) : null,
        vehicle_transmission: cambio.trim() || undefined,
        vehicle_fuel: combustivel.trim() || undefined,
        vehicle_color: cor.trim() || undefined,
        vehicle_km: kmAtual.trim() ? Number(kmAtual) : null,
        vehicle_km_purchase: kmCompra.trim() ? Number(kmCompra) : null,
        notes: notas.trim() || undefined,
      };

      if (edicao) {
        await apiClient.patch(`/api/v1/avaliacao/agendamentos/${edicao.id}`, persistivel);
        return scheduledAt;
      }
      await apiClient.post("/api/v1/avaliacao/agendamentos", {
        ...persistivel,
        client_name: nome.trim(),
        client_phone: telefone.trim(),
        contact_id: contatoLookup.data?.id,
        consultant_auto: consultantAuto,
      });
      return scheduledAt;
    },
    onSuccess: (scheduledAt) => {
      void qc.invalidateQueries({ queryKey: ["avaliacao", "agendamentos"] });
      toast.success(edicao ? t("Agendamento atualizado.") : t("Agendamento criado."));
      onAgendamentoSalvo?.(scheduledAt);
      onAbertoChange(false);
      aoSalvar?.();
    },
    onError: (err) => {
      // Erros locais (unidade/nome/telefone) são `Error` puro; erros da API são
      // `ApiError` e passam por `showApiError` para preservar código + request id.
      if (err instanceof Error && err.name !== "ApiError") {
        toast.error(err.message);
        return;
      }
      showApiError(err);
    },
  });

  return (
    <Sheet open={aberto} onOpenChange={onAbertoChange}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{edicao ? t("Editar agendamento") : t("Novo agendamento")}</SheetTitle>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-6 py-4">
          <section className="space-y-3">
            <h3 className="text-sm font-medium">{t("Cliente")}</h3>
            <div className="space-y-2">
              <Label htmlFor="av-telefone">{t("WhatsApp")}</Label>
              <Input id="av-telefone" value={telefone} onChange={(e) => setTelefone(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="av-nome">{t("Nome")}</Label>
              <Input id="av-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="av-email">{t("E-mail (opcional)")}</Label>
              <Input id="av-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-medium">{t("Agendamento")}</h3>
            <div className="space-y-2">
              <Label>{t("Unidade")}</Label>
              <Select
                value={unitId}
                onValueChange={setUnitId}
                disabled={unidades.filter((u) => u.is_active || u.id === unitId).length === 0}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      unidades.filter((u) => u.is_active).length === 0
                        ? t("Cadastre uma unidade acima")
                        : t("Selecione")
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {unidades
                    .filter((u) => u.is_active || u.id === unitId)
                    .map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.is_active ? u.name : `${u.name} (${t("Inativa")})`}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              {unidades.filter((u) => u.is_active).length === 0 ? (
                <p className="text-xs text-destructive">
                  {t("Nenhuma unidade ativa — crie uma antes de salvar.")}
                </p>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <Label htmlFor="av-data">{t("Data")}</Label>
                <Input id="av-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="av-hora">{t("Horário")}</Label>
                <Input id="av-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="av-consultor-auto">{t("Distribuir consultor automaticamente")}</Label>
              <Switch
                id="av-consultor-auto"
                checked={consultantAuto}
                onCheckedChange={(checked: boolean) => setConsultantAuto(checked)}
              />
            </div>
            {!consultantAuto && (
              <div className="space-y-2">
                <Label>{t("Consultor")}</Label>
                <Select value={consultantId} onValueChange={setConsultantId}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("Selecione")} />
                  </SelectTrigger>
                  <SelectContent>
                    {membros.data?.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.full_name ?? m.user_id.slice(0, 8)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label>{t("Atendente (opcional)")}</Label>
              <Select value={attendantId || "_none"} onValueChange={(v) => setAttendantId(v === "_none" ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder={t("Nenhum")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">{t("Nenhum")}</SelectItem>
                  {membros.data?.map((m) => (
                    <SelectItem key={m.user_id} value={m.user_id}>
                        {m.full_name ?? m.user_id.slice(0, 8)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-medium">{t("Veículo")}</h3>
            <div className="space-y-2">
              <Label htmlFor="av-placa">{t("Placa")}</Label>
              <div className="flex gap-2">
                <Input
                  id="av-placa"
                  value={placa}
                  required
                  autoComplete="off"
                  onChange={(e) => {
                    const next = e.target.value.toUpperCase();
                    setPlaca(next);
                    if (normalizarPlaca(next) === placaVinculada) return;
                    setPlacaVinculada(null);
                    setDadosVeiculoLiberados(false);
                    limparDadosDaPlaca();
                  }}
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={!placa.trim() || consultaPlaca.isPending}
                  onClick={() => {
                    consultaPlaca.mutate(placa, {
                      onSuccess: (veiculo) => {
                        setPlaca(veiculo.placa);
                        setPlacaVinculada(veiculo.placa);
                        setDadosVeiculoLiberados(false);
                        const flags = flagsCatalogoParaUi(veiculo);
                        setMarca(flags.marca);
                        setMarcaManual(flags.marcaManual);
                        setModelo(flags.modelo);
                        setModeloManual(flags.modeloManual);
                        setAnoFabricacao(
                          veiculo.ano_fabricacao != null ? String(veiculo.ano_fabricacao) : "",
                        );
                        setAnoModelo(
                          veiculo.ano_modelo != null ? String(veiculo.ano_modelo) : "",
                        );
                        setCambio(veiculo.cambio ?? "");
                        setCombustivel(veiculo.combustivel ?? "");
                        setCor(veiculo.cor ?? "");
                        toast.success(t("Dados do veículo preenchidos pela placa."));
                      },
                      onError: (err) => {
                        if (!liberarMarcaModeloAposConsulta(err)) return;
                        setDadosVeiculoLiberados(true);
                      },
                    });
                  }}
                >
                  {consultaPlaca.isPending ? t("Consultando…") : t("Consultar placa")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {dadosVeiculoLiberados
                  ? t("A consulta não devolveu o veículo. Informe os dados manualmente.")
                  : t("Os dados do veículo são preenchidos pela consulta da placa.")}
              </p>
            </div>
            <SeletorCatalogoComManual
              id="av-marca"
              rotulo={t("Marca")}
              valor={marca}
              manual={marcaManual}
              opcoes={MARCAS_CATALOGO}
              desabilitado={!dadosVeiculoLiberados}
              placeholderVazio={
                dadosVeiculoLiberados ? t("Opcional") : t("Consulte a placa primeiro")
              }
              onChange={({ valor, manual }) => {
                setMarca(valor);
                setMarcaManual(manual);
                if (manual) {
                  // Marca fora da base → modelo também entra em modo manual
                  // (não há lista de modelos para marca inventada).
                  setModeloManual(true);
                  return;
                }
                // Marca do catálogo: libera a lista de modelos.
                // Se o modelo atual não pertence à marca nova, limpa.
                setModeloManual(false);
                if (!ehModeloDoCatalogo(valor, modelo)) {
                  setModelo("");
                }
              }}
            />
            <SeletorCatalogoComManual
              id="av-modelo"
              rotulo={t("Modelo")}
              valor={modelo}
              manual={modeloManual || marcaManual}
              travarManual={marcaManual}
              opcoes={modelosDisponiveis}
              desabilitado={!dadosVeiculoLiberados || !marca.trim()}
              placeholderVazio={
                !dadosVeiculoLiberados
                  ? t("Consulte a placa primeiro")
                  : !marca.trim()
                    ? t("Selecione a marca primeiro")
                    : modelosDisponiveis.length === 0 && !modeloManual && !marcaManual
                      ? t("Nenhum modelo na base — use “Não encontrou?”")
                      : t("Opcional")
              }
              onChange={({ valor, manual }) => {
                setModelo(valor);
                setModeloManual(manual || marcaManual);
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <Label htmlFor="av-ano-fab">{t("Ano de fabricação")}</Label>
                <Input
                  id="av-ano-fab"
                  inputMode="numeric"
                  value={anoFabricacao}
                  disabled={!dadosVeiculoLiberados}
                  onChange={(e) => setAnoFabricacao(e.target.value.replace(/\D/g, "").slice(0, 4))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="av-ano-mod">{t("Ano do modelo")}</Label>
                <Input
                  id="av-ano-mod"
                  inputMode="numeric"
                  value={anoModelo}
                  disabled={!dadosVeiculoLiberados}
                  onChange={(e) => setAnoModelo(e.target.value.replace(/\D/g, "").slice(0, 4))}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <Label htmlFor="av-cambio">{t("Câmbio")}</Label>
                <Input
                  id="av-cambio"
                  value={cambio}
                  disabled={!dadosVeiculoLiberados}
                  onChange={(e) => setCambio(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="av-combustivel">{t("Combustível")}</Label>
                <Input
                  id="av-combustivel"
                  value={combustivel}
                  disabled={!dadosVeiculoLiberados}
                  onChange={(e) => setCombustivel(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="av-cor">{t("Cor do veículo")}</Label>
              <Input
                id="av-cor"
                value={cor}
                disabled={!dadosVeiculoLiberados}
                onChange={(e) => setCor(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <Label htmlFor="av-km">{t("Quilometragem")}</Label>
                <Input
                  id="av-km"
                  inputMode="numeric"
                  value={kmAtual}
                  onChange={(e) => setKmAtual(e.target.value.replace(/\D/g, ""))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="av-km-compra">{t("Comprou com (km)")}</Label>
                <Input
                  id="av-km-compra"
                  inputMode="numeric"
                  value={kmCompra}
                  onChange={(e) => setKmCompra(e.target.value.replace(/\D/g, ""))}
                />
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <Label htmlFor="av-notas">{t("Observações")}</Label>
            <Textarea id="av-notas" value={notas} onChange={(e) => setNotas(e.target.value)} rows={3} />
          </section>
        </div>

        <SheetFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={() => onAbertoChange(false)}>
            {t("Cancelar")}
          </Button>
          <Button type="button" onClick={() => salvar.mutate()} disabled={salvar.isPending}>
            {salvar.isPending ? t("Salvando…") : t("Salvar")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
