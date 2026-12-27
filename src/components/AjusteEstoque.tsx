"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/lib/actionState";
import { parseDecimal } from "@/lib/money";
import { Button, inputCls } from "./ui";

/**
 * Correção manual de saldo — o rolo pesado na balança, a caixinha de parafusos
 * recontada. A ação chega já vinculada ao id pelo server component.
 */
export function AjusteEstoque({
  acao,
  valorAtual,
  sufixo,
  rotulo = "Ajustar",
}: {
  acao: (valor: number) => Promise<ActionState>;
  valorAtual: number;
  sufixo?: string;
  rotulo?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState(String(valorAtual));
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  if (!aberto) {
    return (
      <Button
        type="button"
        variant="secondary"
        className="px-2.5 py-1 text-xs"
        onClick={() => {
          setValor(String(valorAtual));
          setAberto(true);
        }}
      >
        {rotulo}
      </Button>
    );
  }

  return (
    <span className="relative inline-flex items-center gap-1">
      <input
        autoFocus
        value={valor}
        inputMode="decimal"
        onChange={(e) => setValor(e.target.value)}
        className={`${inputCls} max-w-24 px-2 py-1 text-xs`}
      />
      {sufixo && <span className="text-xs text-zinc-500">{sufixo}</span>}
      <Button
        type="button"
        className="px-2.5 py-1 text-xs"
        disabled={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await acao(parseDecimal(valor));
            if (r?.erro) setErro(r.erro);
            else setAberto(false);
          })
        }
      >
        {pendente ? "..." : "OK"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        className="px-2 py-1 text-xs"
        onClick={() => {
          setErro(null);
          setAberto(false);
        }}
      >
        ✕
      </Button>
      {erro && (
        <span className="absolute top-full right-0 z-20 mt-1 w-56 rounded-md border border-red-900 bg-red-950 p-2 text-xs text-red-300 shadow-lg">
          {erro}
        </span>
      )}
    </span>
  );
}
