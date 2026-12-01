"use client";

import { useActionState, useEffect, useState } from "react";
import { registrarVenda } from "@/actions/vendas";
import { ESTADO_INICIAL } from "@/lib/actionState";
import {
  centsToInput,
  dataParaInput,
  formatBRL,
  formatNumero,
  parseCents,
  parseDecimal,
} from "@/lib/money";
import { STATUS_VENDA, calcularVenda, custoItemCents } from "@/lib/venda";
import { Alerta } from "./Alerta";
import { PrazosVenda } from "./PrazosVenda";
import { Button, Field, Input, Select, Textarea } from "./ui";

export type ConfigVenda = {
  taxaPlataformaPct: number;
  taxaFixaVendaCents: number;
  custoEmbalagemCents: number;
  impostoPct: number;
  prazoEntregaDias: number;
  prazoRecebimentoDias: number;
};

/**
 * Registra a saída de N unidades de um projeto.
 *
 * O lucro aparece enquanto se digita, com as mesmas funções que a server action
 * usa para gravar — igual ao formulário de impressão. As taxas vêm das
 * configurações como PADRÃO e podem ser mexidas aqui: a mesma peça sai com 14%
 * no marketplace e 0% na mão, e é o valor usado nesta venda que fica congelado.
 */
export function VendaForm({
  projetoId,
  custoPorPecaCents,
  precoTabelaCents,
  disponivel,
  canais,
  config,
}: {
  projetoId: string;
  custoPorPecaCents: number;
  precoTabelaCents: number | null;
  disponivel: number;
  canais: string[];
  config: ConfigVenda;
}) {
  const [state, formAction, pendente] = useActionState(
    registrarVenda.bind(null, projetoId),
    ESTADO_INICIAL,
  );

  const [quantidade, setQuantidade] = useState("1");
  const [preco, setPreco] = useState(centsToInput(precoTabelaCents));
  const [desconto, setDesconto] = useState("");
  const [freteCobrado, setFreteCobrado] = useState("");
  const [embalagem, setEmbalagem] = useState(
    centsToInput(config.custoEmbalagemCents),
  );
  const [taxaPct, setTaxaPct] = useState(
    String(config.taxaPlataformaPct).replace(".", ","),
  );
  const [taxaFixa, setTaxaFixa] = useState(
    centsToInput(config.taxaFixaVendaCents),
  );
  const [imposto, setImposto] = useState(
    String(config.impostoPct).replace(".", ","),
  );

  // Depois de gravar, o formulário volta ao estado de "próxima venda": o preço
  // e as taxas ficam, a quantidade e o comprador não.
  useEffect(() => {
    if (state?.ok) {
      setQuantidade("1");
      setDesconto("");
      setFreteCobrado("");
    }
  }, [state]);

  const qtd = Math.max(0, Math.floor(parseDecimal(quantidade)));
  const precoUnitarioCents = parseCents(preco);

  const r = calcularVenda({
    itens: [
      {
        projetoId,
        quantidade: qtd,
        precoUnitarioCents,
        custoCents: custoItemCents(qtd, custoPorPecaCents / 100),
      },
    ],
    descontoCents: parseCents(desconto),
    freteCobradoCents: parseCents(freteCobrado),
    freteEmbalagemCents: parseCents(embalagem),
    taxaPlataformaPct: parseDecimal(taxaPct),
    taxaFixaCents: parseCents(taxaFixa),
    impostoPct: parseDecimal(imposto),
  });

  const temResultado = qtd > 0 && precoUnitarioCents > 0;
  const retido = r.taxasCents + r.impostoCents;

  return (
    <form action={formAction} className="space-y-3">
      <Alerta state={state} sucesso="Venda registrada." />

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Data">
          <Input type="date" name="data" defaultValue={dataParaInput(new Date())} />
        </Field>
        <Field
          label="Unidades"
          hint={
            qtd > disponivel
              ? `Só ${formatNumero(Math.max(0, disponivel))} pronta(s)`
              : undefined
          }
        >
          <Input
            name="quantidade"
            inputMode="numeric"
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
          />
        </Field>
        <Field
          label="Preço por unidade (R$)"
          hint={
            precoTabelaCents !== null && precoUnitarioCents !== precoTabelaCents
              ? `Tabela: ${formatBRL(precoTabelaCents)}`
              : undefined
          }
        >
          <Input
            name="precoUnitario"
            inputMode="decimal"
            placeholder="0,00"
            value={preco}
            onChange={(e) => setPreco(e.target.value)}
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Canal" hint="Onde a peça saiu.">
          <Input
            name="canal"
            list="canais-venda"
            placeholder="Mercado Livre, mão..."
            defaultValue={canais[0] ?? ""}
          />
          <datalist id="canais-venda">
            {canais.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Comprador">
          <Input name="comprador" placeholder="opcional" />
        </Field>
        <Field label="Situação">
          <Select name="status" defaultValue="pago">
            {STATUS_VENDA.map((s) => (
              <option key={s.valor} value={s.valor}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <details className="rounded-lg border border-zinc-800 bg-zinc-900/40">
        <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-zinc-400">
          Frete, desconto, taxas e prazos
          {(retido > 0 || r.freteEmbalagemCents > 0) && (
            <span className="ml-1.5 text-zinc-600">
              −{formatBRL(retido + r.freteEmbalagemCents)}
            </span>
          )}
        </summary>

        <div className="space-y-3 border-t border-zinc-800 p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Frete cobrado (R$)"
              hint="O que o cliente pagou de frete. É receita."
            >
              <Input
                name="freteCobrado"
                inputMode="decimal"
                placeholder="0,00"
                value={freteCobrado}
                onChange={(e) => setFreteCobrado(e.target.value)}
              />
            </Field>
            <Field
              label="Embalagem e postagem (R$)"
              hint="O que VOCÊ pagou. É custo."
            >
              <Input
                name="embalagem"
                inputMode="decimal"
                placeholder="0,00"
                value={embalagem}
                onChange={(e) => setEmbalagem(e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Desconto no pedido (R$)"
            hint="Fica separado do preço para você ver quanto deu de desconto no ano."
          >
            <Input
              name="desconto"
              inputMode="decimal"
              placeholder="0,00"
              value={desconto}
              onChange={(e) => setDesconto(e.target.value)}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Taxa da plataforma (%)">
              <Input
                name="taxaPlataforma"
                inputMode="decimal"
                value={taxaPct}
                onChange={(e) => setTaxaPct(e.target.value)}
              />
            </Field>
            <Field label="Taxa fixa (R$)">
              <Input
                name="taxaFixa"
                inputMode="decimal"
                placeholder="0,00"
                value={taxaFixa}
                onChange={(e) => setTaxaFixa(e.target.value)}
              />
            </Field>
            <Field label="Imposto (%)">
              <Input
                name="imposto"
                inputMode="decimal"
                value={imposto}
                onChange={(e) => setImposto(e.target.value)}
              />
            </Field>
          </div>

          <Field label="Observações">
            <Textarea name="observacoes" rows={2} placeholder="opcional" />
          </Field>

          <PrazosVenda config={config} />

          <p className="text-xs text-zinc-500">
            Os padrões vêm das configurações. O valor usado aqui fica congelado
            nesta venda — mudar a configuração depois não mexe neste lucro.
          </p>
        </div>
      </details>

      {temResultado && (
        <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900/40 p-3 text-sm">
          <div className="flex items-baseline justify-between">
            <span className="text-zinc-400">Receita</span>
            <span className="tabular-nums text-zinc-200">
              {formatBRL(r.receitaCents)}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-zinc-400">
              Custo
              <span className="ml-1.5 text-xs text-zinc-600">
                {formatBRL(custoPorPecaCents)}/un
                {r.freteEmbalagemCents > 0 && " + embalagem"}
              </span>
            </span>
            <span className="tabular-nums text-zinc-200">
              − {formatBRL(r.custoTotalCents)}
            </span>
          </div>
          {retido > 0 && (
            <div className="flex items-baseline justify-between">
              <span className="text-zinc-400">Taxas e imposto</span>
              <span className="tabular-nums text-zinc-200">
                − {formatBRL(retido)}
              </span>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-zinc-800 pt-2">
            <span className="text-zinc-300">
              {r.lucroCents >= 0 ? "Lucro" : "Prejuízo"}
              <span className="ml-1.5 text-xs text-zinc-500">
                {formatNumero(r.margemPct, 1)}% de margem
              </span>
            </span>
            <span
              className={`text-lg font-semibold tabular-nums ${
                r.lucroCents >= 0 ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {formatBRL(r.lucroCents)}
            </span>
          </div>
        </div>
      )}

      <Button type="submit" disabled={pendente || !temResultado}>
        {pendente ? "Registrando..." : "Registrar venda"}
      </Button>
    </form>
  );
}
