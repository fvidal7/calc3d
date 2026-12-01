"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { criarVenda } from "@/actions/vendas";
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
import type { ConfigVenda } from "./VendaForm";

export type ItemParaPedido = {
  /** `produto:<id>` ou `projeto:<id>` — vai e volta como valor do <option>. */
  valor: string;
  tipo: "produto" | "projeto";
  id: string;
  nome: string;
  /** O que será congelado na linha ao gravar. */
  custoPorPecaCents: number;
  precoTabelaCents: number | null;
  disponivel: number;
};

type Linha = {
  /** Chave de render: o índice mudaria ao remover uma linha do meio. */
  chave: number;
  /** Vazio = item avulso: revenda, brinde, peça que não saiu do catálogo. */
  alvo: string;
  quantidade: string;
  preco: string;
  /** Só do avulso: sem produto nem projeto, nome e custo são digitados aqui. */
  descricao: string;
  custo: string;
};

/** O valor do <option> que dispensa catálogo e projeto. */
const AVULSO = "";

/**
 * Um pedido com várias linhas, possivelmente de itens diferentes.
 *
 * É o formulário que a tabela achatada não permitiria: frete, desconto e taxas
 * são do PEDIDO e ficam no cabeçalho; item, quantidade e preço são da PEÇA e
 * ficam na linha. O painel de baixo mostra o rateio de cada valor do cabeçalho
 * entre as linhas, com as mesmas funções que a server action usa para gravar.
 *
 * A linha aponta para um PRODUTO do catálogo ou para um projeto solto — quem
 * decide qual dos dois é o `valor` que veio do servidor, com prefixo, porque um
 * id solto não diria de qual das duas origens ele é.
 */
