"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const INTERVALO_MS = 20_000;

/**
 * Faz o arquivo recém-fatiado aparecer sem recarregar: a tela se refaz ao voltar
 * para a janela e, enquanto está à vista, a cada vinte segundos. Escondida, não
 * pergunta nada.
 */
export function AtualizarSozinho({ intervaloMs = INTERVALO_MS }: { intervaloMs?: number }) {
  const router = useRouter();

  useEffect(() => {
    const atualizar = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const t = setInterval(atualizar, intervaloMs);
    window.addEventListener("focus", atualizar);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", atualizar);
    };
  }, [router, intervaloMs]);

  return null;
}
