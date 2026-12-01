import Link from "next/link";
import { BarraFiltro } from "@/components/BarraFiltro";
import { ProjetoForm } from "@/components/ProjetoForm";
import {
  Badge,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
} from "@/components/ui";
import { lerFiltroProjetos, queryProjetos, whereProjetos } from "@/lib/filtros";
import { formatBRL, formatData, formatNumero } from "@/lib/money";
import { getProjetos } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ProjetosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filtro = lerFiltroProjetos(await searchParams);
  const projetos = await getProjetos(whereProjetos(filtro));

  const temFiltro = Boolean(filtro.q || filtro.status);
  const abertos = projetos.filter((p) => p.status === "em_andamento").length;
  const investido = projetos.reduce((s, p) => s + p.resumo.custoTotalCents, 0);
  const faturado = projetos.reduce((s, p) => s + p.vendas.receitaCents, 0);

  return (
    <>
      <PageHeader
        titulo="Projetos"
        descricao={
          projetos.length === 0 && !temFiltro
            ? "Um projeto junta várias impressões e as peças compradas em um objeto final."
            : `${projetos.length} projeto(s) · ${abertos} em andamento · ${formatBRL(investido)} investidos${
                faturado > 0 ? ` · ${formatBRL(faturado)} faturados` : ""
              }${temFiltro ? " no filtro atual" : ""}`
        }
      />

      <BarraFiltro
        limparHref="/projetos"
        temFiltro={temFiltro}
        exportHref={`/api/export/projetos${queryProjetos(filtro)}`}
      >
        <Field label="Buscar">
          <Input
            name="q"
            defaultValue={filtro.q}
            placeholder="Nome ou descrição"
          />
        </Field>

        <Field label="Situação">
          <Select name="status" defaultValue={filtro.status}>
            <option value="">Todas</option>
            <option value="em_andamento">Em andamento</option>
            <option value="concluido">Concluído</option>
          </Select>
        </Field>
      </BarraFiltro>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          {projetos.length === 0 ? (
            <EmptyState
              titulo={
                temFiltro ? "Nenhum projeto neste filtro" : "Nenhum projeto ainda"
              }
              descricao={
                temFiltro
                  ? "Nenhum projeto bate com o que você pediu. Limpe o filtro para ver todos."
                  : "Crie um projeto ao lado e vá lançando nele as impressões e as peças compradas. O custo consolidado aparece aqui."
              }
            />
          ) : (
            projetos.map((p) => {
              const r = p.resumo;
              return (
                <Card key={p.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    {p.foto && (
                      <Link href={`/projetos/${p.id}`} className="shrink-0">
                        <img
                          src={p.foto}
                          alt={p.nome}
                          className="size-20 rounded-md border border-zinc-800 object-cover transition hover:opacity-90"
                        />
                      </Link>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/projetos/${p.id}`}
                          className="font-medium text-zinc-100 hover:text-orange-400"
                        >
                          {p.nome}
                        </Link>
                        {p.status === "concluido" ? (
                          <Badge tone="good">concluído</Badge>
                        ) : (
                          <Badge>em andamento</Badge>
                        )}
                        {p.vendas.unidadesFaturadas > 0 && (
                          <Badge
                            tone={p.vendas.lucroCents >= 0 ? "good" : "danger"}
                          >
                            {p.vendas.lucroCents >= 0 ? "lucro" : "prejuízo"}{" "}
                            {formatBRL(Math.abs(p.vendas.lucroCents))}
                          </Badge>
                        )}
                        {p.estoque.vendidas > 0 && (
                          <Badge
                            tone={p.estoque.inconsistente ? "warn" : "neutral"}
                          >
                            {p.estoque.vendidas}/{p.estoque.produzidas} vendidas
                          </Badge>
                        )}
                        {p.vendas.unidadesReservadas > 0 && (
                          <Badge tone="warn">
                            {p.vendas.unidadesReservadas} reservada(s)
                          </Badge>
                        )}
                      </div>
                      {/* Ordem de produção: o preço e a prateleira são do
                          produto, o custo deste lote continua sendo daqui. */}
                      {p.produto && (
                        <p className="mt-1 text-xs text-zinc-500">
                          ordem de produção de{" "}
                          <Link
                            href={`/produtos/${p.produto.id}`}
                            className="text-orange-400 hover:underline"
                          >
                            {p.produto.nome}
                          </Link>
                        </p>
                      )}
                      <p className="mt-1 text-xs text-zinc-500">
                        {formatData(p.dataInicio)}
                        {p.dataFim && ` → ${formatData(p.dataFim)}`} ·{" "}
                        {p._count.impressoes} impressão(ões) · {p._count.pecas}{" "}
                        peça(s)
                        {r.horasImpressao > 0 &&
                          ` · ${formatNumero(r.horasImpressao, 1)} h de máquina`}
                      </p>
                      {p.descricao && (
                        <p className="mt-2 max-w-prose text-sm text-zinc-400">
                          {p.descricao}
                        </p>
                      )}
                    </div>

                    <div className="text-right">
                      <div className="text-lg font-semibold tabular-nums text-orange-400">
                        {formatBRL(r.custoTotalCents)}
                      </div>
                      {r.pecasProduzidas > 1 && (
                        <div className="text-xs tabular-nums text-zinc-500">
                          {formatBRL(r.custoPorPecaCents)} / peça
                        </div>
                      )}
                      {p.vendas.receitaCents > 0 && (
                        <div className="mt-1 text-xs tabular-nums text-emerald-400">
                          + {formatBRL(p.vendas.receitaCents)} de receita
                        </div>
                      )}
                    </div>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-800 pt-3 text-xs sm:grid-cols-4">
                    <div>
                      <dt className="text-zinc-500">Impressões</dt>
                      <dd className="tabular-nums text-zinc-300">
                        {formatBRL(r.custoImpressoesCents)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500">Peças</dt>
                      <dd className="tabular-nums text-zinc-300">
                        {formatBRL(r.custoPecasCents)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500">Mão de obra</dt>
                      <dd className="tabular-nums text-zinc-300">
                        {formatBRL(r.custoMaoObraCents)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-zinc-500">Perdido em falhas</dt>
                      <dd
                        className={`tabular-nums ${r.desperdicioCents > 0 ? "text-red-400" : "text-zinc-300"}`}
                      >
                        {formatBRL(r.desperdicioCents)}
                      </dd>
                    </div>
                  </dl>
                </Card>
              );
            })
          )}
        </div>

        <Card title="Novo projeto">
          <ProjetoForm />
        </Card>
      </div>
    </>
  );
}
