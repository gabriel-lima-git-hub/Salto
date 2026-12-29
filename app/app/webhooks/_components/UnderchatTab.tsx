"use client";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import type { Locale } from "date-fns";
import * as React from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useT } from "@/hooks/i18n/useT";
import { copyToClipboard } from "@/lib/clipboard";
import {
  useCreateUnderchatEndpoint,
  usePatchUnderchatEndpoint,
  useUnderchatEndpoint,
  useUnderchatEvents,
  type UnderchatEventRow,
} from "@/hooks/underchat/useUnderchatWebhook";
import { contatoDoEnvelopeUnderchat } from "@/lib/underchat/contato-do-evento";
import { UnderchatEventDetail } from "./UnderchatEventDetail";

function urlDoEndpoint(pathToken: string): string {
  const base =
    typeof window !== "undefined" ? window.location.origin : "";
  return `${base}/api/v1/webhooks/underchat/${pathToken}`;
}

function quando(iso: string | null, t: (texto: string) => string, locale: Locale): string {
  if (!iso) return t("nunca recebeu");
  return `${t("último recebimento")} ${formatDistanceToNowStrict(new Date(iso), { addSuffix: true, locale })}`;
}

export function UnderchatTab() {
  const t = useT();
  const locale = useLocaleDeData();
  const endpointQ = useUnderchatEndpoint();
  const eventsQ = useUnderchatEvents();
  const criar = useCreateUnderchatEndpoint();
  const patch = usePatchUnderchatEndpoint();
  const [segredo, setSegredo] = React.useState("");
  const [eventoAberto, setEventoAberto] = React.useState<UnderchatEventRow | null>(null);

  const endpoint = endpointQ.data?.data ?? null;
  const eventos = eventsQ.data?.data ?? [];

  async function copiarUrl() {
    if (!endpoint) return;
    const ok = await copyToClipboard(urlDoEndpoint(endpoint.path_token));
    if (ok) toast.success(t("Copiado."));
    else toast.error(t("Não foi possível copiar. Selecione e copie manualmente."));
  }

  if (endpointQ.isLoading) {
    return (
      <div className="space-y-3 pt-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4 pt-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("Receber eventos da Underchat")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
            <li>{t("Crie o endereço aqui e copie a URL.")}</li>
            <li>{t("Cole a URL no webhook de saída da Underchat e copie o segredo que aparece uma vez.")}</li>
            <li>{t("Cole o segredo abaixo. Só então o teste assinado da Underchat passa.")}</li>
            <li>{t("Ative o webhook na Underchat. Cada evento vira um registro nesta lista.")}</li>
            <li>{t("Quando o evento traz telefone, o contato entra ou é reencontrado em Contatos.")}</li>
          </ol>

          {!endpoint ? (
            <Button onClick={() => criar.mutate()} disabled={criar.isPending}>
              {t("Criar endereço")}
            </Button>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={endpoint.is_active ? "success" : "neutral"}>
                  {endpoint.is_active ? t("Ativa") : t("Pausada")}
                </Badge>
                <span className="text-muted-foreground">
                  {quando(endpoint.last_received_at, t, locale)}
                </span>
              </div>
              <div className="space-y-2">
                <Label htmlFor="underchat-url">{t("Endereço para colar na Underchat")}</Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input id="underchat-url" readOnly value={urlDoEndpoint(endpoint.path_token)} />
                  <Button type="button" variant="outline" onClick={() => void copiarUrl()}>
                    {t("Copiar")}
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="underchat-secret">
                  {endpoint.has_secret
                    ? t("Segredo já guardado. Cole de novo só para trocar.")
                    : t("Segredo da Underchat (aparece uma vez lá)")}
                </Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="underchat-secret"
                    type="password"
                    autoComplete="off"
                    value={segredo}
                    onChange={(e) => setSegredo(e.target.value)}
                    placeholder="uc_whsec_…"
                  />
                  <Button
                    type="button"
                    disabled={patch.isPending || segredo.trim().length < 8}
                    onClick={() => {
                      patch.mutate(
                        { secret: segredo.trim() },
                        {
                          onSuccess: () => {
                            setSegredo("");
                            toast.success(t("Segredo guardado."));
                          },
                        },
                      );
                    }}
                  >
                    {t("Guardar segredo")}
                  </Button>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={patch.isPending}
                onClick={() => patch.mutate({ is_active: !endpoint.is_active })}
              >
                {endpoint.is_active ? t("Pausar recebimento") : t("Retomar recebimento")}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("Eventos recebidos")}</CardTitle>
        </CardHeader>
        <CardContent>
          {eventsQ.isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : eventos.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("Nenhum evento ainda. Depois do teste assinado, o registro aparece aqui.")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("Quando")}</TableHead>
                  <TableHead>{t("Tipo")}</TableHead>
                  <TableHead>{t("Contato")}</TableHead>
                  <TableHead>{t("Id do evento")}</TableHead>
                  <TableHead className="w-[1%]">{t("JSON")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {eventos.map((ev) => {
                  const contato =
                    ev.payload && typeof ev.payload === "object" && !Array.isArray(ev.payload)
                      ? contatoDoEnvelopeUnderchat(ev.payload as Record<string, unknown>)
                      : null;
                  return (
                    <TableRow key={ev.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatDistanceToNowStrict(new Date(ev.received_at), {
                          addSuffix: true,
                          locale,
                        })}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{ev.event_type}</TableCell>
                      <TableCell className="text-xs">
                        {contato ? (contato.name ?? contato.phone) : "—"}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{ev.event_id}</TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setEventoAberto(ev)}
                        >
                          {t("Ver JSON")}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <UnderchatEventDetail
        evento={eventoAberto}
        onOpenChange={(aberto) => {
          if (!aberto) setEventoAberto(null);
        }}
      />
    </div>
  );
}
