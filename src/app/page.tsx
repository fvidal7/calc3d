import Link from "next/link";
import { GastoMensalChart } from "@/components/GastoMensalChart";
import { MaterialPizzaChart } from "@/components/MaterialPizzaChart";
import { ResultadoMensalChart } from "@/components/ResultadoMensalChart";
import { backupAutomatico } from "@/lib/backup";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  StatCard,
} from "@/components/ui";
import { corDaSerie } from "@/lib/cores";
import { formatBRL, formatData, formatNumero } from "@/lib/money";
import {
  MESES_DO_GRAFICO,
  getDashboard,
  getPainelFinanceiro,
} from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function PainelPage({
  searchParams,
}: {
  searchParams: Promise<{ meses?: string }>;
}) {
  const { meses } = await searchParams;
  const janela =
    MESES_DO_GRAFICO.find((m) => String(m) === meses) ?? MESES_DO_GRAFICO[0];

  // Os dois lados do painel: o que saiu fabricando e o que entrou vendendo.
  // A janela de meses é a mesma nos dois gráficos, então o seletor vale para
  // os dois de uma vez.
  const [d, fin] = await Promise.all([
    getDashboard(janela),
    getPainelFinanceiro(janela),
  ]);

  // O painel é a tela que mais abre, então é onde a cópia diária do banco é
  // verificada. Não bloqueia nada: se a última tiver menos de um dia, sai na hora.
  await backupAutomatico(d.config.backupAutomatico);

  if (d.totalImpressoes === 0) {
    return (
      <>
        <PageHeader titulo="Painel" />
        <EmptyState
          titulo="Nada registrado ainda"
          descricao="Cadastre uma impressora e um rolo de filamento, depois registre sua primeira impressão. Os números aparecem aqui."
          acao={
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/impressoes/nova">
                <Button>Registrar impressão</Button>
              </Link>
              <Link href="/configuracoes">
                <Button variant="secondary">Configurar tarifa de energia</Button>
              </Link>
            </div>
          }
        />
      </>
    );
  }

  const maiorImpressora = d.porImpressora[0];

  return (
    <>
      <PageHeader
        titulo="Painel"
        descricao={`${d.totalImpressoes} impressões · ${formatNumero(d.horasTotais, 1)} h de máquina`}
        action={
          <Link href="/impressoes/nova">
            <Button>Nova impressão</Button>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Gasto total"
          value={formatBRL(d.totalCents)}
          hint={`${formatNumero(d.gramasTotais / 1000, 2)} kg de filamento`}
        />
        <StatCard
          label="Gasto no mês"
          value={formatBRL(d.mesCents)}
          hint="Mês corrente"
        />
        <StatCard
          label="Custo médio por hora"
          value={formatBRL(d.custoMedioHoraCents)}
          hint="Filamento + energia + rateios"
        />
        <StatCard
          label="Custo médio por peça"
          value={formatBRL(d.custoMedioPecaCents)}
          hint={`${d.pecasTotais} peça(s) aproveitada(s)`}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card
          title="Gasto por mês"
          action={
            <div className="flex items-center gap-1">
              {MESES_DO_GRAFICO.map((m) => (
                <Link
                  key={m}
                  href={m === MESES_DO_GRAFICO[0] ? "/" : `/?meses=${m}`}
                  className={`rounded-md px-2 py-1 text-xs transition ${
                    m === janela
                      ? "bg-zinc-800 font-medium text-zinc-100"
                      : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  {m}m
                </Link>
              ))}
            </div>
          }
        >
          <GastoMensalChart dados={d.serieMensal} />
        </Card>

        <div className="space-y-6">
          <Card title="Desperdício com falhas">
            <div className="flex items-baseline gap-3">
              <span
                className={`text-3xl font-semibold tabular-nums ${
                  d.falhasCents > 0 ? "text-red-400" : "text-emerald-400"
                }`}
              >
                {formatBRL(d.falhasCents)}
              </span>
              <span className="text-sm text-zinc-500">
                {d.taxaFalha.toFixed(0)}% das impressões
              </span>
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              {d.falhasCount === 0
                ? "Nenhuma falha registrada até agora."
                : `${d.falhasCount} impressão(ões) perdida(s). O material e a energia foram gastos do mesmo jeito.`}
            </p>
          </Card>

          <Card title="Estoque">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-zinc-400">Valor parado em rolos</span>
              <span className="text-lg font-semibold tabular-nums text-zinc-100">
                {formatBRL(d.valorEstoqueCents)}
              </span>
            </div>

            {/* A outra metade do dinheiro parado: o que já virou peça pronta e
                ainda não saiu. Avaliado a CUSTO, como os rolos — o preço de
                tabela é intenção, e ninguém guarda intenção na prateleira. */}
            {fin.acabados.length > 0 && (
              <>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-sm text-zinc-400">
                    Valor parado em peças prontas
                  </span>
                  <span className="text-lg font-semibold tabular-nums text-zinc-100">
                    {formatBRL(fin.valorAcabadosCents)}
                  </span>
                </div>
                {/* No grão de quem tem prateleira: o produto quando existe, o
                    projeto solto quando não. Regrupar não muda o total. */}
                <p className="mt-1 text-xs text-zinc-500">
                  {fin.acabados.reduce((s, a) => s + a.disponivel, 0)} unidade(s)
                  em {fin.acabados.length} item(ns)
                  {fin.potencialAcabadosCents > 0 && (
                    <>
                      {" · "}
                      {formatBRL(fin.potencialAcabadosCents)} pelo preço de tabela
                      {fin.semPrecoTabela > 0 &&
                        ` (${fin.semPrecoTabela} sem preço definido ficam de fora)`}
                    </>
                  )}
                </p>

                <ul className="mt-3 space-y-1.5">
                  {fin.acabados.slice(0, 5).map((a) => (
                    <li
                      key={`${a.tipo}:${a.id}`}
                      className="flex justify-between gap-2 text-xs"
                    >
                      <Link
                        href={a.href}
                        className="truncate text-zinc-400 hover:text-orange-400"
                      >
                        {a.nome}
                        <span className="ml-1.5 text-zinc-600">
                          {a.disponivel} un.
                        </span>
                      </Link>
                      <span className="shrink-0 tabular-nums text-zinc-300">
                        {formatBRL(a.valorCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {d.rolosBaixos.length > 0 && (
              <div className="mt-4 border-t border-zinc-800 pt-3">
                <p className="mb-2 text-xs font-medium text-amber-400">
                  Acabando ({d.rolosBaixos.length})
                </p>
                <ul className="space-y-1.5">
                  {d.rolosBaixos.map((f) => (
                    <li
                      key={f.id}
                      className="flex justify-between gap-2 text-xs text-zinc-400"
                    >
                      <span className="truncate">
                        {f.marca} {f.material} {f.cor}
                      </span>
                      <span className="shrink-0 tabular-nums text-amber-400">
                        {formatNumero(f.pesoRestanteG)} g
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <Link
              href="/filamentos"
              className="mt-3 block text-xs text-orange-400 hover:underline"
            >
              Ver todos os rolos →
            </Link>
          </Card>
        </div>
      </div>

      {/* O lado da receita. Só aparece para quem vende: um painel de "R$ 0,00
          faturados, margem 0%" não informa nada a quem só controla custo. */}
      {fin.totais.pedidos > 0 && (
        <>
          <div className="mt-10 flex flex-wrap items-end justify-between gap-3 border-t border-zinc-800 pt-6">
            <div>
              <h2 className="text-lg font-semibold text-zinc-100">Vendas</h2>
              <p className="mt-0.5 text-sm text-zinc-500">
                {fin.totais.pedidosFaturados} pedido(s) faturado(s) ·{" "}
                {fin.totais.unidades} unidade(s) vendida(s)
                {fin.totais.pedidos > fin.totais.pedidosFaturados &&
                  ` · ${fin.totais.pedidos - fin.totais.pedidosFaturados} fora do faturamento`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {/* Os dois atrasos que doem: a peça que devia ter saído e o
                  dinheiro que devia ter caído. Cada um leva ao seu recorte. */}
              {fin.encomendasAtrasadas > 0 && (
                <Link href="/vendas?entrega=atrasadas">
                  <Badge tone="danger">
                    {fin.encomendasAtrasadas} entrega(s) atrasada(s)
                  </Badge>
                </Link>
              )}
              {fin.totais.pedidosAReceber > 0 && (
                <Link href="/vendas?recebimento=pendente">
                  <Badge
                    tone={
                      fin.totais.pedidosAReceberVencidos > 0 ? "danger" : "warn"
                    }
                  >
                    {formatBRL(fin.totais.aReceberCents)} a receber
                    {fin.totais.pedidosAReceberVencidos > 0 &&
                      ` · ${formatBRL(fin.totais.aReceberVencidoCents)} vencido`}
                  </Badge>
                </Link>
              )}
              <Link
                href="/vendas"
                className="text-xs text-orange-400 hover:underline"
              >
                ver pedidos →
              </Link>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Receita"
              value={formatBRL(fin.totais.receitaCents)}
              hint={`${formatBRL(fin.mes.receitaCents)} no mês corrente`}
            />
            <StatCard
              label={fin.totais.lucroCents >= 0 ? "Lucro líquido" : "Prejuízo"}
              value={formatBRL(fin.totais.lucroCents)}
              tone={fin.totais.lucroCents >= 0 ? "good" : "danger"}
              hint={
                // Devolução não entra no lucro (não é venda), mas custou: o
                // resultado é o lucro já descontado dela.
                fin.totais.prejuizoDevolucaoCents > 0
                  ? `− ${formatBRL(fin.totais.prejuizoDevolucaoCents)} de devoluções: resultado ${formatBRL(fin.totais.resultadoCents)}`
                  : "Já sem taxas, imposto, embalagem e o custo das peças"
              }
            />
            <StatCard
              label="Margem realizada"
              value={`${formatNumero(fin.totais.margemPct, 1)}%`}
              hint="O que sobrou de cada real que o comprador pagou"
            />
            <StatCard
              label="Ticket médio"
              value={formatBRL(fin.totais.ticketMedioCents)}
              hint={`${formatBRL(fin.totais.precoMedioCents)} por unidade`}
            />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
            <Card title="Receita × custo por mês">
              <ResultadoMensalChart dados={fin.serieMensal} />
              <p className="mt-3 max-w-prose border-t border-zinc-800 pt-3 text-xs text-zinc-500">
                Não é o mesmo recorte do gasto por mês acima: lá está o que se
                gastou <em>imprimindo</em> no mês, aqui o custo do que foi{" "}
                <em>vendido</em> — a peça que saiu em maio pode ter sido impressa
                em janeiro. Por isso os dois gráficos ficam lado a lado em vez de
                virarem uma subtração só.
              </p>
            </Card>

            <Card title="Receita por canal">
              {fin.canais.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  Nenhum pedido faturado ainda.
                </p>
              ) : (
                <ul className="space-y-4">
                  {fin.canais.map((c) => (
                    <li key={c.canal}>
                      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                        <Link
                          href={`/vendas?canal=${encodeURIComponent(c.canal)}`}
                          className="truncate text-zinc-300 hover:text-orange-400"
                        >
                          {c.canal}
                        </Link>
                        <span className="shrink-0 tabular-nums text-zinc-300">
                          {formatBRL(c.receitaCents)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{
                            width: `${
                              fin.canais[0].receitaCents > 0
                                ? (c.receitaCents / fin.canais[0].receitaCents) *
                                  100
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        {c.pedidosFaturados} pedido(s) ·{" "}
                        <span
                          className={
                            c.lucroCents >= 0
                              ? "text-emerald-500"
                              : "text-red-400"
                          }
                        >
                          {formatBRL(c.lucroCents)} ({formatNumero(c.margemPct, 1)}
                          %)
                        </span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* O que mais vendeu, no grão de quem tem preço e prateleira: o
              produto do catálogo e o projeto que ainda não entrou nele. */}
          {fin.maisVendidos.length > 0 && (
            <Card title="Mais vendidos" className="mt-6">
              <ul className="space-y-4">
                {fin.maisVendidos.slice(0, 8).map((m) => (
                  <li key={`${m.tipo}:${m.id}`}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                      <Link
                        href={m.href}
                        className="truncate text-zinc-300 hover:text-orange-400"
                      >
                        {m.nome}
                        {m.tipo === "projeto" && (
                          <span className="ml-1.5 text-xs text-zinc-600">
                            projeto sem produto
                          </span>
                        )}
                      </Link>
                      <span className="shrink-0 tabular-nums text-zinc-300">
                        {formatBRL(m.vendas.receitaCents)}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-orange-500"
                        style={{
                          width: `${
                            fin.maisVendidos[0].vendas.receitaCents > 0
                              ? (m.vendas.receitaCents /
                                  fin.maisVendidos[0].vendas.receitaCents) *
                                100
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">
                      {m.vendas.unidadesFaturadas} un. ·{" "}
                      <span
                        className={
                          m.vendas.lucroCents >= 0
                            ? "text-emerald-500"
                            : "text-red-400"
                        }
                      >
                        {formatBRL(m.vendas.lucroCents)} (
                        {formatNumero(m.vendas.margemPct, 1)}%)
                      </span>
                      {m.disponivel > 0 && ` · ${m.disponivel} em estoque`}
                    </p>
                  </li>
                ))}
              </ul>

              {/* Este ranking não fecha com a receita total de propósito: item
                  avulso não tem catálogo nem prateleira para entrar nele. */}
              {fin.receitaForaDoRanking > 0 && (
                <p className="mt-4 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
                  Fora desta lista, {formatBRL(fin.receitaForaDoRanking)} vieram
                  de itens avulsos — revenda, brinde, peça de terceiro —, que não
                  têm produto nem projeto para somar.
                </p>
              )}
            </Card>
          )}

          {/* A fila da encomenda: o que foi prometido e ainda não saiu. Fica
              no painel porque é a única coisa da tela de vendas com hora
              marcada — o resto se olha quando dá. */}
          {(fin.encomendas.length > 0 || fin.aguardandoSemPrazo > 0) && (
            <Card
              title="Encomendas em aberto"
              className="mt-6"
              action={
                <Link
                  href="/vendas?entrega=aberto"
                  className="text-xs text-orange-400 hover:underline"
                >
                  ver todas →
                </Link>
              }
            >
              {fin.encomendas.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  Nenhum prazo combinado nos pedidos em aberto.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-800">
                  {fin.encomendas.slice(0, 6).map((e) => (
                    <li
                      key={e.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm text-zinc-200">
                            {e.itens || "Pedido"}
                          </span>
                          <Badge tone={e.prazo.tom}>{e.prazo.label}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {formatData(e.prazoEntrega)}
                          {e.comprador && ` · ${e.comprador}`}
                          {e.canal && ` · ${e.canal}`} · {e.unidades} un.
                        </p>
                      </div>
                      <span className="shrink-0 tabular-nums text-sm text-zinc-300">
                        {formatBRL(e.receitaCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {(fin.encomendas.length > 6 || fin.aguardandoSemPrazo > 0) && (
                <p className="mt-3 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
                  {fin.encomendas.length > 6 &&
                    `Mais ${fin.encomendas.length - 6} com prazo. `}
                  {fin.aguardandoSemPrazo > 0 &&
                    `${fin.aguardandoSemPrazo} pedido(s) aguardando entrega sem prazo combinado — eles não entram nesta fila.`}
                </p>
              )}
            </Card>
          )}
        </>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[340px_1fr]">
        <Card title="Gasto por material">
          {d.porMaterial.length === 0 ? (
            <p className="text-sm text-zinc-500">Sem consumo registrado.</p>
          ) : (
            <>
              <MaterialPizzaChart dados={d.porMaterial} />
              <ul className="mt-4 space-y-2 border-t border-zinc-800 pt-3 text-sm">
                {d.porMaterial.map((m, i) => (
                  <li
                    key={m.material}
                    className="flex items-baseline justify-between gap-3"
                  >
                    <span className="flex items-center gap-2 text-zinc-400">
                      <span
                        className="size-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: corDaSerie(i) }}
                      />
                      {m.material}
                    </span>
                    <span className="tabular-nums text-zinc-300">
                      {formatBRL(m.cents)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        <Card
          title="Últimas impressões"
          action={
            <Link
              href="/impressoes"
              className="text-xs text-orange-400 hover:underline"
            >
              ver todas →
            </Link>
          }
        >
          <ul className="divide-y divide-zinc-800">
            {d.ultimas.map((imp) => (
              <li
                key={imp.id}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                {imp.foto && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imp.foto}
                    alt=""
                    className="size-10 shrink-0 rounded-md object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm text-zinc-200">
                      {imp.nome}
                    </span>
                    {imp.status === "falha" && <Badge tone="danger">falha</Badge>}
                    {imp.status === "parcial" && <Badge tone="warn">parcial</Badge>}
                  </div>
                  <span className="text-xs text-zinc-500">
                    {formatData(imp.data)} · {formatNumero(imp.tempoHoras, 1)} h
                  </span>
                </div>
                <span className="shrink-0 tabular-nums text-sm text-zinc-300">
                  {formatBRL(imp.custoTotalCents)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {d.porImpressora.length > 0 && (
        <Card title="Gasto por impressora" className="mt-6">
          <ul className="space-y-4">
            {d.porImpressora.map((i) => (
              <li key={i.nome}>
                <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <span className="text-zinc-300">{i.nome}</span>
                  <span className="text-xs text-zinc-500">
                    {i.jobs} impressão(ões) · {formatNumero(i.horas, 1)} h ·{" "}
                    <span className="tabular-nums text-zinc-300">
                      {formatBRL(i.cents)}
                    </span>
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-orange-500"
                    style={{
                      width: `${maiorImpressora.cents > 0 ? (i.cents / maiorImpressora.cents) * 100 : 0}%`,
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
