"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/lib/actionState";
import { Button, Field, Input } from "./ui";

/**
 * Remarca os prazos de um pedido já lançado — o cliente pediu para adiar, o
 * marketplace mudou a data do repasse.
 *
 * Os dois campos aceitam vazio, e vazio limpa: encomenda que virou
 * pronta-entrega não deve continuar cobrando prazo, e recebimento sem data
 * combinada fica em "a receber" sem nunca atrasar.
 */
export function AjustePrazos({
  acao,
  prazoEntrega,
  previsaoRecebimento,
  mostrarRecebimento,
}: {
  acao: (dados: {
    prazoEntrega: string;
    previsaoRecebimento: string;
  }) => Promise<ActionState>;
  /** "yyyy-mm-dd" ou "" — o formato do <input type="date">. */
  prazoEntrega: string;
  previsaoRecebimento: string;
  /** Pedido que não fatura não tem o que receber: só o prazo da peça aparece. */
  mostrarRecebimento: boolean;
}) {
  const [entrega, setEntrega] = useState(prazoEntrega);
  const [recebimento, setRecebimento] = useState(previsaoRecebimento);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [pendente, iniciar] = useTransition();

  return (
    <details className="mt-3 rounded-lg border border-zinc-800 bg-zinc-900/40">
      <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-zinc-400">
        Prazos
        <span className="ml-1.5 text-zinc-600">
          entrega e recebimento deste pedido
        </span>
      </summary>

      <div className="space-y-3 border-t border-zinc-800 p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Prazo de entrega" hint="Vazio = sem prazo combinado.">
            <Input
              type="date"
              value={entrega}
              onChange={(e) => {
                setSalvo(false);
                setEntrega(e.target.value);
              }}
            />
          </Field>

          {mostrarRecebimento && (
            <Field
              label="Previsão de recebimento"
              hint="Quando o dinheiro deve cair."
            >
              <Input
                type="date"
                value={recebimento}
                onChange={(e) => {
                  setSalvo(false);
                  setRecebimento(e.target.value);
                }}
              />
            </Field>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            className="px-2.5 py-1 text-xs"
            disabled={pendente}
            onClick={() =>
              iniciar(async () => {
                setErro(null);
                const r = await acao({
                  prazoEntrega: entrega,
                  previsaoRecebimento: mostrarRecebimento ? recebimento : "",
                });
                if (r?.erro) setErro(r.erro);
                else setSalvo(true);
              })
            }
          >
            {pendente ? "..." : "Salvar prazos"}
          </Button>
          {salvo && !erro && (
            <span className="text-xs text-emerald-500">Prazos salvos.</span>
          )}
          {erro && <span className="text-xs text-red-400">{erro}</span>}
        </div>
      </div>
    </details>
  );
}
