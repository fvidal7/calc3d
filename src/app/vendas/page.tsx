import Link from "next/link";
import {
  alterarStatusVenda,
  definirPrazos,
  excluirVenda,
  marcarRecebido,
  registrarDevolucao,
} from "@/actions/vendas";
import { AcaoBotao } from "@/components/AcaoBotao";
import { AjustePrazos } from "@/components/AjustePrazos";
import { DevolucaoVenda } from "@/components/DevolucaoVenda";
import { FiltrosVendas } from "@/components/FiltrosVendas";
import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { prisma } from "@/lib/db";
import { lerFiltroVendas, queryVendas } from "@/lib/filtros";
import {
  dataParaInput,
  formatBRL,
  formatData,
  formatNumero,
} from "@/lib/money";
import { getCanaisUsados, getVendas } from "@/lib/queries";
import {
  contaReceita,
  labelStatusVenda,
  prejuizoDevolucao,
  proximoStatusVenda,
  situacaoEntrega,
  situacaoRecebimento,
  tomStatusVenda,
  vendaParaCalculo,
} from "@/lib/venda";

export const dynamic = "force-dynamic";

export default async function VendasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filtro = lerFiltroVendas(await searchParams);

  const [{ vendas, totais }, canais, projetos] = await Promise.all([
    getVendas(filtro),
    getCanaisUsados(),
    prisma.projeto.findMany({
      orderBy: { criadoEm: "desc" },
      select: { id: true, nome: true },
    }),
  ]);

  const temFiltro = Boolean(
    filtro.q ||
      filtro.status ||
      filtro.canal ||
      filtro.projeto ||
      filtro.entrega ||
      filtro.recebimento ||
      filtro.periodo !== "tudo",
  );

  return (
    <>
      <PageHeader
        titulo="Vendas"
        descricao={`${totais.pedidos} pedido(s) · ${totais.unidades} unidade(s) faturada(s)${
          temFiltro ? " no filtro atual" : ""
        }`}
        action={
          <Link href="/vendas/nova">
            <Button>Novo pedido</Button>
          </Link>
        }
      />

      <FiltrosVendas
        filtro={filtro}
        canais={canais}
        projetos={projetos}
        exportHref={`/api/export/vendas${queryVendas(filtro)}`}
      />

      {(totais.pedidosFaturados > 0 || totais.pedidosDevolvidos > 0) && (
        <Card
          className="mb-6"
          title="No filtro atual"
          action={
            totais.pedidosAReceber > 0 ? (
              <Badge
                tone={totais.pedidosAReceberVencidos > 0 ? "danger" : "warn"}
              >
                {formatBRL(totais.aReceberCents)} a receber em{" "}
                {totais.pedidosAReceber} pedido(s)
                {totais.pedidosAReceberVencidos > 0 &&
                  ` · ${formatBRL(totais.aReceberVencidoCents)} vencido`}
              </Badge>
            ) : undefined
          }
        >
          {/* Cancelado, devolvido e reservado ficam fora destes números: o
              pedido está na lista, mas orçamento que virou nada não pode
              inflar o faturamento. */}
          <dl
            className={`grid grid-cols-2 gap-4 text-sm sm:grid-cols-5 ${
              totais.pedidosFaturados === 0 ? "hidden" : ""
            }`}
          >
            <div>
              <dt className="text-xs text-zinc-500">Receita</dt>
              <dd className="tabular-nums text-zinc-200">
                {formatBRL(totais.receitaCents)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Taxas e imposto</dt>
              <dd className="tabular-nums text-zinc-200">
                − {formatBRL(totais.taxasCents + totais.impostoCents)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Custo do que saiu</dt>
              <dd className="tabular-nums text-zinc-200">
                − {formatBRL(totais.custoCents)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Você recebeu</dt>
              <dd className="tabular-nums text-zinc-200">
                {formatBRL(totais.recebeCents)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">
                {totais.lucroCents >= 0 ? "Lucro" : "Prejuízo"}
              </dt>
              <dd
                className={`text-lg font-semibold tabular-nums ${
                  totais.lucroCents >= 0 ? "text-emerald-400" : "text-red-400"
                }`}
              >
                {formatBRL(totais.lucroCents)}
                <span className="ml-1.5 text-xs font-normal text-zinc-500">
                  {formatNumero(totais.margemPct, 1)}%
                </span>
              </dd>
            </div>
          </dl>

          {/* Devolução não é faturamento negativo: ela sai da receita e o que
              custou entra aqui, à parte. Somar as duas coisas quebraria a
              identidade que o gráfico do painel empilha. */}
          {totais.pedidosDevolvidos > 0 && (
            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-zinc-800 pt-3 text-sm">
              <span className="text-zinc-400">
                Prejuízo com {totais.pedidosDevolvidos} devolução(ões)
                <span className="ml-1.5 text-xs text-zinc-600">
                  peça perdida, embalagem, taxa retida e frete de volta
                </span>
              </span>
              <span className="tabular-nums text-red-400">
                − {formatBRL(totais.prejuizoDevolucaoCents)}
                {totais.pedidosFaturados > 0 && (
                  <span className="ml-2 text-xs text-zinc-500">
                    resultado {formatBRL(totais.resultadoCents)}
                  </span>
                )}
              </span>
            </div>
          )}

          {totais.pedidos > totais.pedidosFaturados && (
            <p className="mt-3 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
              {totais.pedidos - totais.pedidosFaturados} pedido(s) do filtro não
              contam como faturamento (reservado, cancelado ou devolvido) e
              ficam fora destes números.
            </p>
          )}
        </Card>
      )}

      {vendas.length === 0 ? (
        <EmptyState
          titulo={temFiltro ? "Nenhum pedido neste filtro" : "Nenhuma venda ainda"}
          descricao={
            temFiltro
              ? "Nenhum pedido bate com o que você pediu. Limpe o filtro para ver todos."
              : "Registre um pedido quando a peça sair. O custo por unidade fica congelado no momento da venda, então o lucro não muda depois."
          }
          acao={
            <Link href="/vendas/nova">
              <Button>Novo pedido</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {vendas.map((v) => {
            const proximo = proximoStatusVenda(v.status);
            const conta = contaReceita(v.status);
            const entrada = vendaParaCalculo(v);
            const entrega = situacaoEntrega(v);
            const recebimento = situacaoRecebimento({
              status: v.status,
              recebido: v.dataRecebimento !== null,
              previsaoRecebimento: v.previsaoRecebimento,
            });
            const prejuizo = prejuizoDevolucao(entrada);

            return (
              <Card key={v.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-zinc-100">
                        {formatData(v.data)}
                      </span>
                      <Badge tone={tomStatusVenda(v.status)}>
                        {labelStatusVenda(v.status)}
                      </Badge>
                      {/* Os dois prazos do pedido: a peça e o dinheiro. */}
                      {entrega && (
                        <Badge tone={entrega.tom}>{entrega.label}</Badge>
                      )}
                      {recebimento && (
                        <Badge tone={recebimento.tom}>
                          {recebimento.label}
                        </Badge>
                      )}
                      {v.itens.length > 1 && (
                        <Badge>{v.itens.length} itens</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">
                      {v.canal || "sem canal"}
                      {v.comprador && ` · ${v.comprador}`}
                      {v.prazoEntrega &&
                        ` · entrega até ${formatData(v.prazoEntrega)}`}
                      {v.dataRecebimento
                        ? ` · recebido em ${formatData(v.dataRecebimento)}`
                        : conta &&
                          v.previsaoRecebimento &&
                          ` · cai em ${formatData(v.previsaoRecebimento)}`}
                    </p>
                  </div>

                  {/* Cancelada e devolvida ficam apagadas: os valores da linha
                      continuam ali para consulta, mas não entram em total
                      nenhum, e mostrá-los em verde faria parecer que
                      entraram. */}
                  <div className={`text-right ${conta ? "" : "opacity-50"}`}>
                    <div className="text-lg font-semibold tabular-nums text-zinc-100">
                      {formatBRL(v.calc.receitaCents)}
                    </div>
                    {conta ? (
                      <div
                        className={`text-xs tabular-nums ${
                          v.calc.lucroCents >= 0
                            ? "text-emerald-400"
                            : "text-red-400"
                        }`}
                      >
                        {v.calc.lucroCents >= 0 ? "+" : "−"}
                        {formatBRL(Math.abs(v.calc.lucroCents))} de{" "}
                        {v.calc.lucroCents >= 0 ? "lucro" : "prejuízo"} ·{" "}
                        {formatNumero(v.calc.margemPct, 1)}%
                      </div>
                    ) : prejuizo.totalCents > 0 ? (
                      // Devolvida: a receita sumiu, o gasto não. É o número
                      // que interessa depois de uma devolução.
                      <div className="text-xs tabular-nums text-red-400">
                        −{formatBRL(prejuizo.totalCents)} de prejuízo
                      </div>
                    ) : (
                      <div className="text-xs text-zinc-500">
                        não entra no faturamento
                      </div>
                    )}
                  </div>
                </div>

                {/* Uma linha por item, com a fatia do frete e das taxas já
                    rateada: é assim que o lucro por projeto fecha com o lucro
                    do pedido. */}
                <ul className="mt-4 divide-y divide-zinc-800 border-t border-zinc-800">
                  {v.itens.map((item, k) => {
                    const fatia = v.calc.itens[k];
                    const doFiltro =
                      filtro.projeto !== "" && item.projetoId === filtro.projeto;

                    return (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm"
                      >
                        <div className="min-w-0">
                          {/* O produto é o que o comprador levou, então ele vem
                              na frente; o projeto é o lote de onde saiu e vira
                              nota ao lado. Sem produto, o projeto assume. */}
                          {item.produto ? (
                            <Link
                              href={`/produtos/${item.produto.id}`}
                              className="text-zinc-200 hover:text-orange-400"
                            >
                              {item.produto.nome}
                            </Link>
                          ) : item.projeto ? (
                            <Link
                              href={`/projetos/${item.projeto.id}`}
                              className={`hover:text-orange-400 ${
                                doFiltro ? "text-orange-400" : "text-zinc-200"
                              }`}
                            >
                              {item.projeto.nome}
                            </Link>
                          ) : (
                            <span className="text-zinc-300">
                              {item.descricao}
                              {/* Dois nulos diferentes: o que nasceu sem
                                  projeto e o que perdeu o dele. */}
                              <span className="ml-1.5 text-xs text-zinc-600">
                                {item.avulso ? "(avulso)" : "(projeto apagado)"}
                              </span>
                            </span>
                          )}
                          {item.produto && item.projeto && (
                            <Link
                              href={`/projetos/${item.projeto.id}`}
                              className={`ml-1.5 text-xs hover:text-orange-400 ${
                                doFiltro ? "text-orange-400" : "text-zinc-600"
                              }`}
                            >
                              (lote: {item.projeto.nome})
                            </Link>
                          )}
                          <span className="ml-2 text-xs text-zinc-500">
                            {item.quantidade} un. ×{" "}
                            {formatBRL(item.precoUnitarioCents)}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-3 tabular-nums">
                          <span className="text-zinc-300">
                            {formatBRL(fatia.totalCents)}
                          </span>
                          {conta && (
                            <span
                              className={`text-xs ${
                                fatia.lucroCents >= 0
                                  ? "text-emerald-500"
                                  : "text-red-400"
                              }`}
                            >
                              {formatBRL(fatia.lucroCents)}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-zinc-800 pt-3 text-xs sm:grid-cols-6">
                  <div>
                    <dt className="text-zinc-500">Produtos</dt>
                    <dd className="tabular-nums text-zinc-300">
                      {formatBRL(v.calc.produtosCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Desconto</dt>
                    <dd className="tabular-nums text-zinc-300">
                      {formatBRL(v.calc.descontoCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Frete cobrado</dt>
                    <dd className="tabular-nums text-zinc-300">
                      {formatBRL(v.calc.freteCobradoCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">
                      Taxas
                      {v.taxaPlataformaPctSnap > 0 &&
                        ` (${formatNumero(v.taxaPlataformaPctSnap, 1)}%)`}
                    </dt>
                    <dd className="tabular-nums text-zinc-300">
                      {formatBRL(v.calc.taxasCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">
                      Imposto
                      {v.impostoPctSnap > 0 &&
                        ` (${formatNumero(v.impostoPctSnap, 1)}%)`}
                    </dt>
                    <dd className="tabular-nums text-zinc-300">
                      {formatBRL(v.calc.impostoCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Custo + embalagem</dt>
                    <dd className="tabular-nums text-zinc-300">
                      {formatBRL(v.calc.custoTotalCents)}
                    </dd>
                  </div>
                </dl>

                {v.observacoes && (
                  <p className="mt-3 max-w-prose border-t border-zinc-800 pt-3 text-xs text-zinc-500">
                    {v.observacoes}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-zinc-800 pt-3">
                  {proximo && (
                    <AcaoBotao
                      acao={alterarStatusVenda.bind(null, v.id, proximo.status)}
                    >
                      {proximo.label}
                    </AcaoBotao>
                  )}
                  {conta && (
                    <AcaoBotao acao={marcarRecebido.bind(null, v.id)}>
                      {v.dataRecebimento === null
                        ? "Recebi"
                        : "Desmarcar recebido"}
                    </AcaoBotao>
                  )}
                  {v.status !== "cancelado" && v.status !== "devolvido" && (
                    <AcaoBotao
                      acao={alterarStatusVenda.bind(null, v.id, "cancelado")}
                      confirmar="Cancelar este pedido? As unidades voltam para o estoque."
                    >
                      Cancelar
                    </AcaoBotao>
                  )}
                  <AcaoBotao
                    acao={excluirVenda.bind(null, v.id)}
                    variant="danger"
                    confirmar="Excluir o registro deste pedido? Para manter o histórico, prefira cancelar."
                  >
                    Excluir
                  </AcaoBotao>
                </div>

                <AjustePrazos
                  acao={definirPrazos.bind(null, v.id)}
                  prazoEntrega={
                    v.prazoEntrega ? dataParaInput(v.prazoEntrega) : ""
                  }
                  previsaoRecebimento={
                    v.previsaoRecebimento
                      ? dataParaInput(v.previsaoRecebimento)
                      : ""
                  }
                  mostrarRecebimento={conta && v.dataRecebimento === null}
                />

                {/* Devolver só faz sentido no que saiu: pedido reservado nunca
                    chegou ao comprador, e cancelado não chegou a ser venda. */}
                {v.status !== "reservado" && v.status !== "cancelado" && (
                  <DevolucaoVenda
                    acao={registrarDevolucao.bind(null, v.id)}
                    venda={entrada}
                    inicial={{
                      devolvida: v.status === "devolvido",
                      pecaVoltouEstoque: v.pecaVoltouEstoque,
                      taxaEstornada: v.taxaEstornada,
                      custoDevolucaoCents: v.custoDevolucaoCents,
                    }}
                  />
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
