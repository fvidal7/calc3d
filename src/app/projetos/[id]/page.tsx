import Link from "next/link";
import { notFound } from "next/navigation";
import {
  criarProdutoDoProjeto,
  desvincularProjeto,
} from "@/actions/produtos";
import {
  definirPrecoTabela,
  desvincularImpressao,
  excluirProjeto,
  removerPecaDoProjeto,
} from "@/actions/projetos";
import {
  alterarStatusVenda,
  excluirVenda,
  marcarRecebido,
} from "@/actions/vendas";
import { AcaoBotao } from "@/components/AcaoBotao";
import { AdicionarPecaProjeto } from "@/components/AdicionarPecaProjeto";
import { BreakdownCusto } from "@/components/BreakdownCusto";
import { FotoUpload } from "@/components/FotoUpload";
import { Precificacao } from "@/components/Precificacao";
import { ProjetoEditor } from "@/components/ProjetoEditor";
import { VendaForm } from "@/components/VendaForm";
import { VincularImpressao } from "@/components/VincularImpressao";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { CORES_CUSTO, type ChaveCusto } from "@/lib/cores";
import { custoUnitarioPeca } from "@/lib/custo";
import {
  formatBRL,
  formatData,
  formatNumero,
  formatRsUnidade,
} from "@/lib/money";
import { getProjeto } from "@/lib/queries";
import {
  contaReceita,
  labelStatusVenda,
  proximoStatusVenda,
  situacaoEntrega,
  situacaoRecebimento,
  tomStatusVenda,
} from "@/lib/venda";

export const dynamic = "force-dynamic";

const TONS = {
  sucesso: "good",
  parcial: "warn",
  falha: "danger",
} as const;

