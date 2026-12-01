"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/lib/actionState";
import {
  ARREDONDAMENTOS,
  MODOS_PRECO,
  calcularPreco,
  margemDeMarkup,
  markupDeMargem,
  type Arredondamento,
  type ModoPreco,
} from "@/lib/preco";
import {
  centsToInput,
  formatBRL,
  formatNumero,
  parseCents,
  parseDecimal,
} from "@/lib/money";
import { Button, Field, Input, Select, inputCls } from "./ui";

export type ConfigPreco = {
  margemPadraoPct: number;
  taxaPlataformaPct: number;
  taxaFixaVendaCents: number;
  custoEmbalagemCents: number;
  arredondarPreco: string;
  impostoPct: number;
};

/**
 * Painel de preço: quanto COBRAR por uma unidade.
 *
 * Serve ao projeto e ao produto — a conta é a mesma, muda só quem guarda o
 * número no fim. Por isso quem grava chega por prop, já vinculado ao id lá no
 * servidor (`definirPrecoTabela.bind(null, id)`), e não por um import fixo.
 *
 * Os padrões vêm das configurações e podem ser mexidos aqui sem gravar nada —
 * é uma simulação. O que se grava é só o preço de TABELA, que serve de sugestão
 * na hora de registrar uma venda de verdade.
 *
 * O painel não registra venda de propósito: a mesma peça pode sair por um preço
 * no marketplace e outro na mão, e cada saída tem sua data, seu canal e suas
 * taxas. Isso é assunto do formulário de venda.
 */
