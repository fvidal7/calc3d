import Link from "next/link";
import { notFound } from "next/navigation";
import { arquivarLista, excluirLista, porNaLista } from "@/actions/listas";
import { AcaoBotao } from "@/components/AcaoBotao";
import { AdicionarNaLista } from "@/components/AdicionarNaLista";
import { AtualizarSozinho } from "@/components/AtualizarSozinho";
import { CartaoConfirmar } from "@/components/CartaoConfirmar";
import { ListaEditor } from "@/components/ListaEditor";
import { Placa } from "@/components/Placa";
import { Bolinha } from "@/components/Rolos";
import { getLista } from "@/lib/catalogo";
import { formatBRL, formatDia, formatHoras, formatNumero } from "@/lib/money";
import { sincronizarPasta } from "@/lib/pasta";

export const dynamic = "force-dynamic";

const H2 = "mt-10 mb-3 text-base font-semibold text-zinc-100";

export default async function ListaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await sincronizarPasta();
  const l = await getLista(id);
  if (!l) notFound();

  const prontos = l.feitos.filter((i) => !i.falhou).length;
  const total = l.faltam.length + prontos;
  const horas = l.faltam.reduce((s, i) => s + i.arquivo.tempoHoras, 0);
  const gastoCents = l.feitos.reduce((s, i) => s + i.custoCents, 0);

  return (
    <>
      <AtualizarSozinho />
      <Link href="/listas" className="text-sm text-zinc-400 hover:text-zinc-100">
        ← Listas
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-50">{l.nome}</h1>
          {l.nota && <p className="mt-1 max-w-prose text-sm text-zinc-300">{l.nota}</p>}
          <p className="mt-1 text-sm text-zinc-400 tabular-nums">
            {total === 0
              ? "Vazia. Junte aqui o que já imprimiu e o que falta imprimir."
              : `${prontos} de ${total} impressos${gastoCents > 0 ? `, ${formatBRL(gastoCents)}` : ""}${l.faltam.length > 0 ? `. Faltam ${formatHoras(horas)}.` : "."}`}
          </p>
        </div>
        <AdicionarNaLista
          listaId={l.id}
          impressas={l.impressas}
          arquivos={l.arquivos}
          destaque={total === 0}
        />
      </div>

      {(l.material.length > 0 || l.semRolo > 0) && (
        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {l.material.map((r) => {
            const falta = r.precisa - (r.acabado ? 0 : r.pesoRestanteG);
            return (
              <li key={r.id} className="flex items-center gap-2 text-zinc-300 tabular-nums">
                <Bolinha hex={r.hex} />
                {r.nome}: precisa de {formatNumero(r.precisa)} g
                {falta > 0 ? (
                  <span className="text-amber-400">faltam {formatNumero(falta)} g no rolo</span>
                ) : (
                  <span className="text-zinc-400">tem {formatNumero(r.pesoRestanteG)} g</span>
                )}
              </li>
            );
          })}
          {l.semRolo > 0 && (
            <li className="flex items-center gap-2 text-amber-200 tabular-nums">
              <Bolinha hex={null} />
              {formatNumero(l.semRolo, l.semRolo < 10 ? 1 : 0)} g sem cor escolhida
            </li>
          )}
        </ul>
      )}

      {l.faltam.length > 0 && (
        <>
          <h2 className={H2}>Falta imprimir</h2>
          <div className="space-y-3">
            {l.faltam.map((i) => (
              <CartaoConfirmar
                key={i.id}
                item={{ ...i, lista: null }}
                contexto={l.contexto}
                modelos={l.modelos}
              />
            ))}
          </div>
        </>
      )}

      {l.feitos.length > 0 && (
        <>
          <h2 className={H2}>Impressos</h2>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {l.feitos.map((i) => (
              <li
                key={i.id}
                className="grid grid-cols-[48px_1fr_auto] items-center gap-3 rounded-lg bg-zinc-900/50 p-2"
              >
                <Placa src={i.imagem} cobrir={i.foto} />
                <div className="min-w-0 text-sm">
                  <Link
                    href={`/impressoes/${i.id}`}
                    className="line-clamp-2 text-zinc-200 hover:text-orange-400"
                  >
                    {i.nome}
                  </Link>
                  <span
                    className={`text-xs tabular-nums ${i.falhou ? "text-red-300" : "text-emerald-400"}`}
                  >
                    {i.falhou && "falhou, "}
                    {formatDia(i.data)}, {formatBRL(i.custoCents)}
                  </span>
                </div>
                <AcaoBotao
                  acao={porNaLista.bind(null, [i.id], null)}
                  aviso={`${i.nome} saiu da lista e continua no histórico.`}
                >
                  Tirar
                </AcaoBotao>
              </li>
            ))}
          </ul>
        </>
      )}

      <details className="mt-10">
        <summary className="cursor-pointer text-sm text-zinc-400 hover:text-zinc-100">
          Mudar nome, arquivar ou excluir
        </summary>
        <div className="mt-3 max-w-lg space-y-4">
          <ListaEditor lista={l} />
          <div className="flex gap-2">
            <AcaoBotao acao={arquivarLista.bind(null, l.id)} variant="secondary">
              {l.arquivada ? "Reabrir lista" : "Arquivar lista"}
            </AcaoBotao>
            <AcaoBotao
              acao={excluirLista.bind(null, l.id)}
              variant="danger"
              confirmar={`Excluir "${l.nome}"? O que falta imprimir sai da fila. O que já foi impresso continua no histórico.`}
            >
              Excluir lista
            </AcaoBotao>
          </div>
        </div>
      </details>
    </>
  );
}
