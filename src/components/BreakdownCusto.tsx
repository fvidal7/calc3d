import { formatBRL } from "@/lib/money";

export type ItemCusto = { rotulo: string; cents: number; cor: string };

/**
 * Barra segmentada + legenda: mostra para onde foi o dinheiro do projeto.
 * Itens zerados somem, para a legenda não virar uma lista de zeros.
 */
export function BreakdownCusto({
  itens,
  totalCents,
}: {
  itens: ItemCusto[];
  totalCents: number;
}) {
  const visiveis = itens.filter((i) => i.cents > 0);

  if (totalCents <= 0 || visiveis.length === 0) {
    return (
      <p className="text-sm text-zinc-500">
        Sem custo lançado ainda. Vincule uma impressão ou uma peça.
      </p>
    );
  }

  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-zinc-800">
        {visiveis.map((i) => (
          <div
            key={i.rotulo}
            className={i.cor}
            style={{ width: `${(i.cents / totalCents) * 100}%` }}
            title={`${i.rotulo}: ${formatBRL(i.cents)}`}
          />
        ))}
      </div>

      <ul className="mt-4 space-y-2 text-sm">
        {visiveis.map((i) => (
          <li key={i.rotulo} className="flex items-baseline justify-between gap-3">
            <span className="flex items-center gap-2 text-zinc-400">
              <span className={`size-2.5 shrink-0 rounded-sm ${i.cor}`} />
              {i.rotulo}
            </span>
            <span className="flex items-baseline gap-3">
              <span className="text-xs tabular-nums text-zinc-600">
                {((i.cents / totalCents) * 100).toFixed(0)}%
              </span>
              <span className="tabular-nums text-zinc-200">
                {formatBRL(i.cents)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
