import Link from "next/link";
import {
  ajustarEstoque,
  arquivarFilamento,
  excluirFilamento,
} from "@/actions/filamentos";
import { AcaoBotao } from "@/components/AcaoBotao";
import { AjusteEstoque } from "@/components/AjusteEstoque";
import { BarraFiltro } from "@/components/BarraFiltro";
import { CorDoRolo } from "@/components/CorDoRolo";
import { FilamentoForm } from "@/components/FilamentoForm";
import {
  Badge,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
} from "@/components/ui";
import { custoPorGrama } from "@/lib/custo";
import { prisma } from "@/lib/db";
import { lerFiltroFilamentos, queryFilamentos, whereFilamentos } from "@/lib/filtros";
import { historicoPreco } from "@/lib/historicoPreco";
import { formatBRL, formatData, formatNumero, formatRsGrama } from "@/lib/money";
import { getConfiguracao } from "@/lib/queries";
import { hexDoRolo } from "@/lib/rolos";

export const dynamic = "force-dynamic";

const ORDEM_STATUS = { ativo: 0, acabado: 1, arquivado: 2 } as const;

export default async function FilamentosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filtro = lerFiltroFilamentos(await searchParams);

  const [filamentos, consumos, materiais, todasAsCompras, config] =
    await Promise.all([
      prisma.filamento.findMany({
        where: whereFilamentos(filtro),
        orderBy: { criadoEm: "desc" },
      }),
      prisma.impressaoFilamento.groupBy({
        by: ["filamentoId"],
        _sum: { gramasUsadas: true, custoCents: true },
      }),
      prisma.filamento.findMany({
        distinct: ["material"],
        orderBy: { material: "asc" },
        select: { material: true },
      }),
      // Todas as compras, e não só as do filtro: a referência de preço do
      // formulário é do histórico inteiro, independente do que está na tela.
      prisma.filamento.findMany({ orderBy: { dataCompra: "asc" } }),
      getConfiguracao(),
    ]);

  const { porMaterial } = historicoPreco(todasAsCompras);

  const consumoPorRolo = new Map(
    consumos.map((c) => [
      c.filamentoId,
      {
        gramas: c._sum.gramasUsadas ?? 0,
        cents: c._sum.custoCents ?? 0,
      },
    ]),
  );

  const ordenados = [...filamentos].sort(
    (a, b) =>
      (ORDEM_STATUS[a.status as keyof typeof ORDEM_STATUS] ?? 9) -
      (ORDEM_STATUS[b.status as keyof typeof ORDEM_STATUS] ?? 9),
  );

  const estoqueTotalG = filamentos
    .filter((f) => f.status === "ativo")
    .reduce((s, f) => s + f.pesoRestanteG, 0);

  const temFiltro = Boolean(filtro.q || filtro.material || filtro.status);

  return (
    <>
      <PageHeader
        titulo="Rolos"
        descricao={`Cada registro é um rolo físico. ${formatNumero(estoqueTotalG)} g em estoque ativo${
          temFiltro ? " no filtro atual" : ""
        }.`}
      />

      <BarraFiltro
        limparHref="/filamentos"
        temFiltro={temFiltro}
        exportHref={`/api/export/filamentos${queryFilamentos(filtro)}`}
      >
        <Field label="Buscar">
          <Input
            name="q"
            defaultValue={filtro.q}
            placeholder="Marca, cor ou fornecedor"
          />
        </Field>

        <Field label="Material">
          <Select name="material" defaultValue={filtro.material}>
            <option value="">Todos</option>
            {materiais.map((m) => (
              <option key={m.material} value={m.material}>
                {m.material}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Situação">
          <Select name="status" defaultValue={filtro.status}>
            <option value="">Todas</option>
            <option value="ativo">Ativo</option>
            <option value="acabado">Acabado</option>
            <option value="arquivado">Arquivado</option>
          </Select>
        </Field>
      </BarraFiltro>

      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        <div className="space-y-4">
          {ordenados.length === 0 ? (
            <EmptyState
              titulo={
                temFiltro ? "Nenhum rolo neste filtro" : "Nenhum rolo cadastrado"
              }
              descricao={
                temFiltro
                  ? "Nenhum rolo bate com o que você pediu. Limpe o filtro para ver todos."
                  : "Cadastre seus rolos ao lado. O custo por grama sai automaticamente do preço pago dividido pelo peso líquido."
              }
            />
          ) : (
            ordenados.map((f) => {
              const rsGrama = custoPorGrama(
                f.precoPagoCents,
                f.freteCents,
                f.pesoLiquidoG,
              );
              const pct = Math.max(
                0,
                Math.min(100, (f.pesoRestanteG / f.pesoLiquidoG) * 100),
              );
              const baixo =
                f.status === "ativo" && f.pesoRestanteG < config.alertaEstoqueG;
              const uso = consumoPorRolo.get(f.id);

              const corBarra =
                f.pesoRestanteG <= 0
                  ? "bg-zinc-600"
                  : baixo
                    ? "bg-amber-500"
                    : "bg-orange-500";

              return (
                <Card key={f.id} className={f.status !== "ativo" ? "opacity-60" : ""}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <CorDoRolo id={f.id} hex={hexDoRolo(f)} nome={`${f.marca} ${f.cor}`} />
                        <h3 className="font-medium text-zinc-100">
                          {f.marca} {f.material}
                        </h3>
                        <Badge>{f.cor}</Badge>
                        {f.status === "acabado" && <Badge>acabado</Badge>}
                        {f.status === "arquivado" && <Badge>arquivado</Badge>}
                        {baixo && f.pesoRestanteG > 0 && (
                          <Badge tone="warn">estoque baixo</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        Comprado em {formatData(f.dataCompra)}
                        {f.fornecedor && ` · ${f.fornecedor}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <AjusteEstoque
                        acao={ajustarEstoque.bind(null, f.id)}
                        valorAtual={f.pesoRestanteG}
                        sufixo="g"
                      />
                      <AcaoBotao
                        acao={arquivarFilamento.bind(null, f.id)}
                        variant="secondary"
                      >
                        {f.status === "arquivado" ? "Reativar" : "Arquivar"}
                      </AcaoBotao>
                      <AcaoBotao
                        acao={excluirFilamento.bind(null, f.id)}
                        variant="danger"
                        confirmar={`Excluir o rolo ${f.marca} ${f.material} ${f.cor}?`}
                      >
                        Excluir
                      </AcaoBotao>
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="mb-1.5 flex justify-between text-xs">
                      <span className="text-zinc-400">
                        <strong className="tabular-nums text-zinc-200">
                          {formatNumero(f.pesoRestanteG)} g
                        </strong>{" "}
                        de {formatNumero(f.pesoLiquidoG)} g
                      </span>
                      <span className="tabular-nums text-zinc-500">
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className={`h-full rounded-full transition-all ${corBarra}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-zinc-800 pt-4 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-zinc-500">Pago</dt>
                      <dd className="mt-0.5 tabular-nums text-zinc-200">
                        {formatBRL(f.precoPagoCents + f.freteCents)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-zinc-500">Custo/grama</dt>
                      <dd className="mt-0.5 tabular-nums text-zinc-200">
                        {formatRsGrama(rsGrama)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-zinc-500">Já consumido</dt>
                      <dd className="mt-0.5 tabular-nums text-zinc-200">
                        {formatNumero(uso?.gramas ?? 0)} g
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-zinc-500">Virou custo</dt>
                      <dd className="mt-0.5 tabular-nums text-zinc-200">
                        {formatBRL(uso?.cents ?? 0)}
                      </dd>
                    </div>
                  </dl>
                </Card>
              );
            })
          )}
        </div>

        <Card
          title="Novo rolo"
          action={
            porMaterial.length > 0 ? (
              <Link
                href="/precos"
                className="text-xs font-medium text-orange-400 hover:underline"
              >
                Histórico de preços →
              </Link>
            ) : undefined
          }
        >
          <FilamentoForm referencias={porMaterial} />
        </Card>
      </div>
    </>
  );
}
