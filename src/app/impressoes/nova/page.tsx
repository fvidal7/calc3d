import Link from "next/link";
import { ImpressaoForm } from "@/components/ImpressaoForm";
import { Button, EmptyState, PageHeader } from "@/components/ui";
import { custoPorGrama } from "@/lib/custo";
import { prisma } from "@/lib/db";
import { getConfiguracao } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function NovaImpressaoPage({
  searchParams,
}: {
  searchParams: Promise<{ projeto?: string; repetir?: string }>;
}) {
  const { projeto, repetir } = await searchParams;
  const original = repetir
    ? await prisma.impressao.findUnique({
        where: { id: repetir },
        include: { consumos: true },
      })
    : null;

  const [impressoras, filamentos, projetos, config] = await Promise.all([
    prisma.impressora.findMany({
      where: { ativa: true },
      orderBy: { nome: "asc" },
    }),
    prisma.filamento.findMany({
      where: { status: "ativo" },
      orderBy: [{ marca: "asc" }, { material: "asc" }],
    }),
    prisma.projeto.findMany({
      // Só os abertos, mais o que veio na URL — que pode já estar concluído.
      where: {
        OR: [{ status: "em_andamento" }, ...(projeto ? [{ id: projeto }] : [])],
      },
      orderBy: { criadoEm: "desc" },
      select: { id: true, nome: true },
    }),
    getConfiguracao(),
  ]);

  const faltando: string[] = [];
  if (impressoras.length === 0) faltando.push("uma impressora ativa");
  if (filamentos.length === 0) faltando.push("um rolo de filamento ativo");

  if (faltando.length > 0) {
    return (
      <>
        <PageHeader titulo="Nova impressão" />
        <EmptyState
          titulo={`Falta cadastrar ${faltando.join(" e ")}`}
          descricao="Sem isso não há como calcular o custo: a impressora define o consumo de energia e o rolo define o custo por grama."
          acao={
            <div className="flex gap-2">
              {impressoras.length === 0 && (
                <Link href="/impressoras">
                  <Button>Cadastrar impressora</Button>
                </Link>
              )}
              {filamentos.length === 0 && (
                <Link href="/filamentos">
                  <Button variant="secondary">Cadastrar filamento</Button>
                </Link>
              )}
            </div>
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        titulo={original ? "Repetir impressão" : "Registrar à mão"}
        descricao="O custo é calculado enquanto você digita e fica congelado ao salvar."
        action={
          <Link href="/impressoes">
            <Button variant="secondary">Ver histórico</Button>
          </Link>
        }
      />

      <ImpressaoForm
        custoKwh={config.custoKwh}
        usarDepreciacao={config.usarDepreciacao}
        projetos={projetos}
        projetoInicial={projeto}
        inicial={
          original
            ? {
                ...original,
                modo: "repetir",
                // Rolo que já acabou não serve para uma impressão de hoje.
                consumos: original.consumos.map((c) => ({
                  filamentoId: filamentos.some((f) => f.id === c.filamentoId)
                    ? c.filamentoId
                    : "",
                  gramas: c.gramasUsadas,
                })),
              }
            : undefined
        }
        impressoras={impressoras.map((i) => ({
          id: i.id,
          nome: i.nome,
          potenciaMediaW: i.potenciaMediaW,
          valorCompraCents: i.valorCompraCents,
          vidaUtilHoras: i.vidaUtilHoras,
          custoManutencaoHoraCents: i.custoManutencaoHoraCents,
        }))}
        filamentos={filamentos.map((f) => ({
          id: f.id,
          label: `${f.marca} ${f.material} ${f.cor}`,
          material: f.material,
          cor: f.cor,
          corHex: f.corHex,
          status: f.status,
          densidade: f.densidade,
          custoPorGrama: custoPorGrama(
            f.precoPagoCents,
            f.freteCents,
            f.pesoLiquidoG,
          ),
          pesoRestanteG: f.pesoRestanteG,
        }))}
      />
    </>
  );
}
