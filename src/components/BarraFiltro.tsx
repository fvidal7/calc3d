"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type FormEvent, type ReactNode } from "react";
import { Button } from "./ui";

/** Tempo de digitar a próxima letra; menos que isso consultaria a cada tecla. */
const ESPERA_MS = 250;

/**
 * Moldura das barras de filtro. Filtra sozinha a cada mudança, sem botão: o
 * recorte vai para a URL, então recarregar não perde nada e o CSV aponta para a
 * mesma consulta que está na tela.
 */
export function BarraFiltro({
  children,
  limparHref,
  temFiltro,
  exportHref,
}: {
  children: ReactNode;
  limparHref: string;
  temFiltro: boolean;
  exportHref: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const router = useRouter();
  const pathname = usePathname();
  const [pendente, iniciar] = useTransition();

  useEffect(() => () => clearTimeout(espera.current), []);

  function filtrar() {
    clearTimeout(espera.current);
    if (!form.current) return;
    const p = new URLSearchParams();
    for (const [chave, valor] of new FormData(form.current)) {
      if (typeof valor === "string" && valor) p.append(chave, valor);
    }
    iniciar(() => router.replace(`${pathname}?${p}`, { scroll: false }));
  }

  function mudou(e: FormEvent) {
    clearTimeout(espera.current);
    const digitando = e.target instanceof HTMLInputElement && e.target.type !== "checkbox";
    // Mesmo sem digitação espera um instante: escolher "período personalizado"
    // ainda vai pôr os campos de data na tela.
    espera.current = setTimeout(filtrar, digitando ? ESPERA_MS : 0);
  }

  return (
    <form
      ref={form}
      method="get"
      onChange={mudou}
      onSubmit={(e) => {
        e.preventDefault();
        filtrar();
      }}
      className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4"
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {temFiltro && (
          // Recarrega de propósito: é o que devolve todos os campos ao vazio.
          <a href={limparHref}>
            <Button type="button" variant="ghost" className="px-3 py-1.5">
              Limpar filtros
            </Button>
          </a>
        )}
        <span aria-live="polite" className="text-xs text-zinc-400">
          {pendente && "Filtrando..."}
        </span>
        <a href={exportHref} download className="ml-auto">
          <Button type="button" variant="ghost" className="px-3 py-1.5">
            Exportar CSV
          </Button>
        </a>
      </div>
    </form>
  );
}
