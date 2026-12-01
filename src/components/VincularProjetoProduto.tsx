"use client";

import { useActionState, useState } from "react";
import { vincularProjetoAoProduto } from "@/actions/produtos";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { formatData } from "@/lib/money";
import { Alerta } from "./Alerta";
import { Button, inputCls } from "./ui";

export type ProjetoSolto = {
  id: string;
  nome: string;
  dataInicio: Date;
};

/**
 * Puxa um projeto solto para dentro do produto: ele vira ordem de produção, e o
 * custo dele passa a entrar na média ponderada.
 */
export function VincularProjetoProduto({
  produtoId,
  soltos,
}: {
  produtoId: string;
  soltos: ProjetoSolto[];
}) {
  const [state, formAction, pendente] = useActionState(
    vincularProjetoAoProduto.bind(null, produtoId),
    ESTADO_INICIAL,
  );
  const [id, setId] = useState(soltos[0]?.id ?? "");

  if (soltos.length === 0) {
    return (
      <p className="text-xs text-zinc-500">
        Nenhum projeto solto para puxar. Todo projeto já pertence a algum
        produto.
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <Alerta
        state={state}
        sucesso="Projeto vinculado. O custo dele entrou na média do produto."
      />

      <div className="flex gap-2">
        <select
          name="projetoId"
          value={id}
          onChange={(e) => setId(e.target.value)}
          className={`${inputCls} flex-1`}
        >
          {soltos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome} — {formatData(p.dataInicio)}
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
