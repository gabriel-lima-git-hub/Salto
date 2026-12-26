"use client";

import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useT } from "@/hooks/i18n/useT";
import { copyToClipboard } from "@/lib/clipboard";
import { jsonDoEvento } from "@/lib/underchat/json-do-evento";
import type { UnderchatEventRow } from "@/hooks/underchat/useUnderchatWebhook";

interface Props {
  evento: UnderchatEventRow | null;
  onOpenChange: (open: boolean) => void;
}

export function UnderchatEventDetail({ evento, onOpenChange }: Props) {
  const t = useT();
  if (!evento) return null;

  const json = jsonDoEvento(evento.payload);

  async function copiar() {
    const ok = await copyToClipboard(json);
    if (ok) toast.success(t("JSON copiado."));
    else toast.error(t("Não foi possível copiar o JSON."));
  }

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{t("JSON do evento")}</SheetTitle>
          <SheetDescription>
            {t("Corpo que a Underchat enviou, depois da conferência da assinatura.")}
          </SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-3">
          <p className="font-mono text-xs text-muted-foreground">
            {evento.event_type} · {evento.event_id}
          </p>
          <Button type="button" variant="outline" onClick={() => void copiar()}>
            {t("Copiar JSON")}
          </Button>
          <pre
            data-testid="underchat-evento-json"
            className="max-h-[70vh] overflow-auto rounded-sm border border-border bg-muted/40 p-3 font-mono text-xs whitespace-pre-wrap break-words"
          >
            {json}
          </pre>
        </div>
      </SheetContent>
    </Sheet>
  );
}
