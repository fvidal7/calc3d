"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CORES_CUSTO, TOOLTIP_ESCURO, type ChaveCusto } from "@/lib/cores";
import { formatBRL } from "@/lib/money";

export type MesDoGrafico = {
  mes: string;
  filamento: number;
  energia: number;
  maquina: number;
  extra: number;
};

/** Ordem das camadas, de baixo para cima na barra. */
const CAMADAS: ChaveCusto[] = ["filamento", "energia", "maquina", "extra"];

/**
 * Gasto mês a mês, empilhado por componente de custo. Empilhar em vez de somar
 * responde a pergunta que interessa: o mês caro foi caro por filamento ou por
 * energia?
 */
export function GastoMensalChart({ dados }: { dados: MesDoGrafico[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={dados} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
        <XAxis
          dataKey="mes"
          stroke="#71717a"
          fontSize={12}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          stroke="#71717a"
          fontSize={12}
          tickLine={false}
          axisLine={false}
          width={60}
          tickFormatter={(v: number) => `R$ ${Math.round(v / 100)}`}
        />
        <Tooltip
          cursor={{ fill: "#27272a80" }}
          contentStyle={TOOLTIP_ESCURO}
          labelStyle={{ color: "#a1a1aa" }}
          formatter={(v: unknown, chave: unknown) =>
            [
              formatBRL(Number(v) || 0),
              CORES_CUSTO[chave as ChaveCusto]?.rotulo ?? String(chave),
            ] as [string, string]
          }
        />
        <Legend
          iconType="square"
          iconSize={9}
          wrapperStyle={{ fontSize: "0.75rem", color: "#a1a1aa" }}
          formatter={(chave: string) => (
            <span className="text-zinc-400">
              {CORES_CUSTO[chave as ChaveCusto]?.rotulo ?? chave}
            </span>
          )}
        />
        {CAMADAS.map((chave, i) => (
          <Bar
            key={chave}
            dataKey={chave}
            stackId="custo"
            fill={CORES_CUSTO[chave].hex}
            // Só o topo da pilha arredonda, senão aparecem degraus no meio.
            radius={i === CAMADAS.length - 1 ? [4, 4, 0, 0] : undefined}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
