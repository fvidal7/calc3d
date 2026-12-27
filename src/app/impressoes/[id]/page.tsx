import Link from "next/link";
import { notFound } from "next/navigation";
import { FotoBotao } from "@/components/FotoUpload";
import { ImpressaoForm } from "@/components/ImpressaoForm";
import { Placa } from "@/components/Placa";
import { Button, PageHeader } from "@/components/ui";
import { getListasOpt } from "@/lib/catalogo";
import { custoPorGrama } from "@/lib/custo";
import { prisma } from "@/lib/db";
import { formatData } from "@/lib/money";
import { getConfiguracao } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** Corrigir um registro: rolo trocado, tempo errado, falha marcada como sucesso. */
export default async function EditarImpressaoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const imp = await prisma.impressao.findUnique({
    where: { id },
    include: {
      consumos: true,
      produto: { select: { id: true, nome: true } },
      projeto: { select: { id: true, nome: true } },
    },
  });
  if (!imp) notFound();

  const usados = new Map(imp.consumos.map((c) => [c.filamentoId, c]));
  const [impressoras, filamentos, listas, config] = await Promise.all([
    prisma.impressora.findMany({
      where: { OR: [{ ativa: true }, { id: imp.impressoraId }] },
      orderBy: { nome: "asc" },
    }),
    prisma.filamento.findMany({
      where: { OR: [{ status: "ativo" }, { id: { in: [...usados.keys()] } }] },
      orderBy: [{ marca: "asc" }, { material: "asc" }],
    }),
    getListasOpt(imp.listaId),
    getConfiguracao(),
  ]);

  // O painel de custo tem de mostrar o que a gravação vai fazer: na mesma máquina
  // e nos mesmos rolos valem as taxas congeladas no dia, não as de hoje.
  const porHora = (cents: number) => (imp.tempoHoras > 0 ? cents / imp.tempoHoras : 0);

  return (
    <>
      <PageHeader
        titulo={imp.nome}
        descricao={`Registrada em ${formatData(imp.criadoEm)}`}
        action={
          <Link href="/impressoes">
            <Button variant="ghost">Voltar ao histórico</Button>
          </Link>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-4">
        {(imp.foto || imp.miniatura) && (
          <Placa
            src={imp.foto ?? `/api/miniatura/${imp.miniatura}`}
            alt={imp.nome}
            cobrir={Boolean(imp.foto)}
            className="size-28"
          />
        )}
        <div className="space-y-2">
          {imp.produto && (
            <Link
              href={`/catalogo/${imp.produto.id}`}
              className="block text-sm text-orange-400 hover:underline"
            >
              {imp.produto.nome}
            </Link>
          )}
          <FotoBotao alvo="impressao" id={imp.id} foto={imp.foto} />
        </div>
      </div>

      <ImpressaoForm
        custoKwh={imp.custoKwhSnap}
        usarDepreciacao={config.usarDepreciacao || imp.custoDepreciacaoCents > 0}
        listas={listas}
        projeto={imp.projeto}
        inicial={{
          ...imp,
          modo: "editar",
          consumos: imp.consumos.map((c) => ({
            filamentoId: c.filamentoId,
            gramas: c.gramasUsadas,
          })),
        }}
        impressoras={impressoras.map((i) =>
          i.id === imp.impressoraId
            ? {
                id: i.id,
                nome: i.nome,
                potenciaMediaW: imp.potenciaWSnap,
                valorCompraCents: porHora(imp.custoDepreciacaoCents),
                vidaUtilHoras: 1,
                custoManutencaoHoraCents: porHora(imp.custoManutencaoCents),
              }
            : {
                id: i.id,
                nome: i.nome,
                potenciaMediaW: i.potenciaMediaW,
                valorCompraCents: i.valorCompraCents,
                vidaUtilHoras: i.vidaUtilHoras,
                custoManutencaoHoraCents: i.custoManutencaoHoraCents,
              },
        )}
        filamentos={filamentos.map((f) => {
          const uso = usados.get(f.id);
          return {
            id: f.id,
            label: `${f.marca} ${f.material} ${f.cor}`,
            material: f.material,
            cor: f.cor,
            corHex: f.corHex,
            status: f.status,
            densidade: f.densidade,
            custoPorGrama:
              uso?.custoPorGramaSnap ??
              custoPorGrama(f.precoPagoCents, f.freteCents, f.pesoLiquidoG),
            // Salvar devolve o que esta impressão tirou antes de tirar de novo.
            pesoRestanteG:
              f.pesoRestanteG + (uso ? (uso.gramasBaixadas ?? uso.gramasUsadas) : 0),
          };
        })}
      />
    </>
  );
}
