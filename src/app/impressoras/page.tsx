import { alternarImpressora, excluirImpressora } from "@/actions/impressoras";
import { AcaoBotao } from "@/components/AcaoBotao";
import { ImpressoraForm } from "@/components/ImpressoraForm";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { prisma } from "@/lib/db";
import { getConfiguracao } from "@/lib/queries";
import { formatBRL, formatNumero } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function ImpressorasPage() {
  const [impressoras, config] = await Promise.all([
    prisma.impressora.findMany({
      orderBy: [{ ativa: "desc" }, { nome: "asc" }],
      include: { _count: { select: { impressoes: true } } },
    }),
    getConfiguracao(),
  ]);

  return (
    <>
      <PageHeader
        titulo="Impressoras"
        descricao="O consumo médio em watts define quanto de energia cada impressão custa."
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          {impressoras.length === 0 ? (
            <EmptyState
              titulo="Nenhuma impressora cadastrada"
              descricao="Cadastre ao menos uma impressora ao lado — sem ela não é possível registrar impressões."
            />
          ) : (
            impressoras.map((imp) => {
              const depreciacaoHora =
                imp.valorCompraCents && imp.vidaUtilHoras
                  ? imp.valorCompraCents / imp.vidaUtilHoras
                  : null;

              return (
                <Card key={imp.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-medium text-zinc-100">{imp.nome}</h3>
                        {imp.ativa ? (
                          <Badge tone="good">ativa</Badge>
                        ) : (
                          <Badge>inativa</Badge>
                        )}
                      </div>
                      {imp.modelo && (
                        <p className="mt-0.5 text-sm text-zinc-500">
                          {imp.modelo}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <AcaoBotao
                        acao={alternarImpressora.bind(null, imp.id)}
                        variant="secondary"
                      >
                        {imp.ativa ? "Desativar" : "Ativar"}
                      </AcaoBotao>
                      <AcaoBotao
                        acao={excluirImpressora.bind(null, imp.id)}
                        variant="danger"
                        confirmar={`Excluir "${imp.nome}"?`}
                      >
                        Excluir
                      </AcaoBotao>
                    </div>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-zinc-800 pt-4 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-zinc-500">Consumo médio</dt>
                      <dd className="mt-0.5 tabular-nums text-zinc-200">
                        {formatNumero(imp.potenciaMediaW)} W
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-zinc-500">Energia por hora</dt>
                      <dd className="mt-0.5 tabular-nums text-zinc-200">
                        {formatBRL(
                          Math.round(
                            (imp.potenciaMediaW / 1000) * config.custoKwh * 100,
                          ),
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-zinc-500">Depreciação/hora</dt>
                      <dd className="mt-0.5 tabular-nums text-zinc-200">
                        {depreciacaoHora
                          ? formatBRL(Math.round(depreciacaoHora))
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-zinc-500">Impressões</dt>
                      <dd className="mt-0.5 tabular-nums text-zinc-200">
                        {imp._count.impressoes}
                      </dd>
                    </div>
                  </dl>
                </Card>
              );
            })
          )}
        </div>

        <Card title="Nova impressora">
          <ImpressoraForm />
        </Card>
      </div>
    </>
  );
}