export function PedidoForm({
  itens: disponiveis,
  canais,
  config,
  alvoInicial,
}: {
  itens: ItemParaPedido[];
  canais: string[];
  config: ConfigVenda;
  /** `produto:<id>` ou `projeto:<id>` vindo da URL. */
  alvoInicial?: string;
}) {
  const [state, formAction, pendente] = useActionState(
    criarVenda,
    ESTADO_INICIAL,
  );

  const porValor = new Map(disponiveis.map((i) => [i.valor, i]));
  const catalogo = disponiveis.filter((i) => i.tipo === "produto");
  const soltos = disponiveis.filter((i) => i.tipo === "projeto");
  // Sem nada cadastrado o pedido começa avulso — dá para vender revenda e
  // brinde sem ter de inventar um produto só para abrir a tela.
  const primeiro =
    (alvoInicial && porValor.has(alvoInicial)
      ? alvoInicial
      : disponiveis[0]?.valor) ?? AVULSO;

  const novaLinha = (chave: number, alvo = primeiro): Linha => ({
    chave,
    alvo,
    quantidade: "1",
    preco: centsToInput(porValor.get(alvo)?.precoTabelaCents ?? null),
    descricao: "",
    custo: "",
  });

  const proximaChave = useRef(1);
  const [linhas, setLinhas] = useState<Linha[]>([novaLinha(0)]);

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

  // Depois de gravar, o formulário volta ao estado de "próximo pedido": as
  // taxas ficam (são do canal), os itens e os valores do pedido não.
  useEffect(() => {
    if (state?.ok) {
      proximaChave.current += 1;
      setLinhas([novaLinha(proximaChave.current)]);
      setDesconto("");
      setFreteCobrado("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  function alterar(
    chave: number,
    campo: "quantidade" | "preco" | "descricao" | "custo",
    valor: string,
  ) {
    setLinhas((ls) =>
      ls.map((l) => (l.chave === chave ? { ...l, [campo]: valor } : l)),
    );
  }

  /**
   * Trocar o item puxa o preço de tabela dele — mas só se o campo estiver vazio
   * ou ainda com a tabela do item anterior. Preço digitado à mão é do usuário e
   * não se apaga sozinho.
   */
  function trocarAlvo(chave: number, novoAlvo: string) {
    setLinhas((ls) =>
      ls.map((l) => {
        if (l.chave !== chave) return l;
        const tabelaAnterior = centsToInput(
          porValor.get(l.alvo)?.precoTabelaCents ?? null,
        );
        const digitado = l.preco !== "" && l.preco !== tabelaAnterior;
        return {
          ...l,
          alvo: novoAlvo,
          preco: digitado
            ? l.preco
            : centsToInput(porValor.get(novoAlvo)?.precoTabelaCents ?? null),
        };
      }),
    );
  }

  function adicionar() {
    proximaChave.current += 1;
    // Sugere um item que ainda não está no pedido: repetir a mesma peça em duas
    // linhas é possível, mas quase nunca é o que se quer.
    const usados = new Set(linhas.map((l) => l.alvo));
    const sugestao =
      disponiveis.find((i) => !usados.has(i.valor))?.valor ?? AVULSO;
    setLinhas((ls) => [...ls, novaLinha(proximaChave.current, sugestao)]);
  }

  const itens = linhas.map((l) => {
    const item = porValor.get(l.alvo);
    const quantidade = Math.max(0, Math.floor(parseDecimal(l.quantidade)));
    return {
      linha: l,
      item,
      /** Sem catálogo nem projeto, o custo é o digitado: não há de onde relê-lo. */
      avulso: l.alvo === AVULSO,
      quantidade,
      precoUnitarioCents: parseCents(l.preco),
      custoPorPecaCents: item?.custoPorPecaCents ?? parseCents(l.custo),
    };
  });

  const r = calcularVenda({
    itens: itens.map((i) => ({
      projetoId: i.item?.tipo === "projeto" ? i.item.id : null,
      produtoId: i.item?.tipo === "produto" ? i.item.id : null,
      quantidade: i.quantidade,
      precoUnitarioCents: i.precoUnitarioCents,
      custoCents: custoItemCents(i.quantidade, i.custoPorPecaCents / 100),
    })),
    descontoCents: parseCents(desconto),
    freteCobradoCents: parseCents(freteCobrado),
    freteEmbalagemCents: parseCents(embalagem),
    taxaPlataformaPct: parseDecimal(taxaPct),
    taxaFixaCents: parseCents(taxaFixa),
    impostoPct: parseDecimal(imposto),
  });

  const valido = itens.every(
    (i) =>
      i.quantidade > 0 &&
      i.precoUnitarioCents > 0 &&
      (!i.avulso || i.linha.descricao.trim() !== ""),
  );
  const temResultado = valido && r.produtosCents > 0;
  const retido = r.taxasCents + r.impostoCents;

  return (
    <form action={formAction} className="space-y-4">
      <Alerta state={state} sucesso="Pedido registrado." />
      {state?.ok && (
        <p className="text-xs text-zinc-500">
          <Link href="/vendas" className="text-orange-400 hover:underline">
            Ver na lista de vendas →
          </Link>
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Data">
          <Input type="date" name="data" defaultValue={dataParaInput(new Date())} />
        </Field>
        <Field label="Canal" hint="Onde a peça saiu.">
          <Input
            name="canal"
            list="canais-pedido"
            placeholder="Mercado Livre, mão..."
            defaultValue={canais[0] ?? ""}
          />
          <datalist id="canais-pedido">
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

      <div className="rounded-lg border border-zinc-800">
        <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-2">
          <span className="text-xs font-medium text-zinc-400">
            Itens do pedido ({linhas.length})
          </span>
          <Button
            type="button"
            variant="ghost"
            className="px-2.5 py-1 text-xs"
            onClick={adicionar}
          >
            + Adicionar item
          </Button>
        </div>

        <ul className="divide-y divide-zinc-800">
          {itens.map((i, k) => {
            const excedeu =
              i.item !== undefined && i.quantidade > i.item.disponivel;
            const fatia = r.itens[k];

            return (
              <li key={i.linha.chave} className="space-y-2 p-3">
                <div className="grid gap-3 sm:grid-cols-[1fr_100px_140px_auto] sm:items-end">
                  <Field label="Item">
                    <Select
                      name="itemAlvo"
                      value={i.linha.alvo}
                      onChange={(e) => trocarAlvo(i.linha.chave, e.target.value)}
                    >
                      {/* Os dois grupos ficam separados porque respondem coisas
                          diferentes: o produto é o catálogo (custo médio dos
                          lotes, uma prateleira só), o projeto solto é quem
                          ainda não entrou nele. Ordem de produção não aparece:
                          quem a representa aqui é o produto dela. */}
                      {catalogo.length > 0 && (
                        <optgroup label="Produtos">
                          {catalogo.map((p) => (
                            <option key={p.valor} value={p.valor}>
                              {p.nome}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {soltos.length > 0 && (
                        <optgroup label="Projetos sem produto">
                          {soltos.map((p) => (
                            <option key={p.valor} value={p.valor}>
                              {p.nome}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {/* Nem tudo que sai pela porta veio do catálogo: revenda,
                          brinde, uma peça de terceiro no mesmo frete. */}
                      <option value={AVULSO}>Item avulso</option>
                    </Select>
                  </Field>

                  <Field
                    label="Unidades"
                    hint={
                      excedeu
                        ? `Só ${formatNumero(Math.max(0, i.item!.disponivel))} pronta(s)`
                        : undefined
                    }
                  >
                    <Input
                      name="itemQuantidade"
                      inputMode="numeric"
                      value={i.linha.quantidade}
                      onChange={(e) =>
                        alterar(i.linha.chave, "quantidade", e.target.value)
                      }
                    />
                  </Field>

                  <Field
                    label="Preço por unidade"
                    hint={
                      i.item?.precoTabelaCents != null &&
                      i.precoUnitarioCents !== i.item.precoTabelaCents
                        ? `Tabela: ${formatBRL(i.item.precoTabelaCents)}`
                        : undefined
                    }
                  >
                    <Input
                      name="itemPreco"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={i.linha.preco}
                      onChange={(e) =>
                        alterar(i.linha.chave, "preco", e.target.value)
                      }
                    />
                  </Field>

                  {linhas.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="px-2.5 py-2 text-xs"
                      onClick={() =>
                        setLinhas((ls) =>
                          ls.filter((l) => l.chave !== i.linha.chave),
                        )
                      }
                    >
                      Remover
                    </Button>
                  )}
                </div>

                {/* O avulso digita o que o catálogo forneceria. Os dois campos
                    existem em TODA linha (escondidos quando há item) porque o
                    FormData casa as listas por posição: uma linha a menos em
                    `itemDescricao` desalinharia o pedido inteiro. */}
                {i.avulso ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      label="O que é"
                      hint="Fica congelado no histórico — é o nome que a venda leva."
                    >
                      <Input
                        name="itemDescricao"
                        placeholder="Chaveiro revendido, embalagem extra..."
                        value={i.linha.descricao}
                        onChange={(e) =>
                          alterar(i.linha.chave, "descricao", e.target.value)
                        }
                      />
                    </Field>
                    <Field
                      label="Custo por unidade (R$)"
                      hint="Quanto ESTE item lhe custou. Fora do catálogo, não há de onde ler."
                    >
                      <Input
                        name="itemCusto"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={i.linha.custo}
                        onChange={(e) =>
                          alterar(i.linha.chave, "custo", e.target.value)
                        }
                      />
                    </Field>
                  </div>
                ) : (
                  <>
                    <input type="hidden" name="itemDescricao" value="" />
                    <input type="hidden" name="itemCusto" value="" />
                  </>
                )}

                {/* A fatia desta linha no pedido: o frete e a taxa do
                    cabeçalho já rateados, que é como o lucro por projeto
                    aparece depois no painel. */}
                {i.quantidade > 0 && i.precoUnitarioCents > 0 && (
                  <p className="text-xs text-zinc-500">
                    {formatBRL(fatia.totalCents)} ·{" "}
                    <span className="text-zinc-600">
                      custo {formatBRL(i.custoPorPecaCents)}/un
                    </span>{" "}
                    ·{" "}
                    <span
                      className={
                        fatia.lucroCents >= 0
                          ? "text-emerald-500"
                          : "text-red-400"
                      }
                    >
                      {formatBRL(fatia.lucroCents)} de{" "}
                      {fatia.lucroCents >= 0 ? "lucro" : "prejuízo"}
                    </span>
                    {linhas.length > 1 && " nesta linha"}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <details className="rounded-lg border border-zinc-800 bg-zinc-900/40">
        <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-zinc-400">
          Frete, desconto, taxas e prazos do pedido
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
              hint="O que VOCÊ pagou. É custo — um frete só para o pedido inteiro."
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
            neste pedido — mudar a configuração depois não mexe neste lucro.
          </p>
        </div>
      </details>

      {temResultado && (
        <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900/40 p-3 text-sm">
          <div className="flex items-baseline justify-between">
            <span className="text-zinc-400">
              Receita
              <span className="ml-1.5 text-xs text-zinc-600">
                {r.unidades} un. em {linhas.length} item(ns)
              </span>
            </span>
            <span className="tabular-nums text-zinc-200">
              {formatBRL(r.receitaCents)}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-zinc-400">
              Custo
              {r.freteEmbalagemCents > 0 && (
                <span className="ml-1.5 text-xs text-zinc-600">
                  + embalagem
                </span>
              )}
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
        {pendente ? "Registrando..." : "Registrar pedido"}
      </Button>
    </form>
  );
}
