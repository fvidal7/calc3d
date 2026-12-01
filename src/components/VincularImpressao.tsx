"use client";

import { useActionState, useState } from "react";
import { vincularImpressao } from "@/actions/projetos";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { formatBRL, formatData } from "@/lib/money";
import { Alerta } from "./Alerta";
import { Button, inputCls } from "./ui";

export type ImpressaoAvulsa = {
  id: string;
  nome: string;
  data: Date;
  custoTotalCents: number;
};

/** Puxa para o projeto uma impressão que já estava registrada como avulsa. */
export function VincularImpressao({
  projetoId,
  avulsas,
}: {
  projetoId: string;
  avulsas: ImpressaoAvulsa[];
}) {
  const [state, formAction, pendente] = useActionState(
    vincularImpressao.bind(null, projetoId),
    ESTADO_INICIAL,
  );
  const [id, setId] = useState(avulsas[0]?.id ?? "");

  if (avulsas.length === 0) {
    return (
      <p className="text-xs text-zinc-500">
        Nenhuma impressão avulsa para puxar. Registre uma nova pelo botão acima.
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <Alerta state={state} sucesso="Impressão vinculada ao projeto." />

      <div className="flex gap-2">
        <select
          name="impressaoId"
          value={id}
          onChange={(e) => setId(e.target.value)}
          className={`${inputCls} flex-1`}
        >
          {avulsas.map((i) => (
            <option key={i.id} value={i.id}>
              {i.nome} — {formatData(i.data)} — {formatBRL(i.custoTotalCents)}
            </option>
          ))}
        </select>
        <Button type="submit" variant="secondary" disabled={pendente}>
          {pendente ? "..." : "Vincular"}
        </Button>
      </div>
    </form>
  );
}
