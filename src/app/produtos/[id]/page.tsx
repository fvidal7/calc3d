import Link from "next/link";
import { notFound } from "next/navigation";
import {
  definirPrecoTabelaProduto,
  desvincularProjeto,
  excluirProduto,
} from "@/actions/produtos";
import {
  alterarStatusVenda,
  excluirVenda,
  marcarRecebido,
} from "@/actions/vendas";
import { AcaoBotao } from "@/components/AcaoBotao";
import { FotoUpload } from "@/components/FotoUpload";
import { Precificacao } from "@/components/Precificacao";
import { ProdutoEditor } from "@/components/ProdutoEditor";
import { VincularProjetoProduto } from "@/components/VincularProjetoProduto";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { formatBRL, formatData, formatNumero } from "@/lib/money";
import { itemDoProduto } from "@/lib/produto";
import { getProduto } from "@/lib/queries";
import {
  contaReceita,
  labelStatusVenda,
  proximoStatusVenda,
  situacaoEntrega,
  situacaoRecebimento,
  tomStatusVenda,
} from "@/lib/venda";

export const dynamic = "force-dynamic";

export default async function ProdutoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const dados = await getProduto(id);
  if (!dados) notFound();

  const {
    ordens,
    escopo,
    custo: c,
    // O resumo somado das vendas; `pedidos` é a lista deles, um a um.
    vendas: resumoVendas,
    pedidos,
    estoque,
    config,
    soltos,
  } = dados;

  return (
    <>
      <PageHeader
        titulo={dados.nome}
        descricao={
          c.ordens === 0
            ? "Nenhuma ordem de produção ainda — ligue um projeto para o custo aparecer."
            : `${c.ordens} ordem(ns) de produção · ${c.pecasProduzidas} peça(s) produzida(s)`
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/produtos">
              <Button variant="ghost">← Produtos</Button>
            </Link>
            {/* Vender pelo catálogo: a linha do pedido aponta para o produto e
                não escolhe lote — o custo é a média das ordens. */}
            <Link href={`/vendas/nova?produto=${dados.id}`}>
              <Button>Vender</Button>
            </Link>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card
            title="Custo e estoque"
            action={
              dados.ativo ? (
                <Badge tone="good">à venda</Badge>
              ) : (
                <Badge tone="warn">descontinuado</Badge>
              )
            }
          >
            <div className="flex items-baseline justify-between">
              <span className="text-zinc-300">Custo por unidade</span>
              <span className="text-2xl font-semibold tabular-nums text-orange-400">
                {c.pecasProduzidas > 0
                  ? formatBRL(c.custoPorPecaCents)
                  : "—"}
              </span>
            </div>

            {/* A média ponderada é a decisão da fase 6, e ela merece ser dita
                em voz alta: não é a média das médias dos lotes. */}
            {c.ordensComPeca > 1 && (
              <p className="mt-2 text-xs text-zinc-500">
                Média ponderada de {c.ordensComPeca} lotes:{" "}
                {formatBRL(c.custoTotalCents)} ÷ {c.pecasProduzidas} peças.
                {c.custoPorPecaMinCents !== c.custoPorPecaMaxCents && (
                  <>
                    {" "}
                    O lote mais barato saiu a{" "}
                    {formatBRL(c.custoPorPecaMinCents)} e o mais caro a{" "}
                    {formatBRL(c.custoPorPecaMaxCents)} por peça.
                  </>
                )}
              </p>
            )}

            {c.ordens > c.ordensComPeca && (
              <p className="mt-2 text-xs text-amber-400">
                {c.ordens - c.ordensComPeca} ordem(ns) não entregaram peça
                nenhuma — o custo delas continua na conta, porque o filamento
                queimou igual, e é isso que empurra a média para cima.
              </p>
            )}

            <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-zinc-800 pt-4 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-zinc-500">Produzidas</dt>
                <dd className="tabular-nums text-zinc-200">
                  {estoque.produzidas}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Ocupadas por vendas</dt>
                <dd className="tabular-nums text-zinc-200">
                  {estoque.vendidas}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Em estoque</dt>
                <dd
                  className={`tabular-nums ${
                    estoque.disponivel > 0 ? "text-zinc-100" : "text-zinc-500"
                  }`}
                >
                  {estoque.disponivel}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Investido</dt>
                <dd className="tabular-nums text-zinc-200">
                  {formatBRL(c.custoTotalCents)}
                </dd>
              </div>
            </dl>

            {estoque.inconsistente && (
              <p className="mt-4 rounded-md border border-amber-900 bg-amber-950 px-3 py-2 text-xs text-amber-300">
                Vendidas {estoque.vendidas} unidades, mas as ordens de produção
                entregaram só {estoque.produzidas}. Ou falta lançar uma
                impressão, ou a contagem de peças de alguma delas está baixa.
              </p>
            )}

            {resumoVendas.unidadesFaturadas > 0 && (
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-800 pt-4 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-zinc-500">Receita</dt>
                  <dd className="tabular-nums text-zinc-300">
                    {formatBRL(resumoVendas.receitaCents)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Você recebeu</dt>
                  <dd className="tabular-nums text-zinc-300">
                    {formatBRL(resumoVendas.recebeCents)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Lucro realizado</dt>
                  <dd
                    className={`tabular-nums ${
                      resumoVendas.lucroCents >= 0
                        ? "text-emerald-400"
                        : "text-red-400"
                    }`}
                  >
                    {formatBRL(resumoVendas.lucroCents)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Margem líquida</dt>
                  <dd
                    className={`tabular-nums ${
                      resumoVendas.margemPct >= 0
                        ? "text-emerald-400"
                        : "text-red-400"
                    }`}
                  >
                    {formatNumero(resumoVendas.margemPct, 1)}%
                  </dd>
                </div>
              </dl>
            )}

            {resumoVendas.prejuizoDevolucaoCents > 0 && (
              <p className="mt-4 rounded-md border border-red-900 bg-red-950/50 px-3 py-2 text-xs text-red-300">
                As devoluções deste produto custaram{" "}
                {formatBRL(resumoVendas.prejuizoDevolucaoCents)} em peça
                perdida, embalagem, taxa retida e frete de volta — valor fora
                dos números acima porque devolução não fatura.
              </p>
            )}
          </Card>

          <Card title={`Ordens de produção (${ordens.length})`}>
            {ordens.length === 0 ? (
              <p className="mb-4 text-sm text-zinc-500">
                Nenhum projeto ligado a este produto. Enquanto não houver um, o
                produto não tem custo nem estoque — é só uma linha de catálogo.
              </p>
            ) : (
              <ul className="mb-5 divide-y divide-zinc-800">
                {ordens.map((o) => (
                  <li
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/projetos/${o.id}`}
                          className="text-sm text-zinc-200 hover:text-orange-400"
                        >
                          {o.nome}
                        </Link>
                        {o.status === "concluido" ? (
                          <Badge tone="good">concluído</Badge>
                        ) : (
                          <Badge>em andamento</Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {formatData(o.dataInicio)} · {o._count.impressoes}{" "}
                        impressão(ões) · {o.resumo.pecasProduzidas} peça(s)
                        {o.resumo.pecasProduzidas > 0 &&
                          ` · ${formatBRL(o.resumo.custoPorPecaCents)}/un neste lote`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="tabular-nums text-sm text-zinc-300">
                        {formatBRL(o.resumo.custoTotalCents)}
                      </span>
                      <AcaoBotao
                        acao={desvincularProjeto.bind(null, o.id)}
                        confirmar={`Tirar "${o.nome}" deste produto? O projeto volta a ser solto, com o custo e as vendas intactos.`}
                      >
                        Desvincular
                      </AcaoBotao>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-zinc-800 pt-4">
              <p className="mb-2 text-xs font-medium text-zinc-400">
                Puxar um projeto solto
              </p>
              <VincularProjetoProduto produtoId={dados.id} soltos={soltos} />
            </div>
          </Card>

          <Card
            title={`Vendas (${pedidos.length})`}
            action={
              pedidos.length > 0 && (
                <Link
                  href="/vendas"
                  className="text-xs text-orange-400 hover:underline"
                >
                  Ver todos os pedidos →
                </Link>
              )
            }
          >
            {pedidos.length === 0 ? (
              <p className="text-sm text-zinc-500">
                Nenhuma venda deste produto ainda. Use o botão <b>Vender</b> lá
                em cima: a linha do pedido aponta para o produto, sem escolher
                lote, e congela a média das ordens. Aqui aparecem somadas as
                vendas de todos os lotes.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-800">
                {pedidos.map((v) => {
                  const proximo = proximoStatusVenda(v.status);
                  const entrega = situacaoEntrega(v);
                  const recebimento = situacaoRecebimento({
                    status: v.status,
                    recebido: v.dataRecebimento !== null,
                    previsaoRecebimento: v.previsaoRecebimento,
                  });
                  const minha = v.itens.find((i) => itemDoProduto(i, escopo));

                  return (
                    <li key={v.id} className="py-3 first:pt-0">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm text-zinc-200">
                              {v.unidades} un. ·{" "}
                              {formatBRL(minha?.precoUnitarioCents ?? 0)}
                              /un
                            </span>
                            <Badge tone={tomStatusVenda(v.status)}>
                              {labelStatusVenda(v.status)}
                            </Badge>
                            {entrega && (
                              <Badge tone={entrega.tom}>{entrega.label}</Badge>
                            )}
                            {recebimento && (
                              <Badge tone={recebimento.tom}>
                                {recebimento.label}
                              </Badge>
                            )}
                            {v.compartilhado && (
                              <Badge>pedido com outros itens</Badge>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-zinc-500">
                            {formatData(v.data)}
                            {v.canal && ` · ${v.canal}`}
                            {v.comprador && ` · ${v.comprador}`}
                          </p>
                        </div>

                        <div
                          className={`text-right ${
                            contaReceita(v.status) ? "" : "opacity-50"
                          }`}
                        >
                          <div className="tabular-nums text-sm text-zinc-300">
                            {formatBRL(v.receitaCents)}
                          </div>
                          {contaReceita(v.status) ? (
                            <div
                              className={`text-xs tabular-nums ${
                                v.lucroCents >= 0
                                  ? "text-emerald-400"
                                  : "text-red-400"
                              }`}
                            >
                              {v.lucroCents >= 0 ? "+" : "−"}
                              {formatBRL(Math.abs(v.lucroCents))} de{" "}
                              {v.lucroCents >= 0 ? "lucro" : "prejuízo"}
                            </div>
                          ) : v.prejuizoCents > 0 ? (
                            <div className="text-xs tabular-nums text-red-400">
                              −{formatBRL(v.prejuizoCents)} de prejuízo
                            </div>
                          ) : (
                            <div className="text-xs text-zinc-500">
                              não entra no faturamento
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1">
                        {proximo && (
                          <AcaoBotao
                            acao={alterarStatusVenda.bind(
                              null,
                              v.id,
                              proximo.status,
                            )}
                          >
                            {proximo.label}
                          </AcaoBotao>
                        )}
                        {contaReceita(v.status) && (
                          <AcaoBotao acao={marcarRecebido.bind(null, v.id)}>
                            {v.dataRecebimento === null
                              ? "Recebi"
                              : "Desmarcar recebido"}
                          </AcaoBotao>
                        )}
                        <AcaoBotao
                          acao={excluirVenda.bind(null, v.id)}
                          variant="danger"
                          confirmar="Excluir o registro desta venda? Para manter o histórico, prefira cancelar."
                        >
                          Excluir
                        </AcaoBotao>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Foto do produto">
            <FotoUpload
              alvo="produto"
              id={dados.id}
              foto={dados.foto}
              legenda={dados.nome}
            />
          </Card>

          <Card
            title="Preço de tabela"
            action={
              dados.precoTabelaCents !== null ? (
                <Badge>{formatBRL(dados.precoTabelaCents)}/un</Badge>
              ) : undefined
            }
          >
            {/* O preço mora aqui, e não no lote: dois lotes do mesmo vaso não
                podem valer coisas diferentes na hora de anunciar. */}
            <Precificacao
              salvar={definirPrecoTabelaProduto.bind(null, dados.id)}
              custoTotalCents={c.custoPorPecaCents}
              precoTabelaCents={dados.precoTabelaCents}
              config={config}
              semCusto="Sem custo ainda. Ligue um projeto como ordem de produção e o preço aparece aqui, partindo da média dos lotes e já descontando taxas e embalagem."
            />
          </Card>

          <Card title="Dados do produto">
            <ProdutoEditor produto={dados} />
          </Card>

          <Card title="Zona de risco">
            <p className="mb-3 text-xs text-zinc-500">
              Excluir o produto não apaga nada do que aconteceu: as{" "}
              {ordens.length} ordem(ns) de produção voltam a ser projetos
              soltos, com custo e impressões intactos, e as vendas seguem no
              histórico com o nome e o custo que congelaram.
            </p>
            <AcaoBotao
              acao={excluirProduto.bind(null, dados.id)}
              variant="danger"
              confirmar={`Excluir o produto "${dados.nome}"?`}
            >
              Excluir produto
            </AcaoBotao>
          </Card>
        </div>
      </div>
    </>
  );
}
