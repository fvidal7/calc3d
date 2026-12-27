"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { porNaFila } from "@/actions/fila";
import { useAviso } from "./Aviso";
import { Button, inputCls } from "./ui";

/** "Pôr na lista...": os arquivos entram na fila marcados com a lista escolhida. */
export function AdicionarALista({
  arquivoIds,
  listas,
}: {
  arquivoIds: string[];
  listas: { id: string; nome: string }[];
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const avisar = useAviso();

  if (listas.length === 0) {
    return (
      <Link href="/listas">
        <Button variant="secondary">Criar uma lista</Button>
      </Link>
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      <select
        aria-label="Pôr numa lista"
        value=""
        disabled={pendente}
        onChange={(e) => {
          const lista = listas.find((l) => l.id === e.target.value);
          if (!lista) return;
          iniciar(async () => {
            const r = await porNaFila(arquivoIds, lista.id);
            setErro(r?.erro ?? null);
            if (r?.ok) avisar({ texto: `Entrou em "${lista.nome}".` });
          });
        }}
        className={`${inputCls} max-w-48`}
      >
        <option value="" disabled>
          {pendente ? "Pondo..." : "Pôr numa lista"}
        </option>
        {listas.map((l) => (
          <option key={l.id} value={l.id}>
            {l.nome}
          </option>
        ))}
      </select>
      {erro && <span className="text-xs text-red-400">{erro}</span>}
    </span>
  );
}
