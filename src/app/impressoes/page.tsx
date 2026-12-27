import Link from "next/link";
import { porNaFila } from "@/actions/fila";
import { excluirImpressao } from "@/actions/impressoes";
import { venderImpressao } from "@/actions/projetos";
import { AcaoBotao } from "@/components/AcaoBotao";
import { FiltrosImpressoes } from "@/components/FiltrosImpressoes";
import { Placa } from "@/components/Placa";
import { MarcarImpressao, SelecaoImpressoes } from "@/components/SelecaoImpressoes";
import { Bolinha } from "@/components/Rolos";
import { Badge, Button, EmptyState, PageHeader } from "@/components/ui";
import { getListasOpt } from "@/lib/catalogo";
import { prisma } from "@/lib/db";
import {
  lerFiltroImpressoes,
  ordemImpressoes,
  queryImpressoes,
  whereImpressoes,
} from "@/lib/filtros";
import { formatBRL, formatDia, formatHoras, formatNumero } from "@/lib/money";
import { hexDoRolo } from "@/lib/rolos";

export const dynamic = "force-dynamic";

export default async function ImpressoesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filtro = lerFiltroImpressoes(await searchParams);
  const where = whereImpressoes(filtro);

  const [impressoes, impressoras, projetos, materiais, agregado, listas] =
    await Promise.all([
      prisma.impressao.findMany({
        where,
        orderBy: ordemImpressoes(filtro),
        include: {
          lista: { select: { id: true, nome: true } },
          projeto: { select: { id: true, nome: true } },
          produto: { select: { id: true, nome: true } },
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
      getListasOpt(filtro.lista),
    ]);

  const totalCents = agregado._sum.custoTotalCents ?? 0;

  return (
    <>
      <PageHeader
        titulo="Histórico"
        descricao={`${impressoes.length === 1 ? "1 impressão" : `${impressoes.length} impressões`}, ${formatBRL(totalCents)}`}
        action={
          <Link href="/impressoes/nova">
            <Button variant="secondary">Registrar à mão</Button>
          </Link>
        }
      />

      <FiltrosImpressoes
        filtro={filtro}
        impressoras={impressoras.map((i) => ({ id: i.id, nome: i.nome }))}
        listas={listas}
        projetos={projetos}
        materiais={materiais.map((m) => m.material)}
        exportHref={`/api/export/impressoes${queryImpressoes(filtro)}`}
      />

      {impressoes.length === 0 ? (
        <EmptyState
          titulo="Nenhuma impressão com esse filtro"
          descricao="As impressões entram aqui quando você responde no Início que deram certo ou falharam."
        />
      ) : (
        <SelecaoImpressoes visiveis={impressoes.map((i) => i.id)} listas={listas}>
          <ul className="divide-y divide-zinc-800">
            {impressoes.map((imp) => {
              const ligada = imp.projeto
                ? { href: `/projetos/${imp.projeto.id}`, nome: imp.projeto.nome }
                : imp.produto
                  ? { href: `/catalogo/${imp.produto.id}`, nome: imp.produto.nome }
                  : null;

              return (
                <li
                  key={imp.id}
                  className="grid grid-cols-[auto_56px_1fr_auto] items-center gap-x-4 gap-y-2 py-3 md:grid-cols-[auto_56px_1fr_6rem_auto]"
                >
                  <MarcarImpressao id={imp.id} nome={imp.nome} />
                  <Placa
                    src={
                      imp.foto ??
                      (imp.miniatura ? `/api/miniatura/${imp.miniatura}` : null)
                    }
                    cobrir={Boolean(imp.foto)}
                  />

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Link
                        href={`/impressoes/${imp.id}`}
                        className="text-sm font-medium text-zinc-100 hover:text-orange-400"
                      >
                        {imp.nome}
                      </Link>
                      {/* Dar certo é o normal: só o que foge disso ganha etiqueta. */}
                      {imp.status !== "sucesso" && (
                        <Badge tone={imp.status === "falha" ? "danger" : "warn"}>
                          {imp.status === "falha" ? "falhou" : imp.status}
                        </Badge>
                      )}
                      {imp.qtdPecas > 1 && <Badge>{imp.qtdPecas} peças</Badge>}
                      {ligada && (
                        <Link
                          href={ligada.href}
                          className="text-xs text-zinc-400 hover:text-orange-400"
                        >
                          {ligada.nome}
                        </Link>
                      )}
                      {imp.lista && (
                        <Link
                          href={`/listas/${imp.lista.id}`}
                          className="text-xs text-zinc-400 hover:text-orange-400"
                        >
                          Lista: {imp.lista.nome}
                        </Link>
                      )}
                    </div>
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-400 tabular-nums">
                      <span>{formatDia(imp.data)}</span>
                      <span>{formatHoras(imp.tempoHoras)}</span>
                      {imp.consumos.map((c) => (
                        <span key={c.id} className="inline-flex items-center gap-1.5">
                          <Bolinha hex={hexDoRolo(c.filamento)} />
                          {c.filamento.cor} {formatNumero(c.gramasUsadas, 1)} g
                        </span>
                      ))}
                    </p>
                    {imp.observacoes && (
                      <p className="mt-1 max-w-prose text-xs text-zinc-400">
                        {imp.observacoes}
                      </p>
                    )}
                  </div>

                  <div className="text-right text-sm font-medium text-zinc-100 tabular-nums">
                    {formatBRL(imp.custoTotalCents)}
                    {imp.qtdPecas > 1 && (
                      <span className="block text-xs font-normal text-zinc-400">
                        {formatBRL(Math.round(imp.custoTotalCents / imp.qtdPecas))} cada
                      </span>
                    )}
                  </div>

                  <div className="col-span-4 flex flex-wrap items-center justify-end gap-1 md:col-span-1 md:w-60">
                    {/* Com arquivo, repetir é voltar para a fila. Sem ele, é abrir o
                        formulário já preenchido com os números desta. */}
                    {imp.arquivoId ? (
                      <AcaoBotao
                        acao={porNaFila.bind(null, [imp.arquivoId], null)}
                        variant="secondary"
                        aviso={`${imp.nome} entrou na fila.`}
                      >
                        Repetir
                      </AcaoBotao>
                    ) : (
                      <Link href={`/impressoes/nova?repetir=${imp.id}`}>
                        <Button
                          type="button"
                          variant="secondary"
                          className="px-2.5 py-1 text-xs"
                        >
                          Repetir
                        </Button>
                      </Link>
                    )}
                    {/* A impressão avulsa que é, ela mesma, o objeto: o atalho cria o
                        projeto com o nome dela já vinculado e abre a venda. Quem já
                        está num projeto tem o link dele ali em cima. */}
                    {!imp.projeto && imp.status !== "falha" && (
                      <AcaoBotao
                        acao={venderImpressao.bind(null, imp.id)}
                        confirmar={`Vender "${imp.nome}"? Um projeto com esse nome é criado com esta impressão dentro, para o custo por peça vir dela. Depois dá para somar peças compradas e mão de obra.`}
                      >
                        Vender
                      </AcaoBotao>
                    )}
                    <AcaoBotao
                      acao={excluirImpressao.bind(null, imp.id)}
                      confirmar={`Excluir "${imp.nome}"? O filamento que ela tirou volta para o rolo.`}
                    >
                      Excluir
                    </AcaoBotao>
                  </div>
                </li>
              );
            })}
          </ul>
        </SelecaoImpressoes>
      )}
    </>
  );
}
