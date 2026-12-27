"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { ActionState } from "@/lib/actionState";
import { useAviso } from "./Aviso";
import { Button } from "./ui";

/**
 * Botão que dispara uma server action já vinculada ao id do registro
 * (via `.bind(null, id)` no server component) e exibe o erro devolvido.
 */
export function AcaoBotao({
  acao,
  confirmar,
  children,
  variant = "ghost",
  grande = false,
  aviso,
}: {
  acao: () => Promise<ActionState>;
  confirmar?: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  /** Ação principal da tela, no tamanho dos outros botões. */
  grande?: boolean;
  /** Dito no rodapé quando dá certo e nada muda na tela em que se clicou. */
  aviso?: string;
}) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const avisar = useAviso();

  return (
    <span className="relative inline-flex flex-col items-end">
      <Button
        type="button"
        variant={variant}
        disabled={pendente}
        className={grande ? "" : "px-2.5 py-1 text-xs"}
        onClick={() => {
          if (confirmar && !window.confirm(confirmar)) return;
          setErro(null);
          iniciar(async () => {
            const r = await acao();
            if (r?.erro) setErro(r.erro);
            else if (aviso) avisar({ texto: aviso });
          });
        }}
      >
        {pendente ? "..." : children}
      </Button>
      {erro && (
        <span className="absolute top-full right-0 z-20 mt-1 w-64 rounded-md border border-red-900 bg-red-950 p-2 text-xs text-red-300 shadow-lg">
          {erro}
          <button
            type="button"
            onClick={() => setErro(null)}
            className="mt-1 block font-medium text-red-400 underline"
          >
            fechar
          </button>
        </span>
      )}
    </span>
  );
}
