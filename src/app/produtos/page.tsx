import Link from "next/link";
import { agruparProjetosEmProduto } from "@/actions/produtos";
import { AcaoBotao } from "@/components/AcaoBotao";
import { BarraFiltro } from "@/components/BarraFiltro";
import { ProdutoForm } from "@/components/ProdutoForm";
import {
  Badge,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
} from "@/components/ui";
import { lerFiltroProdutos, queryProdutos, whereProdutos } from "@/lib/filtros";
import { formatBRL, formatNumero } from "@/lib/money";
import { getProdutos, getProjetosSemProduto } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ProdutosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filtro = lerFiltroProdutos(await searchParams);
  const [produtos, soltos] = await Promise.all([
    getProdutos(whereProdutos(filtro)),
    getProjetosSemProduto(),
  ]);

  const temFiltro = Boolean(filtro.q || filtro.inativos);
  const emEstoque = produtos.reduce(
    (s, p) => s + Math.max(0, p.estoque.disponivel),
    0,
  );
  const parado = produtos.reduce(
    (s, p) =>
      s + Math.max(0, p.estoque.disponivel) * p.custo.custoPorPecaCents,
    0,
  );

  // Só os grupos repetidos viram sugestão: um projeto solto de nome único pode
  // ser mesmo um projeto, e oferecer catálogo para tudo viraria ruído.
  const sugestoes = soltos.grupos.filter((g) => g.projetos > 1).slice(0, 6);

  return (
    <>
      <PageHeader
        titulo="Produtos"
        descricao={
          produtos.length === 0 && !temFiltro
            ? "O catálogo: o que você vende. Cada projeto vira uma ordem de produção dele."
            : `${produtos.length} produto(s) · ${emEstoque} un. em estoque · ${formatBRL(parado)} parados a custo${
                temFiltro ? " no filtro atual" : ""
              }`
        }
      />

      <BarraFiltro
        limparHref="/produtos"
        temFiltro={temFiltro}
        exportHref={`/api/export/produtos${queryProdutos(filtro)}`}
      >
        <Field label="Buscar">
          <Input
            name="q"
            defaultValue={filtro.q}
            placeholder="Nome ou descrição"
          />
        </Field>

        <Field label="Descontinuados">
          <Select name="inativos" defaultValue={filtro.inativos}>
            <option value="">Só os que estão à venda</option>
            <option value="1">Mostrar também os descontinuados</option>
          </Select>
        </Field>
      </BarraFiltro>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          {produtos.length === 0 ? (
            <EmptyState
              titulo={
                temFiltro ? "Nenhum produto neste filtro" : "Catálogo vazio"
              }
              descricao={
                temFiltro
                  ? "Nenhum produto bate com o que você pediu. Limpe o filtro para ver todos."
                  : "Crie um produto ao lado, ou abra um projeto e use o botão “Virar produto” — ele leva nome, descrição e preço junto."
              }
            />
          ) : (
            produtos.map((p) => {
              const c = p.custo;
              const faixa =
                c.ordensComPeca > 1 &&
                c.custoPorPecaMinCents !== c.custoPorPecaMaxCents;

              return (
                <Card key={p.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    {p.foto && (
                      <Link href={`/produtos/${p.id}`} className="shrink-0">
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
                          href={`/produtos/${p.id}`}
                          className="font-medium text-zinc-100 hover:text-orange-400"
                        >
                          {p.nome}
                        </Link>
                        {!p.ativo && <Badge tone="warn">descontinuado</Badge>}
                        {p.estoque.disponivel > 0 && (
                          <Badge tone="good">
                            {p.estoque.disponivel} em estoque
                          </Badge>
                        )}
                        {p.estoque.inconsistente && (
                          <Badge tone="warn">
                            {p.estoque.vendidas}/{p.estoque.produzidas} vendidas
                          </Badge>
                        )}
                        {p.vendas.unidadesReservadas > 0 && (
                          <Badge tone="warn">
                            {p.vendas.unidadesReservadas} reservada(s)
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        {c.ordens === 0
                          ? "Nenhuma ordem de produção ainda"
                          : `${c.ordens} ordem(ns) de produção · ${c.pecasProduzidas} peça(s) produzida(s)`}
                        {p.vendas.unidadesFaturadas > 0 &&
                          ` · ${p.vendas.unidadesFaturadas} vendida(s)`}
                      </p>
                      {p.descricao && (
                        <p className="mt-2 max-w-prose text-sm text-zinc-400">
                          {p.descricao}
                        </p>
                      )}
                    </div>

                    <div className="text-right">
                      <div className="text-lg font-semibold tabular-nums text-orange-400">
                        {c.pecasProduzidas > 0
                          ? `${formatBRL(c.custoPorPecaCents)} / un`
                          : "—"}
                      </div>
                      {/* A faixa justifica a média: lotes que custaram
                          diferente continuam visíveis por trás dela. */}
                      {faixa && (
                        <div className="text-xs tabular-nums text-zinc-500">
                          lotes de {formatBRL(c.custoPorPecaMinCents)} a{" "}
                          {formatBRL(c.custoPorPecaMaxCents)}
                        </div>
                      )}
                      {p.precoTabelaCents !== null && (
                        <div className="mt-1 text-xs tabular-nums text-zinc-400">
                          tabela {formatBRL(p.precoTabelaCents)}
                        </div>
                      )}
                      {p.vendas.receitaCents > 0 && (
                        <div className="mt-1 text-xs tabular-nums text-emerald-400">
                          + {formatBRL(p.vendas.receitaCents)} de receita
                        </div>
                      )}
                    </div>
                  </div>

                  {(c.pecasProduzidas > 0 ||
                    p.vendas.unidadesFaturadas > 0) && (
                    <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-800 pt-3 text-xs sm:grid-cols-4">
                      <div>
                        <dt className="text-zinc-500">Produzidas</dt>
                        <dd className="tabular-nums text-zinc-300">
                          {c.pecasProduzidas}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-zinc-500">Investido</dt>
                        <dd className="tabular-nums text-zinc-300">
                          {formatBRL(c.custoTotalCents)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-zinc-500">Lucro realizado</dt>
                        <dd
                          className={`tabular-nums ${
                            p.vendas.lucroCents >= 0
                              ? "text-emerald-400"
                              : "text-red-400"
                          }`}
                        >
                          {formatBRL(p.vendas.lucroCents)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-zinc-500">Margem</dt>
                        <dd className="tabular-nums text-zinc-300">
                          {p.vendas.unidadesFaturadas > 0
                            ? `${formatNumero(p.vendas.margemPct, 1)}%`
                            : "—"}
                        </dd>
                      </div>
                    </dl>
                  )}
                </Card>
              );
            })
          )}
        </div>

        <div className="space-y-6">
          <Card title="Novo produto">
            <ProdutoForm />
          </Card>

          {/* A ponte para quem já usava o sistema antes do catálogo: os
              projetos de mesmo nome quase sempre já eram um produto só. */}
          {sugestoes.length > 0 && (
            <Card title="Projetos que parecem o mesmo produto">
              <p className="mb-4 text-xs text-zinc-500">
                Estes projetos soltos repetem o nome — provavelmente são lotes
                da mesma peça. Agrupar cria o produto e liga todos de uma vez;
                o custo vira a média ponderada dos lotes e o estoque, um saldo
                só.
              </p>
              <ul className="divide-y divide-zinc-800">
                {sugestoes.map((g) => (
                  <li
                    key={g.nome}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0"
                  >
                    <div className="min-w-0">
                      <span className="text-sm text-zinc-200">{g.nome}</span>
                      <p className="text-xs text-zinc-500">
                        {g.projetos} projetos soltos
                      </p>
                    </div>
                    <AcaoBotao
                      acao={agruparProjetosEmProduto.bind(null, g.nome)}
                      variant="secondary"
                      confirmar={`Criar o produto "${g.nome}" com os ${g.projetos} projetos de mesmo nome?`}
                    >
                      Agrupar
                    </AcaoBotao>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {soltos.total > 0 && (
            <Card title="Projetos soltos">
              <p className="text-xs text-zinc-500">
                {soltos.total} projeto(s) ainda não pertencem a nenhum produto.
                Eles continuam funcionando como sempre — com custo, preço e
                estoque próprios. Vire produto quando quiser somar os lotes.{" "}
                <Link
                  href="/projetos"
                  className="text-orange-400 hover:underline"
                >
                  Ver projetos →
                </Link>
              </p>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
