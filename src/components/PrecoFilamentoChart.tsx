"use client";

import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TOOLTIP_ESCURO, corDaSerie } from "@/lib/cores";
import type { PontoPreco } from "@/lib/historicoPreco";
import { formatBRL, formatData } from "@/lib/money";

/** "mai/26" — o pt-BR devolveria "mai. de 26", que não cabe no eixo. */
function formatMesAno(t: number): string {
  const d = new Date(t);
  const mes = d
    .toLocaleDateString("pt-BR", { month: "short" })
    .replace(".", "");
  return `${mes}/${String(d.getFullYear()).slice(-2)}`;
}

/** No máximo este tanto de rótulos no eixo do tempo. */
const MAX_ROTULOS = 6;

/**
 * Eixo do tempo em começos de mês, e o domínio esticado até o mês seguinte.
 *
 * Sem ticks explícitos o Recharts usa os valores de CADA série como rótulo:
 * sete compras viram sete rótulos, fora de ordem e com "mai/26" repetido.
 */
function eixoDoTempo(pontos: PontoPreco[]): {
  ticks: number[];
  dominio: [number, number];
} {
  const tempos = pontos.map((p) => p.t);
  const primeiro = new Date(Math.min(...tempos));
  const ultimo = new Date(Math.max(...tempos));

  const cursor = new Date(primeiro.getFullYear(), primeiro.getMonth(), 1);
  const fim = new Date(ultimo.getFullYear(), ultimo.getMonth() + 1, 1);

  const meses: number[] = [];
  while (cursor < fim) {
    meses.push(cursor.getTime());
    cursor.setMonth(cursor.getMonth() + 1);
  }

  const passo = Math.ceil(meses.length / MAX_ROTULOS);
  return {
    ticks: meses.filter((_, i) => i % passo === 0),
    dominio: [meses[0], fim.getTime()],
  };
}

/**
 * Preço pago por quilo ao longo do tempo, um símbolo por compra e uma cor por
 * fornecedor. Dispersão em vez de linha porque compra não é série contínua: são
 * eventos, e o que interessa é onde cada ponto cai em relação à média (a linha
 * tracejada) e aos pontos das outras lojas.
 */
export function PrecoFilamentoChart({
  pontos,
  fornecedores,
  mediaCents,
}: {
  pontos: PontoPreco[];
  fornecedores: string[];
  mediaCents: number;
}) {
  const { ticks, dominio } = eixoDoTempo(pontos);

  return (
    <div>
      <ResponsiveContainer width="100%" height={260}>
        <ScatterChart margin={{ top: 8, right: 12, bottom: 0, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={dominio}
            ticks={ticks}
            stroke="#71717a"
            fontSize={12}
            tickLine={false}
            axisLine={false}
            tickFormatter={formatMesAno}
          />
          <YAxis
            dataKey="custoKgCents"
            type="number"
            domain={["auto", "auto"]}
            stroke="#71717a"
            fontSize={12}
            tickLine={false}
            axisLine={false}
            width={64}
            tickFormatter={(v: number) => `R$ ${Math.round(v / 100)}`}
          />

          {mediaCents > 0 && (
            <ReferenceLine
              y={mediaCents}
              stroke="#a1a1aa"
              strokeDasharray="4 4"
              label={{
                value: `média ${formatBRL(mediaCents)}/kg`,
                position: "insideTopRight",
                fill: "#a1a1aa",
                fontSize: 11,
              }}
            />
          )}

          <Tooltip
            contentStyle={TOOLTIP_ESCURO}
            labelStyle={{ color: "#a1a1aa" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as PontoPreco;
              return (
                <div style={TOOLTIP_ESCURO} className="px-3 py-2">
                  <p className="font-medium text-zinc-100">
                    {formatBRL(p.custoKgCents)}/kg
                  </p>
                  <p className="mt-0.5 text-zinc-400">
                    {p.marca} {p.material} {p.cor}
                  </p>
                  <p className="text-zinc-500">
                    {p.fornecedor} · {formatData(p.data)}
                  </p>
                  {p.custoKgCents !== p.precoKgCents && (
                    <p className="text-zinc-500">
                      {formatBRL(p.precoKgCents)}/kg sem o frete
                    </p>
                  )}
                </div>
              );
            }}
          />

          {fornecedores.map((fornecedor, i) => (
            <Scatter
              key={fornecedor}
              name={fornecedor}
              data={pontos.filter((p) => p.fornecedor === fornecedor)}
              fill={corDaSerie(i)}
              // Liga os pontos da mesma loja: dá para ver se ela subiu o preço.
              line={{ stroke: corDaSerie(i), strokeWidth: 1.5 }}
              lineType="joint"
            />
          ))}
        </ScatterChart>
      </ResponsiveContainer>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {fornecedores.map((fornecedor, i) => (
          <span
            key={fornecedor}
            className="flex items-center gap-1.5 text-xs text-zinc-400"
          >
            <span
              className="size-2.5 rounded-full"
              style={{ backgroundColor: corDaSerie(i) }}
            />
            {fornecedor}
          </span>
        ))}
      </div>
    </div>
  );
}