export default async function ProjetoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const dados = await getProjeto(id);
  if (!dados) notFound();

  const {
    projeto,
    resumo: r,
    config,
    avulsas,
    pecasDisponiveis,
    vendas,
    resumoVendas: rv,
    estoque,
    canais,
    produto,
    preco,
  } = dados;

  // Sendo ordem de produção, o que a venda congela é o custo médio do produto e
  // o saldo é o da prateleira dele — o formulário mostra o mesmo número que a
  // gravação vai usar.
  const custoDaVendaCents = produto?.custo.custoPorPecaCents ?? r.custoPorPecaCents;
  const disponivelParaVenda = produto?.estoque.disponivel ?? estoque.disponivel;

  // As cores vêm de CORES_CUSTO para casar com as do gráfico do painel.
  const itens = [
    { chave: "filamento", cents: r.custoFilamentoCents },
    { chave: "energia", cents: r.custoEnergiaCents },
    { chave: "maquina", cents: r.custoMaquinaCents },
    { chave: "extra", cents: r.custoExtraCents },
    { chave: "pecas", cents: r.custoPecasCents },
    { chave: "maoObra", cents: r.custoMaoObraCents },
  ].map(({ chave, cents }) => ({
    rotulo: CORES_CUSTO[chave as ChaveCusto].rotulo,
    cor: CORES_CUSTO[chave as ChaveCusto].classe,
    cents,
  }));

  return (
    <>
      <PageHeader
        titulo={projeto.nome}
        descricao={`Iniciado em ${formatData(projeto.dataInicio)}${
          projeto.dataFim ? ` · concluído em ${formatData(projeto.dataFim)}` : ""
        }`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/projetos">
              <Button variant="ghost">← Projetos</Button>
            </Link>
            <Link href={`/impressoes/nova?projeto=${projeto.id}`}>
              <Button>Nova impressão neste projeto</Button>
            </Link>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card
            title="Para onde foi o dinheiro"
            action={
              projeto.status === "concluido" ? (
                <Badge tone="good">concluído</Badge>
              ) : (
                <Badge>em andamento</Badge>
              )
            }
          >
            <BreakdownCusto itens={itens} totalCents={r.custoTotalCents} />

            <div className="mt-5 flex items-baseline justify-between border-t border-zinc-800 pt-4">
              <span className="text-zinc-300">Custo do projeto</span>
              <span className="text-2xl font-semibold tabular-nums text-orange-400">
                {formatBRL(r.custoTotalCents)}
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-zinc-500">Horas de máquina</dt>
                <dd className="tabular-nums text-zinc-200">
                  {formatNumero(r.horasImpressao, 1)} h
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Peças produzidas</dt>
                <dd className="tabular-nums text-zinc-200">
                  {r.pecasProduzidas}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Custo por peça</dt>
                <dd className="tabular-nums text-zinc-200">
                  {r.pecasProduzidas > 0 ? formatBRL(r.custoPorPecaCents) : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Perdido em falhas</dt>
                <dd
                  className={`tabular-nums ${
                    r.desperdicioCents > 0 ? "text-red-400" : "text-zinc-200"
                  }`}
                >
                  {formatBRL(r.desperdicioCents)}
                </dd>
              </div>
            </dl>
          </Card>

          <Card
            title={`Vendas (${vendas.length})`}
            action={
              <div className="flex items-center gap-3">
                {rv.unidadesFaturadas > 0 && (
                  <Badge tone={rv.lucroCents >= 0 ? "good" : "danger"}>
                    {rv.lucroCents >= 0 ? "lucro" : "prejuízo"}{" "}
                    {formatBRL(Math.abs(rv.lucroCents))}
                  </Badge>
                )}
                {vendas.length > 0 && (
                  <Link
                    href={`/vendas?projeto=${projeto.id}`}
                    className="text-xs text-orange-400 hover:underline"
                  >
                    Ver pedidos →
                  </Link>
                )}
              </div>
            }
          >
            {/* Estoque de peças prontas: produzidas − vendidas. Não existe
                tabela de inventário; o saldo é derivado das duas pontas. */}
            <div className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
              <span className="text-zinc-400">
                {estoque.produzidas} produzida(s) · {estoque.vendidas}{" "}
                vendida(s) ·{" "}
                <strong
                  className={
                    estoque.disponivel > 0 ? "text-zinc-100" : "text-zinc-500"
                  }
                >
                  {estoque.disponivel} em estoque
                </strong>
              </span>
              {rv.unidadesReservadas > 0 && (
                <Badge tone="warn">
                  {rv.unidadesReservadas} reservada(s)
                </Badge>
              )}
              {/* Devolvida que não voltou vendável continua fora da
                  prateleira: sumiu, não voltou para o estoque. */}
              {rv.unidadesPerdidas > 0 && (
                <Badge tone="danger">
                  {rv.unidadesPerdidas} perdida(s) em devolução
                </Badge>
              )}
            </div>

            {estoque.inconsistente && (
              <p className="mb-4 rounded-md border border-amber-900 bg-amber-950 px-3 py-2 text-xs text-amber-300">
                Vendidas {estoque.vendidas} unidades, mas as impressões deste
                projeto entregaram só {estoque.produzidas}. Ou falta lançar uma
                impressão, ou a contagem de peças de alguma delas está baixa.
              </p>
            )}

            {rv.unidadesFaturadas > 0 && (
              <dl className="mb-5 grid grid-cols-2 gap-3 border-y border-zinc-800 py-3 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-zinc-500">Receita</dt>
                  <dd className="tabular-nums text-zinc-300">
                    {formatBRL(rv.receitaCents)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Você recebeu</dt>
                  <dd className="tabular-nums text-zinc-300">
                    {formatBRL(rv.recebeCents)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Custo vendido</dt>
                  <dd className="tabular-nums text-zinc-300">
                    {formatBRL(rv.custoCents)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Margem líquida</dt>
                  <dd
                    className={`tabular-nums ${
                      rv.margemPct >= 0 ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {formatNumero(rv.margemPct, 1)}%
                  </dd>
                </div>
              </dl>
            )}

            {/* Fora do lucro de propósito: devolução não é venda com lucro
                negativo, é venda desfeita com gasto que ficou. */}
            {rv.prejuizoDevolucaoCents > 0 && (
              <p className="mb-4 rounded-md border border-red-900 bg-red-950/50 px-3 py-2 text-xs text-red-300">
                As devoluções deste projeto custaram{" "}
                {formatBRL(rv.prejuizoDevolucaoCents)} em peça perdida,
                embalagem, taxa retida e frete de volta — valor que não aparece
                nos números acima porque devolução não fatura.
              </p>
            )}

            {vendas.length === 0 ? (
              <p className="mb-4 text-sm text-zinc-500">
                Nenhuma venda registrada. Quando a peça sair, lance aqui — o
                custo por unidade fica congelado no momento da venda.
              </p>
            ) : (
              <ul className="mb-5 divide-y divide-zinc-800">
                {vendas.map((v) => {
                  const proximo = proximoStatusVenda(v.status);
                  const entrega = situacaoEntrega(v);
                  const recebimento = situacaoRecebimento({
                    status: v.status,
                    recebido: v.dataRecebimento !== null,
                    previsaoRecebimento: v.previsaoRecebimento,
                  });

                  return (
                    <li key={v.id} className="py-3 first:pt-0">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm text-zinc-200">
                              {v.unidades} un. ·{" "}
                              {formatBRL(
                                v.itens.find((i) => i.projetoId === projeto.id)
                                  ?.precoUnitarioCents ?? 0,
                              )}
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
                            {v.prazoEntrega &&
                              ` · entrega até ${formatData(v.prazoEntrega)}`}
                          </p>
                          {v.observacoes && (
                            <p className="mt-1 max-w-prose text-xs text-zinc-500">
                              {v.observacoes}
                            </p>
                          )}
                        </div>

                        {/* Cancelada e devolvida ficam apagadas: os valores da
                            linha continuam ali para consulta, mas não entram em
                            total nenhum, e mostrá-los em verde faria parecer
                            que entraram. */}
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
                            // Devolvida: a receita saiu da conta, o gasto não.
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
                        {v.status !== "cancelado" && v.status !== "devolvido" && (
                          <AcaoBotao
                            acao={alterarStatusVenda.bind(
                              null,
                              v.id,
                              "cancelado",
                            )}
                            confirmar="Cancelar esta venda? As unidades voltam para o estoque."
                          >
                            Cancelar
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

            {/* Alvo do atalho "Vender" da lista de impressões: quem chega por
                ele quer o formulário, não a tela toda. */}
            <div
              id="vender"
              className="scroll-mt-6 border-t border-zinc-800 pt-4"
            >
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-xs font-medium text-zinc-400">
                  Registrar uma venda
                </p>
                {/* Aqui sai uma linha só, deste projeto. O pedido que leva um
                    vaso e dois chaveiros no mesmo frete é a tela de vendas. */}
                <Link
                  href={`/vendas/nova?projeto=${projeto.id}`}
                  className="text-xs text-orange-400 hover:underline"
                >
                  Pedido com vários itens →
                </Link>
              </div>
              {produto && (
                <p className="mb-3 rounded-md border border-zinc-800 bg-zinc-900/40 px-3 py-2 text-xs text-zinc-400">
                  Este projeto é ordem de produção de{" "}
                  <Link
                    href={`/produtos/${produto.id}`}
                    className="text-orange-400 hover:underline"
                  >
                    {produto.nome}
                  </Link>
                  , então a venda congela {formatBRL(custoDaVendaCents)}/un — a
                  média dos {produto.custo.ordens} lote(s) — e desconta de uma
                  prateleira de {disponivelParaVenda} peça(s), somando todas as
                  ordens.
                </p>
              )}
              <VendaForm
                projetoId={projeto.id}
                custoPorPecaCents={custoDaVendaCents}
                precoTabelaCents={preco.cents}
                disponivel={disponivelParaVenda}
                canais={canais}
                config={config}
              />
            </div>
          </Card>

          <Card title={`Impressões (${projeto.impressoes.length})`}>
            {projeto.impressoes.length === 0 ? (
              <p className="mb-4 text-sm text-zinc-500">
                Nenhuma impressão neste projeto ainda.
              </p>
            ) : (
              <ul className="mb-5 divide-y divide-zinc-800">
                {projeto.impressoes.map((imp) => (
                  <li
                    key={imp.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm text-zinc-200">{imp.nome}</span>
                        {imp.status !== "sucesso" && (
                          <Badge tone={TONS[imp.status as keyof typeof TONS]}>
                            {imp.status}
                          </Badge>
                        )}
                        {imp.qtdPecas > 1 && <Badge>{imp.qtdPecas} peças</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {formatData(imp.data)} · {imp.impressora.nome} ·{" "}
                        {formatNumero(imp.tempoHoras, 1)} h ·{" "}
                        {formatNumero(
                          imp.consumos.reduce((s, c) => s + c.gramasUsadas, 0),
                          1,
                        )}{" "}
                        g
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="tabular-nums text-sm text-zinc-300">
                        {formatBRL(imp.custoTotalCents)}
                      </span>
                      <AcaoBotao acao={desvincularImpressao.bind(null, imp.id)}>
                        Desvincular
                      </AcaoBotao>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-zinc-800 pt-4">
              <p className="mb-2 text-xs font-medium text-zinc-400">
                Puxar uma impressão avulsa
              </p>
              <VincularImpressao projetoId={projeto.id} avulsas={avulsas} />
            </div>
          </Card>

          <Card title={`Peças compradas (${projeto.pecas.length})`}>
            {projeto.pecas.length === 0 ? (
              <p className="mb-4 text-sm text-zinc-500">
                Nenhuma peça lançada. Parafusos, ímãs e eletrônica entram aqui.
              </p>
            ) : (
              <ul className="mb-5 divide-y divide-zinc-800">
                {projeto.pecas.map((uso) => (
                  <li
                    key={uso.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0"
                  >
                    <div className="min-w-0">
                      <span className="text-sm text-zinc-200">
                        {uso.peca.nome}
                      </span>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {uso.quantidadeUsada} un. ×{" "}
                        {formatRsUnidade(uso.custoUnitarioSnap)}
                        {uso.custoUnitarioSnap !==
                          custoUnitarioPeca(
                            uso.peca.precoTotalCents,
                            uso.peca.freteCents,
                            uso.peca.qtdComprada,
                          ) && " (custo congelado no lançamento)"}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="tabular-nums text-sm text-zinc-300">
                        {formatBRL(uso.custoCents)}
                      </span>
                      <AcaoBotao
                        acao={removerPecaDoProjeto.bind(null, uso.id)}
                        confirmar={`Remover ${uso.quantidadeUsada} un. de "${uso.peca.nome}"? A quantidade volta para o estoque.`}
                      >
                        Remover
                      </AcaoBotao>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-zinc-800 pt-4">
              {pecasDisponiveis.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Nenhum lote cadastrado.{" "}
                  <Link href="/pecas" className="text-orange-400 hover:underline">
                    Cadastrar peças →
                  </Link>
                </p>
              ) : (
                <>
                  <p className="mb-2 text-xs font-medium text-zinc-400">
                    Lançar peça no projeto
                  </p>
                  <AdicionarPecaProjeto
                    projetoId={projeto.id}
                    pecas={pecasDisponiveis.map((p) => ({
                      id: p.id,
                      nome: p.nome,
                      qtdRestante: p.qtdRestante,
                      custoUnitario: custoUnitarioPeca(
                        p.precoTotalCents,
                        p.freteCents,
                        p.qtdComprada,
                      ),
                    }))}
                  />
                </>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Foto do projeto">
            <FotoUpload
              alvo="projeto"
              id={projeto.id}
              foto={projeto.foto}
              legenda={projeto.nome}
            />
          </Card>

          <Card
            title="Produto"
            action={
              produto ? (
                <Badge tone="good">no catálogo</Badge>
              ) : (
                <Badge>projeto solto</Badge>
              )
            }
          >
            {produto ? (
              <>
                <p className="text-sm text-zinc-300">
                  Ordem de produção de{" "}
                  <Link
                    href={`/produtos/${produto.id}`}
                    className="text-orange-400 hover:underline"
                  >
                    {produto.nome}
                  </Link>
                  .
                </p>
                <p className="mt-2 text-xs text-zinc-500">
                  O preço de tabela e o estoque de peças prontas passam a ser do
                  produto, somando os {produto.custo.ordens} lote(s). Este
                  projeto continua dono do custo do SEU lote.
                </p>
                <div className="mt-3">
                  <AcaoBotao
                    acao={desvincularProjeto.bind(null, projeto.id)}
                    confirmar={`Tirar este projeto de "${produto.nome}"? Ele volta a ser um projeto solto, com custo e vendas intactos.`}
                  >
                    Desvincular do produto
                  </AcaoBotao>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-zinc-400">
                  Este projeto não está no catálogo. Vire produto quando
                  imprimir a mesma peça mais de uma vez: o custo passa a ser a
                  média dos lotes e a prateleira, um saldo só.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <AcaoBotao
                    acao={criarProdutoDoProjeto.bind(null, projeto.id)}
                    variant="secondary"
                  >
                    Virar produto
                  </AcaoBotao>
                  <Link
                    href="/produtos"
                    className="text-xs text-orange-400 hover:underline"
                  >
                    ou ligar a um produto existente →
                  </Link>
                </div>
              </>
            )}
          </Card>

          <Card
            title="Preço de tabela"
            action={
              preco.cents !== null ? (
                <Badge>{formatBRL(preco.cents)}/un</Badge>
              ) : undefined
            }
          >
            {/* Tendo produto, o preço é do catálogo: editá-lo aqui deixaria dois
                lotes do mesmo vaso valendo coisas diferentes. */}
            {produto ? (
              <p className="text-sm text-zinc-400">
                O preço deste item é do produto.{" "}
                <Link
                  href={`/produtos/${produto.id}`}
                  className="text-orange-400 hover:underline"
                >
                  Precificar {produto.nome} →
                </Link>
                {preco.dono === "projeto" && (
                  <span className="mt-2 block text-xs text-zinc-500">
                    Enquanto o produto não tiver preço, vale o{" "}
                    {formatBRL(preco.cents ?? 0)} que ficou gravado neste
                    projeto.
                  </span>
                )}
              </p>
            ) : (
              /* O preço é por UNIDADE, então a conta parte do custo por peça e
                 não do custo do projeto: num lote de dez, cobrar o custo cheio
                 em cada peça seria multiplicar o preço por dez. */
              <Precificacao
                salvar={definirPrecoTabela.bind(null, projeto.id)}
                custoTotalCents={r.custoPorPecaCents}
                precoTabelaCents={projeto.precoTabelaCents}
                config={config}
              />
            )}
          </Card>

          <Card title="Dados do projeto">
            <ProjetoEditor
              projeto={projeto}
              custoMaoObraHoraCents={config.custoMaoObraHoraCents}
            />
          </Card>

          <Card title="Zona de risco">
            <p className="mb-3 text-xs text-zinc-500">
              Excluir o projeto devolve as peças ao estoque e solta as
              impressões, que continuam no histórico como avulsas. As{" "}
              {vendas.length > 0 ? `${vendas.length} venda(s)` : "vendas"}{" "}
              também continuam, com o nome e o custo que congelaram.
            </p>
            <AcaoBotao
              acao={excluirProjeto.bind(null, projeto.id)}
              variant="danger"
              confirmar={`Excluir o projeto "${projeto.nome}"?`}
            >
              Excluir projeto
            </AcaoBotao>
          </Card>
        </div>
      </div>
    </>
  );
}
