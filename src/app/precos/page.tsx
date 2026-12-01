import Link from "next/link";
import { BarraFiltro } from "@/components/BarraFiltro";
import { PrecoFilamentoChart } from "@/components/PrecoFilamentoChart";
import {
  Badge,
  Card,
  EmptyState,
  Field,
  PageHeader,
  Select,
  StatCard,
} from "@/components/ui";
import { prisma } from "@/lib/db";
import { lerFiltroPrecos, queryPrecos, wherePrecos } from "@/lib/filtros";
import {
  SEM_FORNECEDOR,
  historicoPreco,
  nomeFornecedor,
  type LinhaFornecedor,
} from "@/lib/historicoPreco";
import {
  formatBRL,
  formatData,
  formatNumero,
  formatRsKg,
  formatVariacao,
} from "@/lib/money";

export const dynamic = "force-dynamic";

/** As três leituras de preço que a tabela repete no cabeçalho e no corpo. */
const COLUNAS: { titulo: string; valor: (l: LinhaFornecedor) => string }[] = [
  { titulo: "Médio", valor: (l) => formatRsKg(l.medioCents) },
  { titulo: "Menor", valor: (l) => formatRsKg(l.menorCents) },
  { titulo: "Último", valor: (l) => formatRsKg(l.ultimoCents) },
];

export default async function PrecosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filtro = lerFiltroPrecos(await searchParams);

  // As opções dos selects saem de TODAS as compras, senão filtrar por uma loja
  // apagaria as outras da lista e não haveria como voltar.
  const [compras, todas] = await Promise.all([
    prisma.filamento.findMany({
      where: wherePrecos(filtro, SEM_FORNECEDOR),
      orderBy: { dataCompra: "asc" },
    }),
    prisma.filamento.findMany({
      select: { material: true, fornecedor: true },
    }),
  ]);

  const h = historicoPreco(compras);

  const emOrdem = (valores: string[]) =>
    [...new Set(valores)].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const materiais = emOrdem(todas.map((c) => c.material));
  const fornecedores = emOrdem(todas.map((c) => nomeFornecedor(c.fornecedor)));

  const temFiltro = Boolean(filtro.material || filtro.fornecedor);

  if (todas.length === 0) {
    return (
      <>
        <PageHeader titulo="Preços de filamento" />
        <EmptyState
          titulo="Nenhuma compra registrada"
          descricao="Cada rolo cadastrado conta como uma compra: com dois ou três já dá para ver quem cobra menos e quanto o preço subiu."
          acao={
            <Link
              href="/filamentos"
              className="text-sm font-medium text-orange-400 hover:underline"
            >
              Cadastrar rolo →
            </Link>
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        titulo="Preços de filamento"
        descricao="Cada rolo cadastrado é uma compra. Os valores são por quilo, já com o frete rateado — é assim que dá para comparar duas lojas."
      />

      <BarraFiltro
        limparHref="/precos"
        temFiltro={temFiltro}
        exportHref={`/api/export/precos${queryPrecos(filtro)}`}
      >
        <Field label="Material">
          <Select name="material" defaultValue={filtro.material}>
            <option value="">Todos</option>
            {materiais.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Fornecedor">
          <Select name="fornecedor" defaultValue={filtro.fornecedor}>
            <option value="">Todos</option>
            {fornecedores.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </Select>
        </Field>
      </BarraFiltro>

      {h.pontos.length === 0 ? (
        <EmptyState
          titulo="Nenhuma compra neste filtro"
          descricao="Nenhum rolo bate com o que você pediu. Limpe o filtro para ver todos."
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Preço médio"
              value={formatRsKg(h.medioCents)}
              hint={`${h.pontos.length} compra(s)${temFiltro ? " no filtro" : ""}`}
            />
            <StatCard
              label="Mais barato que já pagou"
              value={formatRsKg(Math.min(...h.pontos.map((p) => p.custoKgCents)))}
              tone="good"
              hint={
                h.porMaterial.length === 1
                  ? `${h.porMaterial[0].melhorFornecedor} tem a melhor média`
                  : "por quilo, com frete"
              }
            />
            <StatCard
              label="Filamento comprado"
              value={`${formatNumero(h.kg, 1)} kg`}
              hint={`${formatBRL(h.gastoCents)} investidos`}
            />
            <StatCard
              label="Lojas"
              value={h.fornecedores.length}
              hint={h.fornecedores.slice(0, 2).join(", ")}
            />
          </div>

          <Card title="Preço pago por quilo">
            <PrecoFilamentoChart
              pontos={h.pontos}
              fornecedores={h.fornecedores}
              mediaCents={h.medioCents}
            />
          </Card>

          <Card title="Por material">
            <ul className="divide-y divide-zinc-800">
              {h.porMaterial.map((m) => (
                <li key={m.material} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-zinc-100">
                        {m.material}
                      </span>
                      <span className="text-xs text-zinc-500">
                        {m.compras} compra(s)
                      </span>
                      {m.variacaoPct !== null && Math.abs(m.variacaoPct) >= 1 && (
                        <Badge tone={m.variacaoPct > 0 ? "warn" : "good"}>
                          {formatVariacao(m.variacaoPct)} na última
                        </Badge>
                      )}
                    </div>
                    <span className="tabular-nums text-sm text-zinc-300">
                      {formatRsKg(m.medioCents)}{" "}
                      <span className="text-xs text-zinc-500">na média</span>
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-zinc-500">
                    Menor {formatRsKg(m.menorCents)} · maior{" "}
                    {formatRsKg(m.maiorCents)} · última em{" "}
                    {formatData(m.ultimaData)} por {formatRsKg(m.ultimoCents)} (
                    {m.ultimoFornecedor})
                    {m.melhorFornecedor !== m.ultimoFornecedor && (
                      <>
                        {" · "}
                        <strong className="text-zinc-400">
                          {m.melhorFornecedor}
                        </strong>{" "}
                        vem cobrando menos ({formatRsKg(m.melhorMedioCents)})
                      </>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Por fornecedor">
            <div className="-mx-5 overflow-x-auto px-5">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-left text-xs text-zinc-500">
                    <th className="pb-2 font-medium">Fornecedor</th>
                    <th className="pb-2 font-medium">Material</th>
                    <th className="pb-2 text-right font-medium">Compras</th>
                    {COLUNAS.map((c) => (
                      <th key={c.titulo} className="pb-2 text-right font-medium">
                        {c.titulo}
                      </th>
                    ))}
                    <th className="pb-2 text-right font-medium">Última</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {h.porFornecedor.map((l) => (
                    <tr key={`${l.fornecedor}-${l.material}`}>
                      <td className="py-2 text-zinc-200">{l.fornecedor}</td>
                      <td className="py-2 text-zinc-400">{l.material}</td>
                      <td className="py-2 text-right tabular-nums text-zinc-400">
                        {l.compras}
                      </td>
                      {COLUNAS.map((c) => (
                        <td
                          key={c.titulo}
                          className="py-2 text-right tabular-nums text-zinc-300"
                        >
                          {c.valor(l)}
                        </td>
                      ))}
                      <td className="py-2 text-right tabular-nums text-zinc-500">
                        {formatData(l.ultimaData)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="mt-4 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
              A média é simples, por compra — dois rolos baratos e um caro na
              mesma loja pesam igual. O frete rateado está incluído, então uma
              loja mais barata com frete alto aparece aqui como o que ela é.
            </p>
          </Card>
        </div>
      )}
    </>
  );
}
