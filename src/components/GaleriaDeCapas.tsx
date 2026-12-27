"use client";

import { useState, useTransition } from "react";
import { escolherCapa } from "@/actions/catalogo";
import { Placa } from "./Placa";

/** Os outros renders do modelo. Clicar troca a capa. */
export function GaleriaDeCapas({
  modeloId,
  imagens,
  atual,
}: {
  modeloId: string;
  imagens: { nome: string; url: string }[];
  atual: string | null;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  return (
    <div>
      <ul className={`grid grid-cols-5 gap-2 ${pendente ? "opacity-60" : ""}`}>
        {imagens.map((i) => (
          <li key={i.nome}>
            <button
              type="button"
              aria-label={`Usar ${i.nome} como capa`}
              aria-pressed={i.url === atual}
              disabled={pendente}
              onClick={() =>
                iniciar(async () => {
                  const r = await escolherCapa(modeloId, i.nome);
                  setErro(r?.erro ?? null);
                })
              }
              className="block w-full"
            >
              <Placa
                src={i.url}
                cobrir
                className={`outline-orange-500 hover:outline-2 ${i.url === atual ? "outline-2" : ""}`}
              />
            </button>
          </li>
        ))}
      </ul>
      {erro && <p className="mt-1 text-xs text-red-400">{erro}</p>}
    </div>
  );
}
