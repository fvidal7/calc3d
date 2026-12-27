"use client";

import { useEffect, useRef, useState } from "react";
import { definirCor } from "@/actions/filamentos";

/** O quadradinho com a cor do rolo. Clicar abre o seletor do sistema. */
export function CorDoRolo({
  id,
  hex,
  nome,
}: {
  id: string;
  hex: string | null;
  nome: string;
}) {
  const [cor, setCor] = useState(hex ?? "#808080");
  const input = useRef<HTMLInputElement>(null);

  // O `change` nativo só dispara ao fechar o seletor. O onChange do React dispara
  // a cada movimento do mouse, e gravaria dezenas de vezes.
  useEffect(() => {
    const el = input.current;
    const gravar = () => void definirCor(id, el!.value);
    el?.addEventListener("change", gravar);
    return () => el?.removeEventListener("change", gravar);
  }, [id]);

  return (
    <input
      ref={input}
      type="color"
      value={cor}
      onChange={(e) => setCor(e.target.value)}
      aria-label={`Cor do rolo ${nome}`}
      title="Clique para acertar a cor"
      className="size-7 cursor-pointer rounded-md border border-zinc-700 bg-zinc-900 p-0.5"
    />
  );
}
