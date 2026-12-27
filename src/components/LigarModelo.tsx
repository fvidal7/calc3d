"use client";

import { useState, useTransition } from "react";
import { ligarModelo } from "@/actions/catalogo";
import { useAviso } from "./Aviso";

/**
 * "De qual modelo é este arquivo?" Só aparece quando o nome não disse. A resposta
 * vale para a leva toda, então se faz uma vez.
 */
export function LigarModelo({
  arquivoId,
  modelos,
  rotulo = "De qual modelo é?",
  soEste = false,
}: {
  arquivoId: string;
  modelos: { id: string; nome: string }[];
  rotulo?: string;
  soEste?: boolean;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const avisar = useAviso();

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <select
        aria-label={rotulo}
        value=""
        disabled={pendente}
        onChange={(e) => {
          const alvo = e.target.value;
          setErro(null);
          iniciar(async () => {
            const r = await ligarModelo(arquivoId, alvo, soEste);
            if (r?.erro) setErro(r.erro);
            else if (r?.aviso) avisar({ texto: r.aviso });
          });
        }}
        className="max-w-56 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-300 outline-none hover:border-zinc-500 focus:border-orange-500"
      >
        <option value="" disabled>
          {pendente ? "Ligando..." : rotulo}
        </option>
        <option value="novo">+ Criar um modelo novo</option>
        {modelos.map((m) => (
          <option key={m.id} value={m.id}>
            {m.nome}
          </option>
        ))}
      </select>
      {erro && <span className="text-xs text-red-400">{erro}</span>}
    </span>
  );
}
