import Link from "next/link";
import { excluirImpressao } from "@/actions/impressoes";
import { venderImpressao } from "@/actions/projetos";
import { AcaoBotao } from "@/components/AcaoBotao";
import { FiltrosImpressoes } from "@/components/FiltrosImpressoes";
import { FotoBotao } from "@/components/FotoUpload";
import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { prisma } from "@/lib/db";
import {
  lerFiltroImpressoes,
  ordemImpressoes,
  queryImpressoes,
  whereImpressoes,
} from "@/lib/filtros";
import { formatBRL, formatData, formatNumero } from "@/lib/money";

export const dynamic = "force-dynamic";

const TONS = {
  sucesso: "good",
  parcial: "warn",
  falha: "danger",
} as const;

export default async function ImpressoesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filtro = lerFiltroImpressoes(await searchParams);
  const where = whereImpressoes(filtro);

  const [impressoes, impressoras, projetos, materiais, agregado] =
    await Promise.all([
      prisma.impressao.findMany({
        where,
        orderBy: ordemImpressoes(filtro),
        include: {
          impressora: true,
          projeto: { select: { id: true, nome: true } },
          consumos: { include: { filamento: true } },
        },
      }),
      prisma.impressora.findMany({ orderBy: { nome: "asc" } }),
      prisma.projeto.findMany({
        orderBy: { criadoEm: "desc" },
        select: { id: true, nome: true },
      }),
      prisma.filamento.findMany({
        distinct: ["material"],
        orderBy: { material: "asc" },
        select: { material: true },
      }),
      prisma.impressao.aggregate({ where, _sum: { custoTotalCents: true } }),
    ]);

  const totalCents = agregado._sum.custoTotalCents ?? 0;

  return (
    <>
      <PageHeader
        titulo="Impressões"
        descricao={`${impressoes.length} registro(s) · ${formatBRL(totalCents)} no filtro atual`}
        action={
          <Link href="/impressoes/nova">
            <Button>Nova impressão</Button>
          </Link>
        }
      />

      <FiltrosImpressoes
        filtro={filtro}
        impressoras={impressoras.map((i) => ({ id: i.id, nome: i.nome }))}
        projetos={projetos}
        materiais={materiais.map((m) => m.material)}
        exportHref={`/api/export/impressoes${queryImpressoes(filtro)}`}
      />

      {impressoes.length === 0 ? (
        <EmptyState
          titulo="Nenhuma impressão neste filtro"
          descricao="Registre sua primeira impressão para começar a acompanhar os custos."
          acao={
            <Link href="/impressoes/nova">
              <Button>Nova impressão</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {impressoes.map((imp) => {
            const gramas = imp.consumos.reduce((s, c) => s + c.gramasUsadas, 0);

            return (
              <Card key={imp.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium text-zinc-100">{imp.nome}</h3>
                      <Badge tone={TONS[imp.status as keyof typeof TONS] ?? "neutral"}>
                        {imp.status}
                      </Badge>
                      {imp.qtdPecas > 1 && <Badge>{imp.qtdPecas} peças</Badge>}
                      {imp.projeto && (
                        <Link
                          href={`/projetos/${imp.projeto.id}`}
                          className="text-xs text-orange-400 hover:underline"
                        >
                          {imp.projeto.nome}
                        </Link>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">
                      {formatData(imp.data)} · {imp.impressora.nome} ·{" "}
                      {imp.consumos
                        .map(
                          (c) =>
                            `${c.filamento.material} ${c.filamento.cor} ${formatNumero(c.gramasUsadas, 1)}g`,
                        )
                        .join(" + ")}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-lg font-semibold tabular-nums text-orange-400">
                        {formatBRL(imp.custoTotalCents)}
                      </div>
                      {imp.qtdPecas > 1 && (
                        <div className="text-xs tabular-nums text-zinc-500">
                          {formatBRL(
                            Math.round(imp.custoTotalCents / imp.qtdPecas),
                          )}{" "}
                          / peça
                        </div>
                      )}
                    </div>
                    {/* A impressão avulsa que é, ela mesma, o objeto: o
                        atalho cria o projeto com o nome dela já vinculado e
                        abre a venda. Quem já está num projeto tem o link do
                        projeto ali em cima — é lá que o custo por peça mora. */}
                    {!imp.projeto && imp.status !== "falha" && (
                      <AcaoBotao
                        acao={venderImpressao.bind(null, imp.id)}
                        variant="secondary"
                        confirmar={`Vender "${imp.nome}"? Um projeto com esse nome é criado com esta impressão dentro, para o custo por peça vir dela — depois dá para somar peças compradas e mão de obra.`}
                      >
                        Vender
                      </AcaoBotao>
                    )}
                    <AcaoBotao
                      acao={excluirImpressao.bind(null, imp.id)}
                      variant="danger"
                      confirmar={`Excluir "${imp.nome}"? O filamento consumido volta para o estoque.`}
                    >
                      Excluir
                    </AcaoBotao>
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-800 pt-3 text-xs sm:grid-cols-5">
                  <div>
                    <dt className="text-zinc-500">Filamento</dt>
                    <dd className="tabular-nums text-zinc-300">
                      {formatBRL(imp.custoFilamentoCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Energia</dt>
                    <dd className="tabular-nums text-zinc-300">
                      {formatBRL(imp.custoEnergiaCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Depreciação + manut.</dt>
                    <dd className="tabular-nums text-zinc-300">
                      {formatBRL(
                        imp.custoDepreciacaoCents + imp.custoManutencaoCents,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Tempo</dt>
                    <dd className="tabular-nums text-zinc-300">
                      {formatNumero(imp.tempoHoras, 1)} h
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Material</dt>
                    <dd className="tabular-nums text-zinc-300">
                      {formatNumero(gramas, 1)} g
                    </dd>
                  </div>
                </dl>

                {imp.observacoes && (
                  <p className="mt-3 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
                    {imp.observacoes}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-3">
                  {imp.foto && (
                    <a href={imp.foto} target="_blank" rel="noreferrer">
                      <img
                        src={imp.foto}
                        alt={`Foto de ${imp.nome}`}
                        className="size-16 rounded-md border border-zinc-800 object-cover transition hover:opacity-90"
                      />
                    </a>
                  )}
                  <FotoBotao alvo="impressao" id={imp.id} foto={imp.foto} />
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
