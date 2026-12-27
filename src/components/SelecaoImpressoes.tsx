"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { porNaLista } from "@/actions/listas";
import type { ListaOpt } from "@/lib/catalogo";
import { EscolherLista } from "./EscolherLista";

const Contexto = createContext<{
  marcados: Set<string>;
  marcar: (ids: string[], sim: boolean) => void;
}>({ marcados: new Set(), marcar: () => {} });

/**
 * Marcar várias impressões no Histórico e pôr todas numa lista. O que se marca
 * sobrevive à troca de filtro, então dá para juntar o resultado de duas buscas.
 */
export function SelecaoImpressoes({
  visiveis,
  listas,
  children,
}: {
  /** As que estão na tela agora, para o "marcar todas". */
  visiveis: string[];
  listas: ListaOpt[];
  children: ReactNode;
}) {
  const [marcados, setMarcados] = useState<Set<string>>(new Set());

  function marcar(ids: string[], sim: boolean) {
    setMarcados((m) => {
      const novo = new Set(m);
      for (const id of ids) {
        if (sim) novo.add(id);
        else novo.delete(id);
      }
      return novo;
    });
  }

  const faltam = visiveis.filter((id) => !marcados.has(id)).length;

  return (
    <Contexto.Provider value={{ marcados, marcar }}>
      {children}
      {marcados.size > 0 && (
        <div className="sticky bottom-4 z-20 mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm shadow-xl shadow-black/50">
          <span className="font-medium text-zinc-100 tabular-nums">
            {marcados.size === 1 ? "1 marcada" : `${marcados.size} marcadas`}
          </span>
          {faltam > 0 && (
            <button
              type="button"
              onClick={() => marcar(visiveis, true)}
              className="text-orange-400 hover:underline"
            >
              Marcar as {visiveis.length} da tela
            </button>
          )}
          <button
            type="button"
            onClick={() => setMarcados(new Set())}
            className="text-zinc-400 hover:text-zinc-100"
          >
            Desmarcar
          </button>
          <span className="ml-auto">
            <EscolherLista
              acao={porNaLista.bind(null, [...marcados])}
              listas={listas}
              aoTerminar={() => setMarcados(new Set())}
            />
          </span>
        </div>
      )}
    </Contexto.Provider>
  );
}

export function MarcarImpressao({ id, nome }: { id: string; nome: string }) {
  const { marcados, marcar } = useContext(Contexto);
  return (
    <input
      type="checkbox"
      aria-label={`Marcar ${nome}`}
      checked={marcados.has(id)}
      onChange={(e) => marcar([id], e.target.checked)}
      className="size-4 cursor-pointer accent-orange-600"
    />
  );
}
