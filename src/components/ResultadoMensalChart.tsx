"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CORES_VENDA, TOOLTIP_ESCURO, type ChaveVenda } from "@/lib/cores";
import { formatBRL } from "@/lib/money";

export type MesDeVenda = {
  mes: string;
  receita: number;
  /** Custo das peças que saíram + embalagem e postagem. */
  custo: number;
  /** Taxa da plataforma + taxa fixa + imposto. */
  taxas: number;
  lucro: number;
  pedidos: number;
};

/**
 * Receita × custo, mês a mês.
 *
 * Duas barras por mês em vez de uma: a da esquerda é o que o comprador pagou,
 * a da direita é tudo que saiu — custo das peças embaixo, taxas e imposto em
 * cima. A distância entre elas é o lucro, e a linha o repete porque o olho não
 * mede diferença de altura com confiança, ainda menos quando ela é negativa.
 *
 * As três parcelas fecham a receita por construção (receita = custo + taxas +
 * lucro), então as barras não podem discordar do rodapé da tela de vendas.
 */
export function ResultadoMensalChart({ dados }: { dados: MesDeVenda[] }) {
  // Prejuízo puxa a linha para baixo de zero; sem a referência o eixo mente
  // sobre onde fica o zero.
  const tevePrejuizo = dados.some((d) => d.lucro < 0);

  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart
        data={dados}
        margin={{ top: 8, right: 8, bottom: 0, left: 8 }}
      >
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
        {tevePrejuizo && <ReferenceLine y={0} stroke="#52525b" />}
        <Tooltip
          cursor={{ fill: "#27272a80" }}
          contentStyle={TOOLTIP_ESCURO}
          labelStyle={{ color: "#a1a1aa" }}
          formatter={(v: unknown, chave: unknown) =>
            [
              formatBRL(Number(v) || 0),
              CORES_VENDA[chave as ChaveVenda]?.rotulo ?? String(chave),
            ] as [string, string]
          }
        />
        <Legend
          iconType="square"
          iconSize={9}
          wrapperStyle={{ fontSize: "0.75rem", color: "#a1a1aa" }}
          formatter={(chave: string) => (
            <span className="text-zinc-400">
              {CORES_VENDA[chave as ChaveVenda]?.rotulo ?? chave}
            </span>
          )}
        />

        <Bar
          dataKey="receita"
          stackId="entrou"
          fill={CORES_VENDA.receita.hex}
          radius={[4, 4, 0, 0]}
        />
        <Bar dataKey="custo" stackId="saiu" fill={CORES_VENDA.custo.hex} />
        <Bar
          dataKey="taxas"
          stackId="saiu"
          fill={CORES_VENDA.taxas.hex}
          radius={[4, 4, 0, 0]}
        />

        <Line
          type="monotone"
          dataKey="lucro"
          stroke={CORES_VENDA.lucro.hex}
          strokeWidth={2}
          dot={{ r: 2.5, fill: CORES_VENDA.lucro.hex, strokeWidth: 0 }}
          activeDot={{ r: 4 }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
