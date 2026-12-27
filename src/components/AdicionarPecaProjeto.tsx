"use client";

import { useActionState, useEffect, useState } from "react";
import { adicionarPecaAoProjeto } from "@/actions/projetos";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { formatBRL, formatNumero, parseDecimal } from "@/lib/money";
import { Alerta } from "./Alerta";
import { Button, inputCls } from "./ui";

export type PecaOpt = {
  id: string;
  nome: string;
  qtdRestante: number;
  custoUnitario: number;
};

export function AdicionarPecaProjeto({
  projetoId,
  pecas,
}: {
  projetoId: string;
  pecas: PecaOpt[];
}) {
  const [state, formAction, pendente] = useActionState(
    adicionarPecaAoProjeto.bind(null, projetoId),
    ESTADO_INICIAL,
  );

  const [pecaId, setPecaId] = useState(pecas[0]?.id ?? "");
  const [qtd, setQtd] = useState("");

  useEffect(() => {
    if (state?.ok) setQtd("");
  }, [state]);

  const peca = pecas.find((p) => p.id === pecaId);
  const quantidade = Math.floor(parseDecimal(qtd));
  const custoCents =
    peca && quantidade > 0
      ? Math.round(quantidade * peca.custoUnitario * 100)
      : 0;

  return (
    <form action={formAction} className="space-y-3">
      <Alerta state={state} sucesso="Peça lançada e estoque baixado." />

      <div className="flex gap-2">
        <select
          name="pecaId"
          value={pecaId}
          onChange={(e) => setPecaId(e.target.value)}
          className={`${inputCls} flex-1`}
        >
          {pecas.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome} ({formatNumero(p.qtdRestante)} un.)
            </option>
          ))}
        </select>
        <input
          name="quantidade"
          value={qtd}
          inputMode="numeric"
          placeholder="qtd"
          onChange={(e) => setQtd(e.target.value)}
          className={`${inputCls} max-w-20`}
        />
        <Button type="submit" disabled={pendente || quantidade <= 0}>
          {pendente ? "..." : "Lançar"}
        </Button>
      </div>

      {custoCents > 0 && (
        <p className="text-xs text-zinc-500">
          Entra como{" "}
          <strong className="tabular-nums text-zinc-300">
            {formatBRL(custoCents)}
          </strong>{" "}
          no custo do projeto.
          {peca && quantidade > peca.qtdRestante && (
            <span className="ml-1 text-amber-400">
              O estoque tem só {formatNumero(peca.qtdRestante)} un. — o saldo
              será zerado.
            </span>
          )}
        </p>
      )}
    </form>
  );
}
