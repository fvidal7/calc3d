"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/lib/actionState";
import { centsToInput, formatBRL, parseCents } from "@/lib/money";
import { type VendaInput, prejuizoDevolucao } from "@/lib/venda";
import { Button, Field, Input } from "./ui";

/**
 * Apura o que uma devolução custou.
 *
 * Devolver não desfaz o gasto: o filamento queimou, a postagem de ida foi paga
 * e a plataforma costuma ficar com a taxa. Marcar `devolvido` sozinho fazia a
 * venda sumir do faturamento — e o prejuízo sumia junto, o que é justamente o
 * número que interessa depois de uma devolução.
 *
 * O prejuízo aparece enquanto se marca cada caixa, com a MESMA função que a
 * lista e o painel usam para somar: aqui o que a tela mostra e o que fica
 * gravado não podem discordar.
 */
export function DevolucaoVenda({
  acao,
  venda,
  inicial,
}: {
  acao: (dados: {
    pecaVoltouEstoque: boolean;
    taxaEstornada: boolean;
    custoDevolucao: string;
  }) => Promise<ActionState>;
  /** O pedido como está gravado, para a conta sair igual à do servidor. */
  venda: VendaInput;
  inicial: {
    devolvida: boolean;
    pecaVoltouEstoque: boolean;
    taxaEstornada: boolean;
    custoDevolucaoCents: number;
  };
}) {
  const [pecaVoltou, setPecaVoltou] = useState(inicial.pecaVoltouEstoque);
  const [taxaEstornada, setTaxaEstornada] = useState(inicial.taxaEstornada);
  const [custo, setCusto] = useState(
    inicial.custoDevolucaoCents > 0
      ? centsToInput(inicial.custoDevolucaoCents)
      : "",
  );
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const p = prejuizoDevolucao({
    ...venda,
    status: "devolvido",
    pecaVoltouEstoque: pecaVoltou,
    taxaEstornada,
    custoDevolucaoCents: parseCents(custo),
  });

  const linhas = [
    { rotulo: "Peça perdida", cents: p.custoPecasCents },
    { rotulo: "Embalagem e postagem", cents: p.freteEmbalagemCents },
    { rotulo: "Taxa retida", cents: p.taxasRetidasCents },
    { rotulo: "Frete de volta", cents: p.custoDevolucaoCents },
  ].filter((l) => l.cents > 0);

  return (
    <details className="mt-3 rounded-lg border border-zinc-800 bg-zinc-900/40">
      <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-zinc-400">
        {inicial.devolvida ? "Devolução" : "Registrar devolução"}
        {inicial.devolvida && p.totalCents > 0 && (
          <span className="ml-1.5 text-red-400">
            −{formatBRL(p.totalCents)} de prejuízo
          </span>
        )}
      </summary>

      <div className="space-y-3 border-t border-zinc-800 p-3">
        <label className="flex items-center gap-2 text-xs text-zinc-400">
          <input
            type="checkbox"
            checked={pecaVoltou}
            onChange={(e) => setPecaVoltou(e.target.checked)}
            className="size-4 accent-orange-600"
          />
          A peça voltou vendável
          <span className="text-zinc-600">
            (desmarque se voltou quebrada ou não voltou)
          </span>
        </label>

        <label className="flex items-center gap-2 text-xs text-zinc-400">
          <input
            type="checkbox"
            checked={taxaEstornada}
            onChange={(e) => setTaxaEstornada(e.target.checked)}
            className="size-4 accent-orange-600"
          />
          A plataforma estornou a taxa
          <span className="text-zinc-600">(muitas não estornam)</span>
        </label>

        <Field
          label="Custo da devolução (R$)"
          hint="Frete de volta, retrabalho, o que a devolução custou a mais."
        >
          <Input
            inputMode="decimal"
            placeholder="0,00"
            value={custo}
            onChange={(e) => setCusto(e.target.value)}
          />
        </Field>

        <div className="rounded-md border border-zinc-800 bg-zinc-950/40 p-3 text-xs">
          {linhas.length === 0 ? (
            <p className="text-zinc-500">
              Nada a perder nesta devolução: a peça volta para o estoque e o que
              foi retido voltou.
            </p>
          ) : (
            <ul className="space-y-1">
              {linhas.map((l) => (
                <li key={l.rotulo} className="flex justify-between gap-3">
                  <span className="text-zinc-500">{l.rotulo}</span>
                  <span className="tabular-nums text-zinc-400">
                    {formatBRL(l.cents)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 flex justify-between gap-3 border-t border-zinc-800 pt-2">
            <span className="text-zinc-300">Prejuízo da devolução</span>
            <span className="font-semibold tabular-nums text-red-400">
              {formatBRL(p.totalCents)}
            </span>
          </div>
          {/* O imposto volta com a receita estornada; a taxa, não: ela paga um
              serviço que a plataforma já prestou. */}
          <p className="mt-2 text-zinc-600">
            O imposto não entra: receita estornada não é receita tributável.
          </p>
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
                  pecaVoltouEstoque: pecaVoltou,
                  taxaEstornada,
                  custoDevolucao: custo,
                });
                if (r?.erro) setErro(r.erro);
              })
            }
          >
            {pendente
              ? "..."
              : inicial.devolvida
                ? "Salvar devolução"
                : "Marcar como devolvida"}
          </Button>
          {!inicial.devolvida && (
            <span className="text-xs text-zinc-500">
              A venda sai do faturamento
              {pecaVoltou
                ? " e a peça volta para o estoque."
                : " e a peça continua fora do estoque."}
            </span>
          )}
          {erro && <span className="text-xs text-red-400">{erro}</span>}
        </div>
      </div>
    </details>
  );
}
