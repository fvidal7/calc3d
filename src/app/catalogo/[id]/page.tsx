import Link from "next/link";
import { notFound } from "next/navigation";
import { abrirNoBambu, alternarModelo } from "@/actions/catalogo";
import { porNaFila } from "@/actions/fila";
import { porNaLista } from "@/actions/listas";
import { AcaoBotao } from "@/components/AcaoBotao";
import { EscolherLista } from "@/components/EscolherLista";
import { FotoBotao } from "@/components/FotoUpload";
import { GaleriaDeCapas } from "@/components/GaleriaDeCapas";
import { LigarModelo } from "@/components/LigarModelo";
import { ModeloEditor } from "@/components/ModeloEditor";
import { Placa } from "@/components/Placa";
import { Bolinha } from "@/components/Rolos";
import { Badge, Button } from "@/components/ui";
import { getModelo, type ArquivoResumido } from "@/lib/catalogo";
import { prisma } from "@/lib/db";
import type { RoloDaFila } from "@/lib/fila";
import { formatBRL, formatData, formatHoras, formatNumero } from "@/lib/money";
import { sincronizarPasta } from "@/lib/pasta";

export const dynamic = "force-dynamic";

const H2 = "mt-10 mb-2 text-base font-semibold text-zinc-100";

export default async function ModeloPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await sincronizarPasta();
  const m = await getModelo(id);
  if (!m) notFound();

  const [modelos, variacoes] = await Promise.all([
    prisma.produto.findMany({
      where: { ativo: true, id: { not: id } },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true },
    }),
    prisma.variacao.count({ where: { produtoId: id } }),
  ]);

  const atuais = m.arquivos.filter((a) => !a.antigo && !a.sumiu);
  const guardados = m.arquivos.filter((a) => a.antigo || a.sumiu);
  const prontos = atuais.filter((a) => a.fatiado);
  const foraDaFila = prontos.filter((a) => !a.naFila);
  const certas = m.impressoes.filter((i) => i.status !== "falha");
  const semLista = certas.filter((i) => !i.listaId).map((i) => i.id);
  const gastoCents = m.impressoes.reduce((s, i) => s + i.custoTotalCents, 0);

  return (
    <>
      <Link href="/catalogo" className="text-sm text-zinc-400 hover:text-zinc-100">
        ← Catálogo
      </Link>

      <div className="mt-4 grid items-start gap-8 md:grid-cols-[320px_1fr]">
        <div className="space-y-3">
          <Placa
            src={m.capa?.src ?? null}
            alt={m.nome}
            cobrir={m.capa !== null && m.capa.tipo !== "placa"}
          />
          {!m.foto && m.renders.length > 1 && (
            <GaleriaDeCapas modeloId={m.id} imagens={m.renders} atual={m.capa?.src ?? null} />
          )}
          <FotoBotao alvo="produto" id={m.id} foto={m.foto} />
        </div>

        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-zinc-50">{m.nome}</h1>
          {m.descricao && m.descricao !== m.nome && (
            <p className="mt-1 max-w-prose text-sm text-zinc-300">{m.descricao}</p>
          )}
          <p className="mt-1 text-sm text-zinc-400">
            {m.fonte ? `Modelo próprio, src/${m.fonte}.scad` : "Modelo baixado ou manual"}
            {m.categoria && `, ${m.categoria}`}
          </p>
          <p className="mt-3 text-sm text-zinc-300 tabular-nums">
            {prontos.length > 0 &&
              `Um de cada arquivo: ${formatHoras(prontos.reduce((s, a) => s + a.tempoHoras, 0))}, ${formatNumero(prontos.reduce((s, a) => s + a.gramas, 0))} g, ${formatBRL(prontos.reduce((s, a) => s + a.custoCents, 0))}. `}
            {m.impressoes.length > 0 &&
              `Até hoje: ${certas.length === 1 ? "1 impressão" : `${certas.length} impressões`}, ${formatBRL(gastoCents)}.`}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {foraDaFila.length > 0 && (
              <AcaoBotao
                acao={porNaFila.bind(null, foraDaFila.map((a) => a.id), null)}
                variant="primary"
                grande
              >
                {foraDaFila.length === 1 ? "Pôr na fila" : `Pôr os ${foraDaFila.length} na fila`}
              </AcaoBotao>
            )}
            {prontos.length > 0 && (
              <EscolherLista
                acao={porNaFila.bind(null, prontos.map((a) => a.id))}
                listas={m.listas}
                rotulo="Imprimir para uma lista"
              />
            )}
            {m.fonte && (
              <Link href={`/catalogo/${m.id}/variacao`}>
                <Button variant={prontos.length > 0 ? "secondary" : "primary"}>
                  Criar variação
                </Button>
              </Link>
            )}
            <Link href={`/produtos/${m.id}`}>
              <Button variant="ghost">
                {m.precoTabelaCents
                  ? `Preço ${formatBRL(m.precoTabelaCents)}`
                  : "Preço e venda"}
              </Button>
            </Link>
          </div>

          <h2 className={H2}>Arquivos</h2>
          {atuais.length === 0 ? (
            <p className="text-sm text-zinc-400">
              Nenhum 3MF ainda. Fatie no Bambu Studio e salve na pasta stl com o nome
              começando por <strong className="font-medium text-zinc-200">{m.fonte ?? "este modelo"}</strong>.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-800">
              {atuais.map((a) => (
                <LinhaArquivo key={a.id} arquivo={a} rolos={m.rolos} />
              ))}
            </ul>
          )}

          {guardados.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm text-zinc-400 hover:text-zinc-100">
                Versões antigas ({guardados.length})
              </summary>
              <ul className="mt-1 divide-y divide-zinc-800">
                {guardados.map((a) => (
                  <LinhaArquivo key={a.id} arquivo={a} rolos={m.rolos} />
                ))}
              </ul>
            </details>
          )}

          {variacoes > 0 && (
            <Link
              href={`/catalogo/${m.id}/variacao#variacoes`}
              className="mt-3 inline-block text-sm text-orange-400 hover:text-orange-300"
            >
              {variacoes === 1 ? "Ver a variação gerada" : `Ver as ${variacoes} variações geradas`}
            </Link>
          )}

          <div className="mt-10 mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-zinc-100">Histórico</h2>
            {semLista.length > 0 && (
              <EscolherLista
                acao={porNaLista.bind(null, semLista)}
                listas={m.listas}
                rotulo={
                  semLista.length === 1
                    ? "Pôr a impressa numa lista"
                    : `Pôr as ${semLista.length} impressas numa lista`
                }
                pequeno
              />
            )}
          </div>
          {m.impressoes.length === 0 ? (
            <p className="text-sm text-zinc-400">Nunca impresso.</p>
          ) : (
            <ul className="divide-y divide-zinc-800">
              {m.impressoes.map((i) => (
                <li key={i.id} className="grid grid-cols-[44px_1fr_auto] items-center gap-3 py-2">
                  <Placa
                    src={i.foto ?? (i.miniatura ? `/api/miniatura/${i.miniatura}` : null)}
                    cobrir={Boolean(i.foto)}
                  />
                  <div className="min-w-0 text-sm">
                    <Link
                      href={`/impressoes/${i.id}`}
                      className="text-zinc-100 hover:text-orange-400"
                    >
                      {i.nome}
                    </Link>{" "}
                    {i.status !== "sucesso" && (
                      <Badge tone={i.status === "falha" ? "danger" : "warn"}>{i.status}</Badge>
                    )}
                    <p className="text-xs text-zinc-400 tabular-nums">
                      {formatData(i.data)},{" "}
                      {i.consumos
                        .map((c) => `${c.filamento.cor} ${formatNumero(c.gramasUsadas, 1)} g`)
                        .join(" + ")}
                    </p>
                  </div>
                  <span className="text-sm text-zinc-200 tabular-nums">
                    {formatBRL(i.custoTotalCents)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <details className="mt-10">
            <summary className="cursor-pointer text-sm text-zinc-400 hover:text-zinc-100">
              Mudar nome, categoria ou arquivos
            </summary>
            <div className="mt-3 max-w-lg space-y-5">
              <ModeloEditor modelo={m} categorias={m.categorias} />
              {m.arquivos.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-zinc-400">
                    Algum arquivo é de outro modelo?
                  </p>
                  <ul className="mt-2 space-y-2">
                    {m.arquivos.map((a) => (
                      <li
                        key={a.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-sm text-zinc-300"
                      >
                        {a.nome}
                        <LigarModelo
                          arquivoId={a.id}
                          modelos={modelos}
                          rotulo="Mudar para"
                          soEste
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <AcaoBotao acao={alternarModelo.bind(null, m.id)}>
                {m.ativo ? "Esconder do catálogo" : "Mostrar no catálogo"}
              </AcaoBotao>
            </div>
          </details>
        </div>
      </div>
    </>
  );
}

function LinhaArquivo({
  arquivo: a,
  rolos,
}: {
  arquivo: ArquivoResumido & { naFila: boolean; vezes: number };
  rolos: RoloDaFila[];
}) {
  return (
    <li className="grid grid-cols-[60px_1fr] items-center gap-x-4 gap-y-2 py-3 sm:grid-cols-[60px_1fr_auto]">
      <Placa src={a.miniatura} />
      <div className="min-w-0">
        <p className="text-sm font-medium text-zinc-100">{a.nome}</p>
        {a.fatiado ? (
          <>
            <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-zinc-400 tabular-nums">
              <span>{formatHoras(a.tempoHoras)}</span>
              <span>
                {a.custoEstimado && "cerca de "}
                {formatBRL(a.custoCents)}
              </span>
              {a.vezes > 0 && (
                <span className="text-emerald-400">
                  {a.vezes === 1 ? "impresso 1 vez" : `impresso ${a.vezes} vezes`}
                </span>
              )}
              {a.sumiu && <span className="text-amber-400">saiu da pasta</span>}
            </p>
            <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-300">
              {a.partes.map((p, i) => {
                const rolo = rolos.find((r) => r.id === a.rolos[i]);
                return (
                  <span key={i} className="inline-flex items-center gap-1.5">
                    <Bolinha hex={rolo?.hex} />
                    {rolo?.nome ?? "cor a escolher"} {formatNumero(p.gramas, 1)} g
                  </span>
                );
              })}
            </p>
          </>
        ) : (
          <p className="mt-0.5 text-xs text-amber-400">
            Falta fatiar: o arquivo só tem o projeto.
          </p>
        )}
      </div>
      <div className="col-span-2 flex flex-wrap items-center gap-1 sm:col-span-1">
        {a.fatiado &&
          (a.naFila ? (
            <Badge tone="good">na fila</Badge>
          ) : (
            <AcaoBotao acao={porNaFila.bind(null, [a.id], null)} variant="secondary">
              Pôr na fila
            </AcaoBotao>
          ))}
        {a.naPasta && (
          <AcaoBotao acao={abrirNoBambu.bind(null, a.id)}>Abrir no Bambu</AcaoBotao>
        )}
      </div>
    </li>
  );
}
