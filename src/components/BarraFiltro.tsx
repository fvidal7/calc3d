import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "./ui";

/**
 * Moldura das barras de filtro. Todas são `method="get"`: o recorte fica na
 * URL, então recarregar não perde nada e o botão de CSV pode apontar para a
 * mesma consulta que está na tela.
 *
 * Sem "use client" de propósito — é usada tanto por páginas do servidor quanto
 * de dentro do filtro de impressões, que precisa de estado.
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
  return (
    <form
      method="get"
      className="mb-6 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4"
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-4">
        <Button type="submit" variant="secondary">
          Filtrar
        </Button>
        {temFiltro && (
          <Link href={limparHref}>
            <Button type="button" variant="ghost">
              Limpar
            </Button>
          </Link>
        )}
        <a href={exportHref} download className="ml-auto">
          <Button type="button" variant="ghost">
            Exportar CSV
          </Button>
        </a>
      </div>
    </form>
  );
}
