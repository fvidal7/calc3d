"use client";

import { useState } from "react";
import { dataParaInput } from "@/lib/money";
import { Field, Input } from "./ui";

export type ConfigPrazos = {
  prazoEntregaDias: number;
  prazoRecebimentoDias: number;
};

function daquiA(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return dataParaInput(d);
}

/**
 * Os dois prazos de um pedido: o da peça e o do dinheiro.
 *
 * Vive fora dos formulários de venda porque os dois precisam dele igual e
 * nenhum dos campos entra no cálculo do lucro — o que muda de valor enquanto
 * se digita continua sendo estado do formulário que chama.
 *
 * O prazo de entrega em branco é o normal: a maioria das vendas é
 * pronta-entrega, e um prazo inventado encheria a lista de "atrasado" sem
 * ninguém ter prometido nada. Já a previsão de recebimento só some quando o
 * dinheiro já caiu.
 */
export function PrazosVenda({ config }: { config: ConfigPrazos }) {
  const [recebido, setRecebido] = useState(true);

  return (
    <div className="space-y-3 border-t border-zinc-800 pt-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Prazo de entrega"
          hint="Encomenda: o dia que você prometeu. Vazio = pronta-entrega, sem prazo a cobrar."
        >
          <Input
            type="date"
            name="prazoEntrega"
            defaultValue={
              config.prazoEntregaDias > 0 ? daquiA(config.prazoEntregaDias) : ""
            }
          />
        </Field>

        {/* Só faz sentido para dinheiro que ainda não caiu. */}
        {!recebido && (
          <Field
            label="Previsão de recebimento"
            hint="Quando o valor cai na conta. Vazio usa o prazo das configurações, contado da data do pedido."
          >
            <Input
              type="date"
              name="previsaoRecebimento"
              defaultValue={
                config.prazoRecebimentoDias > 0
                  ? daquiA(config.prazoRecebimentoDias)
                  : ""
              }
            />
          </Field>
        )}
      </div>

      <label className="flex items-center gap-2 text-xs text-zinc-400">
        <input
          type="checkbox"
          name="recebido"
          checked={recebido}
          onChange={(e) => setRecebido(e.target.checked)}
          className="size-4 accent-orange-600"
        />
        O dinheiro já caiu na conta
        <span className="text-zinc-600">
          (marketplace costuma pagar em D+30)
        </span>
      </label>
    </div>
  );
}
