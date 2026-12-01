"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { TOOLTIP_ESCURO, corDaSerie } from "@/lib/cores";
import { formatBRL } from "@/lib/money";

export type FatiaMaterial = { material: string; cents: number };

/**
 * Rosca do gasto por material, com o total no meio. É a leitura que o painel
 * pedia: quanto do dinheiro virou PLA e quanto virou PETG.
 */
export function MaterialPizzaChart({ dados }: { dados: FatiaMaterial[] }) {
  const total = dados.reduce((s, d) => s + d.cents, 0);

  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={200}>
        <PieChart>
          <Pie
            data={dados}
            dataKey="cents"
            nameKey="material"
            innerRadius={54}
            outerRadius={80}
            paddingAngle={2}
            stroke="none"
          >
            {dados.map((d, i) => (
              <Cell key={d.material} fill={corDaSerie(i)} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={TOOLTIP_ESCURO}
            formatter={(v: unknown, nome: unknown) =>
              [formatBRL(Number(v) || 0), String(nome)] as [string, string]
            }
          />
        </PieChart>
      </ResponsiveContainer>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xs text-zinc-500">total</span>
        <span className="text-sm font-semibold tabular-nums text-zinc-200">
          {formatBRL(total)}
        </span>
      </div>
    </div>
  );
}
