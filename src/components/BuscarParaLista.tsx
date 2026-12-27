"use client";

import { useState, useTransition } from "react";
import { porNaFila } from "@/actions/fila";
import { formatHoras } from "@/lib/money";
import { bateBusca } from "@/lib/nomes";
import { Placa } from "./Placa";
import { Button, inputCls } from "./ui";

type Disponivel = {
  id: string;
  nome: string;
  modelo: string | null;
  miniatura: string | null;
  tempoHoras: number;
  busca: string;
};

const SEM_BUSCA = 6;

/**
 * Procurar e pôr na lista sem sair dela. Sem nada digitado mostra os arquivos
 * mais novos, que costumam ser os que se acabou de fatiar para esta lista.
 */
export function BuscarParaLista({
  listaId,
  disponiveis,
}: {
  listaId: string;
  disponiveis: Disponivel[];
}) {
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const achados = disponiveis.filter((a) => bateBusca(a.busca, busca));
  const visiveis = busca.trim() ? achados : achados.slice(0, SEM_BUSCA);

  function por(ids: string[]) {
    iniciar(async () => {
      const r = await porNaFila(ids, listaId);
      setErro(r?.erro ?? null);
    });
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label="Buscar arquivo para a lista"
          placeholder="Buscar arquivo ou modelo"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className={`${inputCls} min-w-56 flex-1`}
        />
        {busca.trim() && achados.length > 1 && (
          <Button
            type="button"
            variant="secondary"
            disabled={pendente}
            onClick={() => por(achados.map((a) => a.id))}
          >
            Pôr os {achados.length}
          </Button>
        )}
      </div>
      {erro && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {erro}
        </p>
      )}
      {visiveis.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-400">
          Nenhum arquivo pronto com esse nome. Só entra na lista o que já foi fatiado.
        </p>
      ) : (
        <ul
          className={`mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 ${pendente ? "opacity-60" : ""}`}
        >
          {visiveis.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                disabled={pendente}
                onClick={() => por([a.id])}
                className="grid w-full grid-cols-[48px_1fr_auto] items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-900/70 p-2 text-left transition hover:border-orange-600"
              >
                <Placa src={a.miniatura} />
                <span className="min-w-0 text-sm">
                  <span className="block truncate text-zinc-100">{a.nome}</span>
                  <span className="block truncate text-xs text-zinc-400">
                    {formatHoras(a.tempoHoras)}
                    {a.modelo && `, ${a.modelo}`}
                  </span>
                </span>
                <span aria-hidden="true" className="pr-2 text-lg text-orange-400">
                  +
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
