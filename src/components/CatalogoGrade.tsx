"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Catalogo } from "@/lib/catalogo";
import { formatBRL, formatHoras } from "@/lib/money";
import { bateBusca } from "@/lib/nomes";
import { LigarModelo } from "./LigarModelo";
import { Placa } from "./Placa";
import { inputCls } from "./ui";

const TODOS = "Todos";
const OUTROS = "Outros";

const SITUACOES = [
  { valor: "", label: "Tudo" },
  { valor: "pronto", label: "Pronto para imprimir" },
  { valor: "impresso", label: "Já imprimi" },
  { valor: "nunca", label: "Pronto, nunca imprimi" },
  { valor: "fatiar", label: "Falta fatiar" },
] as const;

/**
 * A grade do catálogo. A busca filtra a cada tecla, no navegador: a lista inteira
 * já está aqui, e esperar o servidor (ou um botão "Filtrar") só atrapalharia.
 */
export function CatalogoGrade({ modelos, semModelo, opcoes }: Catalogo) {
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState(TODOS);
  const [situacao, setSituacao] = useState("");

  // O filtro mora na URL para "voltar" da ficha cair no mesmo lugar. Lido depois
  // de montar, senão o HTML do servidor e o do navegador discordariam.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setBusca(p.get("q") ?? "");
    setCategoria(p.get("cat") ?? TODOS);
    setSituacao(p.get("s") ?? "");
  }, []);

  function guardar(q: string, cat: string, s: string) {
    setBusca(q);
    setCategoria(cat);
    setSituacao(s);
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (cat !== TODOS) p.set("cat", cat);
    if (s) p.set("s", s);
    window.history.replaceState(null, "", p.size ? `?${p}` : window.location.pathname);
  }

  const categorias = useMemo(() => {
    const nomes = [...new Set(modelos.flatMap((m) => m.categoria ?? []))].sort((a, b) =>
      a.localeCompare(b, "pt-BR"),
    );
    return [TODOS, ...nomes, ...(modelos.some((m) => !m.categoria) ? [OUTROS] : [])];
  }, [modelos]);

  const visiveis = modelos.filter(
    (m) =>
      (categoria === TODOS || (m.categoria ?? OUTROS) === categoria) &&
      (situacao === "" ||
        (situacao === "pronto" && m.prontos > 0) ||
        (situacao === "impresso" && m.impressoes > 0) ||
        (situacao === "nunca" && m.prontos > 0 && m.impressoes === 0) ||
        (situacao === "fatiar" && m.prontos === 0)) &&
      bateBusca(m.busca, busca),
  );

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          autoFocus
          aria-label="Buscar no catálogo"
          placeholder="Buscar por nome, cor ou arquivo"
          value={busca}
          onChange={(e) => guardar(e.target.value, categoria, situacao)}
          className={`${inputCls} min-w-60 flex-1 rounded-lg px-4 py-3 text-base`}
        />
        <select
          aria-label="Situação"
          value={situacao}
          onChange={(e) => guardar(busca, categoria, e.target.value)}
          className={`${inputCls} max-w-56 rounded-lg`}
        >
          {SITUACOES.map((s) => (
            <option key={s.valor} value={s.valor}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {categorias.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={c === categoria}
            onClick={() => guardar(busca, c, situacao)}
            className={`rounded-full border px-3.5 py-1.5 text-sm transition ${
              c === categoria
                ? "border-zinc-100 bg-zinc-100 text-zinc-950"
                : "border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-100"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {semModelo.length > 0 && !busca && categoria === TODOS && situacao === "" && (
        <section className="mt-6 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
          <h2 className="text-sm font-semibold text-zinc-100">
            Arquivos que o nome não diz de qual modelo são
          </h2>
          <ul className="mt-3 divide-y divide-zinc-800">
            {semModelo.map((g) => (
              <li
                key={g.leva}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5"
              >
                <span className="flex -space-x-3">
                  {g.arquivos.slice(0, 4).map((a) => (
                    <Placa
                      key={a.id}
                      src={a.miniatura}
                      className="size-11 ring-2 ring-zinc-900"
                    />
                  ))}
                </span>
                <span className="min-w-0 flex-1 text-sm text-zinc-200">
                  {g.nome}
                  <span className="block text-xs text-zinc-400">
                    {g.arquivos.length === 1 ? "1 arquivo" : `${g.arquivos.length} arquivos`}
                  </span>
                </span>
                <LigarModelo arquivoId={g.arquivos[0].id} modelos={opcoes} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <p aria-live="polite" className="mt-6 mb-3 text-sm text-zinc-400">
        {visiveis.length === 1 ? "1 modelo" : `${visiveis.length} modelos`}
      </p>

      {visiveis.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-800 px-6 py-12 text-center text-sm text-zinc-400">
          Nenhum modelo com esse filtro.{" "}
          <button
            type="button"
            onClick={() => guardar("", TODOS, "")}
            className="text-orange-400 hover:underline"
          >
            Limpar
          </button>
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
          {visiveis.map((m) => (
            <li key={m.id}>
              <Link href={`/catalogo/${m.id}`} className="group block outline-none">
                <Placa
                  src={m.capa?.src ?? null}
                  cobrir={m.capa !== null && m.capa.tipo !== "placa"}
                  className="outline-orange-500 group-hover:outline-2 group-focus-visible:outline-2"
                />
                <span className="mt-2 block text-sm font-medium text-zinc-100">
                  {m.nome}
                </span>
                <span className="mt-0.5 block text-xs text-zinc-400 tabular-nums">
                  {m.prontos > 0
                    ? `${m.prontos > 1 ? `${m.prontos} arquivos, ` : ""}${formatHoras(m.tempoHoras)}, ${formatBRL(m.custoCents)}`
                    : "falta fatiar"}
                </span>
                {m.impressoes > 0 && (
                  <span className="mt-0.5 block text-xs text-emerald-400">
                    {m.impressoes === 1 ? "impresso 1 vez" : `${m.impressoes} impressões`}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