export function Precificacao({
  salvar,
  custoTotalCents,
  precoTabelaCents,
  config,
  semCusto,
}: {
  /** Server action já vinculada ao projeto ou ao produto. */
  salvar: (precoCents: number | null) => Promise<ActionState>;
  /** Custo por UNIDADE quando se produziu mais de uma peça. */
  custoTotalCents: number;
  precoTabelaCents: number | null;
  config: ConfigPreco;
  /** O que dizer quando ainda não há custo nenhum de onde partir. */
  semCusto?: string;
}) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  const [modo, setModo] = useState<ModoPreco>(
    precoTabelaCents !== null ? "preco" : "markup",
  );
  const [markup, setMarkup] = useState(
    String(config.margemPadraoPct || 40).replace(".", ","),
  );
  const [margem, setMargem] = useState(
    formatNumero(margemDeMarkup(config.margemPadraoPct || 40), 1),
  );
  const [precoDigitado, setPrecoDigitado] = useState(
    centsToInput(precoTabelaCents),
  );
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
  const [arredondar, setArredondar] = useState<Arredondamento>(
    (ARREDONDAMENTOS.find((a) => a.valor === config.arredondarPreco)?.valor ??
      "nenhum") as Arredondamento,
  );

  const r = calcularPreco({
    custoCents: custoTotalCents,
    embalagemCents: parseCents(embalagem),
    taxaPlataformaPct: parseDecimal(taxaPct),
    taxaFixaVendaCents: parseCents(taxaFixa),
    impostoPct: parseDecimal(imposto),
    modo,
    margemPct: parseDecimal(margem),
    markupPct: parseDecimal(markup),
    precoCents: parseCents(precoDigitado),
    arredondar,
  });

  const retido = r.taxasCents + r.impostoCents;
  const comTaxa = retido > 0;
  const salvavel = r.precoCents > 0 && r.precoCents !== precoTabelaCents;

  function gravar(cents: number | null) {
    setErro(null);
    iniciar(async () => {
      const resposta = await salvar(cents);
      if (resposta?.erro) setErro(resposta.erro);
    });
  }

  if (custoTotalCents === 0 && precoTabelaCents === null) {
    return (
      <p className="text-sm text-zinc-500">
        {semCusto ??
          "Sem custo lançado ainda. Vincule uma impressão ao projeto e o preço aparece aqui, já descontando taxas e embalagem."}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <Field label="Como chegar no preço">
        <Select
          value={modo}
          onChange={(e) => {
            const novo = e.target.value as ModoPreco;
            // Ao trocar de modo, leva o número equivalente: quem estava em 40%
            // de markup vê 28,6% de margem, que é a mesma venda.
            if (novo === "margem" && modo === "markup") {
              setMargem(formatNumero(margemDeMarkup(parseDecimal(markup)), 1));
            }
            if (novo === "markup" && modo === "margem") {
              setMarkup(formatNumero(markupDeMargem(parseDecimal(margem)), 1));
            }
            if (novo === "preco" && r.precoCents > 0) {
              setPrecoDigitado(centsToInput(r.precoCents));
            }
            setModo(novo);
          }}
        >
          {MODOS_PRECO.map((m) => (
            <option key={m.valor} value={m.valor}>
              {m.label}
            </option>
          ))}
        </Select>
      </Field>

      {modo === "margem" && (
        <Field
          label="Margem desejada (% do preço)"
          hint={`Equivale a somar ${formatNumero(markupDeMargem(parseDecimal(margem)), 1)}% sobre o custo.`}
        >
          <Input
            inputMode="decimal"
            value={margem}
            onChange={(e) => setMargem(e.target.value)}
          />
        </Field>
      )}

      {modo === "markup" && (
        <Field
          label="Markup (% sobre o custo)"
          hint={`"Custo + ${formatNumero(parseDecimal(markup), 0)}%" deixa ${formatNumero(margemDeMarkup(parseDecimal(markup)), 1)}% de margem${comTaxa ? " antes das taxas" : ""}.`}
        >
          <Input
            inputMode="decimal"
            value={markup}
            onChange={(e) => setMarkup(e.target.value)}
          />
        </Field>
      )}

      {modo === "preco" && (
        <Field label="Preço de venda (R$)" hint="O valor que você vai cobrar.">
          <Input
            inputMode="decimal"
            placeholder="0,00"
            value={precoDigitado}
            onChange={(e) => setPrecoDigitado(e.target.value)}
          />
        </Field>
      )}

      <details className="rounded-lg border border-zinc-800 bg-zinc-900/40">
        <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-zinc-400">
          Taxas, imposto e embalagem
          {comTaxa && (
            <span className="ml-1.5 text-zinc-600">
              −{formatBRL(retido)} nesta venda
            </span>
          )}
        </summary>

        <div className="space-y-3 border-t border-zinc-800 p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Taxa da plataforma (%)">
              <Input
                inputMode="decimal"
                value={taxaPct}
                onChange={(e) => setTaxaPct(e.target.value)}
              />
            </Field>
            <Field label="Taxa fixa por venda (R$)">
              <Input
                inputMode="decimal"
                placeholder="0,00"
                value={taxaFixa}
                onChange={(e) => setTaxaFixa(e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Imposto sobre a receita (%)"
            hint="MEI ou Simples. Sai do preço, igual à taxa da plataforma."
          >
            <Input
              inputMode="decimal"
              value={imposto}
              onChange={(e) => setImposto(e.target.value)}
            />
          </Field>

          <Field
            label="Embalagem e envio (R$)"
            hint="Caixa, plástico, etiqueta e frete que saem do seu bolso."
          >
            <Input
              inputMode="decimal"
              placeholder="0,00"
              value={embalagem}
              onChange={(e) => setEmbalagem(e.target.value)}
            />
          </Field>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-zinc-400">
              Arredondar o preço
            </span>
            <select
              value={arredondar}
              onChange={(e) => setArredondar(e.target.value as Arredondamento)}
              className={inputCls}
            >
              {ARREDONDAMENTOS.map((a) => (
                <option key={a.valor} value={a.valor}>
                  {a.label}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-zinc-500">
              Sempre para cima — arredondar para baixo é dar desconto sem querer.
            </span>
          </label>

          <p className="border-t border-zinc-800 pt-2 text-xs text-zinc-500">
            Os valores vêm das configurações. Mudar aqui vale só para esta
            simulação.
          </p>
        </div>
      </details>

      {!r.possivel ? (
        <p className="rounded-md border border-amber-900 bg-amber-950 px-3 py-2 text-sm text-amber-300">
          Margem de {formatNumero(parseDecimal(margem), 1)}% mais taxa de{" "}
          {formatNumero(parseDecimal(taxaPct), 1)}% passa de 100% do preço:
          nenhum valor fecha essa conta.
        </p>
      ) : (
        <div className="space-y-2.5 rounded-lg border border-zinc-800 bg-zinc-900/40 p-4 text-sm">
          <div className="flex items-baseline justify-between">
            <span className="text-zinc-300">Preço por unidade</span>
            <span className="text-2xl font-semibold tabular-nums text-orange-400">
              {formatBRL(r.precoCents)}
            </span>
          </div>

          <Linha rotulo="Taxas da venda" valor={-r.taxasCents} />
          {r.impostoCents > 0 && (
            <Linha rotulo="Imposto" valor={-r.impostoCents} />
          )}
          <Linha rotulo="Você recebe" valor={r.recebeCents} />
          <Linha
            rotulo="Custo"
            detalhe={
              r.custoBaseCents !== custoTotalCents ? "com embalagem" : undefined
            }
            valor={-r.custoBaseCents}
          />

          <div className="!mt-3 flex items-baseline justify-between border-t border-zinc-800 pt-3">
            <span className="text-zinc-300">
              {r.lucroCents >= 0 ? "Lucro" : "Prejuízo"}
            </span>
            <span
              className={`text-lg font-semibold tabular-nums ${
                r.lucroCents >= 0 ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {formatBRL(r.lucroCents)}
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-3 pt-1 text-xs">
            <div>
              <dt className="text-zinc-500">Margem real</dt>
              <dd
                className={`tabular-nums ${
                  r.margemRealPct >= 0 ? "text-emerald-400" : "text-red-400"
                }`}
              >
                {formatNumero(r.margemRealPct, 1)}%
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">Sobre o custo</dt>
              <dd className="tabular-nums text-zinc-300">
                +{formatNumero(r.markupEfetivoPct, 1)}%
              </dd>
            </div>
          </dl>

          <p className="border-t border-zinc-800 pt-2 text-xs text-zinc-500">
            Abaixo de{" "}
            <strong className="tabular-nums text-zinc-400">
              {formatBRL(r.precoMinimoCents)}
            </strong>{" "}
            a venda dá prejuízo.
          </p>
        </div>
      )}

      {erro && (
        <p className="rounded-md border border-red-900 bg-red-950 px-3 py-2 text-sm text-red-300">
          {erro}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          disabled={pendente || !salvavel}
          onClick={() => gravar(r.precoCents)}
        >
          {pendente
            ? "Salvando..."
            : precoTabelaCents === null
              ? "Salvar como preço de tabela"
              : "Atualizar preço de tabela"}
        </Button>

        {precoTabelaCents !== null && (
          <Button
            type="button"
            variant="ghost"
            disabled={pendente}
            onClick={() => gravar(null)}
          >
            Limpar
          </Button>
        )}
      </div>

      <p className="text-xs text-zinc-500">
        {precoTabelaCents !== null
          ? `Preço de tabela: ${formatBRL(precoTabelaCents)}. `
          : ""}
        Isto é o preço de catálogo, não uma venda. Para registrar que a peça saiu,
        use o card de vendas.
      </p>
    </div>
  );
}

function Linha({
  rotulo,
  detalhe,
  valor,
}: {
  rotulo: string;
  detalhe?: string;
  valor: number;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-zinc-400">
        {rotulo}
        {detalhe && <span className="ml-1.5 text-xs text-zinc-600">{detalhe}</span>}
      </span>
      <span className="tabular-nums text-zinc-200">
        {/* `valor === 0` também pega o -0 de "menos nada", que o Intl
            formataria como "-R$ 0,00". */}
        {valor < 0 ? `− ${formatBRL(Math.abs(valor))}` : formatBRL(valor || 0)}
      </span>
    </div>
  );
}
