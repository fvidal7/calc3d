import Link from "next/link";
import { projetoParaLista } from "@/actions/listas";
import { AcaoBotao } from "@/components/AcaoBotao";
import { NovaLista } from "@/components/NovaLista";
import { Placa } from "@/components/Placa";
import { getListas, type ResumoDaLista } from "@/lib/catalogo";
import { formatBRL, formatHoras } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function ListasPage() {
  const { listas, projetos } = await getListas();
  const abertas = listas.filter((l) => !l.arquivada);
  const arquivadas = listas.filter((l) => l.arquivada);

  return (
    <>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-50">Listas</h1>
          <p className="mt-1 text-sm text-zinc-400">
            O que imprimir para um presente, uma encomenda, um conserto.
          </p>
        </div>
        <NovaLista />
      </header>

      {abertas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-800 px-6 py-12 text-center text-sm text-zinc-400">
          Nenhuma lista aberta. Dê um nome ali em cima para começar.
        </p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {abertas.map((l) => (
            <Resumo key={l.id} lista={l} />
          ))}
        </ul>
      )}

      {projetos.length > 0 && (
        <section className="mt-10">
          <h2 className="text-base font-semibold text-zinc-100">Projetos antigos abertos</h2>
          <p className="mt-1 max-w-prose text-sm text-zinc-400">
            Viram lista com as impressões que já têm. O projeto continua em Vendas.
          </p>
          <ul className="mt-3 divide-y divide-zinc-800">
            {projetos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                <Link
                  href={`/projetos/${p.id}`}
                  className="flex-1 text-zinc-200 hover:text-orange-400"
                >
                  {p.nome}
                  <span className="ml-3 text-xs text-zinc-400 tabular-nums">
                    {p.impressoes === 1 ? "1 impressão" : `${p.impressoes} impressões`}
                  </span>
                </Link>
                <AcaoBotao acao={projetoParaLista.bind(null, p.id)} variant="secondary">
                  Virar lista
                </AcaoBotao>
              </li>
            ))}
          </ul>
        </section>
      )}

      {arquivadas.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-sm text-zinc-400 hover:text-zinc-100">
            Arquivadas ({arquivadas.length})
          </summary>
          <ul className="mt-3 grid gap-4 lg:grid-cols-2">
            {arquivadas.map((l) => (
              <Resumo key={l.id} lista={l} />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function Resumo({ lista: l }: { lista: ResumoDaLista }) {
  const pct = l.total > 0 ? (l.feitos / l.total) * 100 : 0;
  return (
    <li>
      <Link
        href={`/listas/${l.id}`}
        className="block rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 transition hover:border-zinc-600"
      >
        <span className="flex items-start justify-between gap-4">
          <span className="min-w-0">
            <span className="block font-medium text-zinc-50">{l.nome}</span>
            <span className="mt-0.5 block text-sm text-zinc-400 tabular-nums">
              {l.total === 0
                ? "Vazia"
                : l.feitos === l.total
                  ? `Tudo impresso, ${formatBRL(l.gastoCents)}`
                  : `${l.feitos} de ${l.total}, faltam ${formatHoras(l.faltamHoras)}`}
            </span>
          </span>
          <span className="flex shrink-0 -space-x-3">
            {/* A mesma placa impressa duas vezes repete a imagem. */}
            {l.imagens.map((src, i) => (
              <Placa key={i} src={src} className="size-11 ring-2 ring-zinc-900" />
            ))}
          </span>
        </span>
        <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-zinc-800">
          <span
            className="block h-full rounded-full bg-emerald-500"
            style={{ width: `${pct}%` }}
          />
        </span>
      </Link>
    </li>
  );
}
