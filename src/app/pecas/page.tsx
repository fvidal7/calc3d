import Link from "next/link";
import {
  ajustarEstoquePeca,
  arquivarPeca,
  excluirPeca,
} from "@/actions/pecas";
import { AcaoBotao } from "@/components/AcaoBotao";
import { AjusteEstoque } from "@/components/AjusteEstoque";
import { BarraFiltro } from "@/components/BarraFiltro";
import { PecaForm } from "@/components/PecaForm";
import {
  Badge,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
} from "@/components/ui";
import {
  CATEGORIAS_PECA,
  custoUnitarioPeca,
  labelCategoria,
} from "@/lib/custo";
import { prisma } from "@/lib/db";
import { lerFiltroPecas, queryPecas, wherePecas } from "@/lib/filtros";
import {
  formatBRL,
  formatData,
  formatNumero,
  formatRsUnidade,
} from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function PecasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filtro = lerFiltroPecas(await searchParams);

  const [pecas, usos] = await Promise.all([
    prisma.pecaComprada.findMany({
      where: wherePecas(filtro),
      orderBy: [{ arquivada: "asc" }, { criadoEm: "desc" }],
    }),
    prisma.projetoPeca.groupBy({
      by: ["pecaCompradaId"],
      _sum: { quantidadeUsada: true, custoCents: true },
      _count: { projetoId: true },
    }),
  ]);

  const usoPorPeca = new Map(
    usos.map((u) => [
      u.pecaCompradaId,
      {
        qtd: u._sum.quantidadeUsada ?? 0,
        cents: u._sum.custoCents ?? 0,
        projetos: u._count.projetoId,
      },
    ]),
  );

  const temFiltro = Boolean(filtro.q || filtro.categoria || filtro.arquivadas);

  const valorEstoqueCents = pecas
    .filter((p) => !p.arquivada)
    .reduce(
      (s, p) =>
        s +
        Math.round(
          p.qtdRestante *
            custoUnitarioPeca(p.precoTotalCents, p.freteCents, p.qtdComprada) *
            100,
        ),
      0,
    );

  return (
    <>
      <PageHeader
        titulo="Peças compradas"
        descricao={`Insumos que entram nos projetos junto com o filamento. ${formatBRL(valorEstoqueCents)} parados em estoque.`}
      />

      <BarraFiltro
        limparHref="/pecas"
        temFiltro={temFiltro}
        exportHref={`/api/export/pecas${queryPecas(filtro)}`}
      >
        <Field label="Buscar">
          <Input
            name="q"
            defaultValue={filtro.q}
            placeholder="Nome ou fornecedor"
          />
        </Field>

        <Field label="Categoria">
          <Select name="categoria" defaultValue={filtro.categoria}>
            <option value="">Todas</option>
            {CATEGORIAS_PECA.map((c) => (
              <option key={c.valor} value={c.valor}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Arquivadas">
          <Select name="arquivadas" defaultValue={filtro.arquivadas}>
            <option value="">Esconder</option>
            <option value="1">Mostrar também</option>
          </Select>
        </Field>
      </BarraFiltro>

      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        <div className="space-y-4">
          {pecas.length === 0 ? (
            <EmptyState
              titulo={
                temFiltro ? "Nenhuma peça neste filtro" : "Nenhuma peça cadastrada"
              }
              descricao={
                temFiltro
                  ? "Nenhum lote bate com o que você pediu. Limpe o filtro para ver todos."
                  : "Cadastre ao lado os parafusos, ímãs, rolamentos e eletrônicos que você compra em lote. O custo unitário sai do preço do lote dividido pela quantidade."
              }
            />
          ) : (
            pecas.map((p) => {
              const unitario = custoUnitarioPeca(
                p.precoTotalCents,
                p.freteCents,
                p.qtdComprada,
              );
              const pct = Math.max(
                0,
                Math.min(100, (p.qtdRestante / p.qtdComprada) * 100),
              );
              const uso = usoPorPeca.get(p.id);

              return (
                <Card key={p.id} className={p.arquivada ? "opacity-60" : ""}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-medium text-zinc-100">{p.nome}</h3>
                        <Badge>{labelCategoria(p.categoria)}</Badge>
                        {p.arquivada && <Badge>arquivada</Badge>}
                        {!p.arquivada && p.qtdRestante === 0 && (
                          <Badge tone="warn">acabou</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        Comprado em {formatData(p.dataCompra)}
                        {p.fornecedor && ` · ${p.fornecedor}`}
                        {uso && ` · usada em ${uso.projetos} projeto(s)`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <AjusteEstoque
                        acao={ajustarEstoquePeca.bind(null, p.id)}
                        valorAtual={p.qtdRestante}
                        sufixo="un."
                      />
                      <AcaoBotao
                        acao={arquivarPeca.bind(null, p.id)}
                        variant="secondary"
                      >
                        {p.arquivada ? "Reativar" : "Arquivar"}
                      </AcaoBotao>
                      <AcaoBotao
                        acao={excluirPeca.bind(null, p.id)}
                        variant="danger"
                        confirmar={`Excluir o lote "${p.nome}"?`}
                      >
                        Excluir
                      </AcaoBotao>
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="mb-1.5 flex justify-between text-xs">
                      <span className="text-zinc-400">
                        <strong className="tabular-nums text-zinc-200">
                          {formatNumero(p.qtdRestante)} un.
                        </strong>{" "}
                        de {formatNumero(p.qtdComprada)}
                      </span>
                      <span className="tabular-nums text-zinc-500">
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className={`h-full rounded-full transition-all ${
                          p.qtdRestante === 0 ? "bg-zinc-600" : "bg-orange-500"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-zinc-800 pt-4 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-zinc-500">Pago no lote</dt>
                      <dd className="mt-0.5 tabular-nums text-zinc-200">
                        {formatBRL(p.precoTotalCents + p.freteCents)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-zinc-500">Custo unitário</dt>
                      <dd className="mt-0.5 tabular-nums text-zinc-200">
                        {formatRsUnidade(unitario)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-zinc-500">Já usadas</dt>
                      <dd className="mt-0.5 tabular-nums text-zinc-200">
                        {formatNumero(uso?.qtd ?? 0)} un.
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-zinc-500">Virou custo</dt>
                      <dd className="mt-0.5 tabular-nums text-zinc-200">
                        {formatBRL(uso?.cents ?? 0)}
                      </dd>
                    </div>
                  </dl>

                  {p.url && (
                    <Link
                      href={p.url}
                      target="_blank"
                      className="mt-3 inline-block text-xs text-orange-400 hover:underline"
                    >
                      Comprar de novo →
                    </Link>
                  )}
                </Card>
              );
            })
          )}
        </div>

        <Card title="Novo lote">
          <PecaForm />
        </Card>
      </div>
    </>
  );
}
