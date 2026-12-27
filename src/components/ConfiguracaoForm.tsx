"use client";

import { useActionState } from "react";
import { salvarConfiguracao } from "@/actions/configuracao";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { centsToInput, formatNumero } from "@/lib/money";
import { ARREDONDAMENTOS, margemDeMarkup } from "@/lib/preco";
import { Alerta } from "./Alerta";
import { Button, Field, Input, Select } from "./ui";

type Config = {
  pastaModelos: string | null;
  custoKwh: number;
  custoMaoObraHoraCents: number;
  margemPadraoPct: number;
  usarDepreciacao: boolean;
  alertaEstoqueG: number;
  backupAutomatico: boolean;
  taxaPlataformaPct: number;
  taxaFixaVendaCents: number;
  custoEmbalagemCents: number;
  arredondarPreco: string;
  impostoPct: number;
  prazoEntregaDias: number;
  prazoRecebimentoDias: number;
};

export function ConfiguracaoForm({ config }: { config: Config }) {
  const [state, formAction, pendente] = useActionState(
    salvarConfiguracao,
    ESTADO_INICIAL,
  );

  return (
    <form action={formAction} className="space-y-5">
      <Alerta state={state} sucesso="Configurações salvas." />

      <Field
        label="Pasta dos modelos"
        hint="Onde ficam as pastas src, stl e renders. O Calc3D só lê, nunca grava nela. Vazio = Modelagem3d, ao lado do Calc3D."
      >
        <Input
          name="pastaModelos"
          defaultValue={config.pastaModelos ?? ""}
          placeholder="C:\Users\voce\Modelagem3d"
          spellCheck={false}
        />
      </Field>

      <Field
        label="Tarifa de energia (R$/kWh)"
        hint="Pegue na sua conta de luz: valor total dividido pelo consumo em kWh. Inclui impostos e bandeira."
      >
        <Input
          name="custoKwh"
          type="text"
          inputMode="decimal"
          defaultValue={String(config.custoKwh).replace(".", ",")}
          placeholder="0,8532"
          required
        />
      </Field>

      <Field
        label="Avisar quando o rolo tiver menos de (g)"
        hint="Rolos abaixo desse peso aparecem como estoque baixo no painel."
      >
        <Input
          name="alertaEstoqueG"
          type="text"
          inputMode="decimal"
          defaultValue={String(config.alertaEstoqueG).replace(".", ",")}
          placeholder="150"
        />
      </Field>

      <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-900/40 p-4">
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            name="usarDepreciacao"
            defaultChecked={config.usarDepreciacao}
            className="mt-0.5 size-4 accent-orange-600"
          />
          <span>
            <span className="block text-sm font-medium text-zinc-200">
              Incluir depreciação da impressora no custo
            </span>
            <span className="mt-0.5 block text-xs text-zinc-500">
              Rateia o valor de compra pela vida útil em horas. Só entra no
              cálculo se a impressora tiver os dois campos preenchidos.
            </span>
          </span>
        </label>

        <label className="flex items-start gap-3 border-t border-zinc-800 pt-3">
          <input
            type="checkbox"
            name="backupAutomatico"
            defaultChecked={config.backupAutomatico}
            className="mt-0.5 size-4 accent-orange-600"
          />
          <span>
            <span className="block text-sm font-medium text-zinc-200">
              Backup automático diário do banco
            </span>
            <span className="mt-0.5 block text-xs text-zinc-500">
              Quando você abre o Calc3D, se a última cópia tiver mais de um dia,
              uma nova é gerada em <code>backups/</code>.
            </span>
          </span>
        </label>
      </div>

      <Field
        label="Mão de obra (R$/hora)"
        hint="Multiplica as horas de mão de obra lançadas em cada projeto. Deixe 0 se não quiser cobrar seu tempo."
      >
        <Input
          name="custoMaoObraHora"
          type="text"
          inputMode="decimal"
          defaultValue={centsToInput(config.custoMaoObraHoraCents)}
          placeholder="0,00"
        />
      </Field>

      {/* --- padrões do painel de preço do projeto --- */}
      <div className="space-y-4 rounded-lg border border-zinc-800 bg-zinc-900/40 p-4">
        <div>
          <h3 className="text-sm font-medium text-zinc-200">Venda</h3>
          <p className="mt-0.5 text-xs text-zinc-500">
            Só preenche os padrões do painel de preço e do formulário de venda —
            lá dá para mexer em tudo sem alterar isto, e o valor usado em cada
            venda fica congelado nela.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Markup padrão (%)"
            hint={
              config.margemPadraoPct > 0
                ? `"Custo + ${formatNumero(config.margemPadraoPct, 0)}%" deixa ${formatNumero(margemDeMarkup(config.margemPadraoPct), 1)}% de margem sobre o preço.`
                : "Quanto somar por cima do custo. 0 deixa o painel abrir em 40%."
            }
          >
            <Input
              name="margemPadraoPct"
              type="text"
              inputMode="decimal"
              defaultValue={String(config.margemPadraoPct).replace(".", ",")}
              placeholder="40"
            />
          </Field>

          <Field
            label="Taxa da plataforma (%)"
            hint="O que o marketplace ou a maquininha retém do preço. Mercado Livre gira em 12–17%."
          >
            <Input
              name="taxaPlataformaPct"
              type="text"
              inputMode="decimal"
              defaultValue={String(config.taxaPlataformaPct).replace(".", ",")}
              placeholder="0"
            />
          </Field>

          <Field
            label="Taxa fixa por venda (R$)"
            hint="Tarifa por transação, quando existe."
          >
            <Input
              name="taxaFixaVenda"
              type="text"
              inputMode="decimal"
              defaultValue={centsToInput(config.taxaFixaVendaCents)}
              placeholder="0,00"
            />
          </Field>

          <Field
            label="Embalagem e envio (R$)"
            hint="Caixa, plástico, etiqueta e frete que saem do seu bolso."
          >
            <Input
              name="custoEmbalagem"
              type="text"
              inputMode="decimal"
              defaultValue={centsToInput(config.custoEmbalagemCents)}
              placeholder="0,00"
            />
          </Field>

          <Field
            label="Imposto sobre a receita (%)"
            hint="MEI ou Simples. Sai do preço, igual à taxa da plataforma. 0 se não incide."
          >
            <Input
              name="impostoPct"
              type="text"
              inputMode="decimal"
              defaultValue={String(config.impostoPct).replace(".", ",")}
              placeholder="0"
            />
          </Field>
        </div>

        <Field
          label="Arredondar o preço sugerido"
          hint="Sempre para cima, para o arredondamento não comer a margem."
        >
          <Select name="arredondarPreco" defaultValue={config.arredondarPreco}>
            {ARREDONDAMENTOS.map((a) => (
              <option key={a.valor} value={a.valor}>
                {a.label}
              </option>
            ))}
          </Select>
        </Field>

        {/* Os dois prazos do pedido: o da peça e o do dinheiro. */}
        <div className="grid gap-5 border-t border-zinc-800 pt-4 sm:grid-cols-2">
          <Field
            label="Prazo de entrega padrão (dias)"
            hint="Preenche o prazo de uma encomenda nova. 0 deixa em branco — venda de pronta-entrega não tem prazo a cobrar."
          >
            <Input
              name="prazoEntregaDias"
              type="text"
              inputMode="numeric"
              defaultValue={String(config.prazoEntregaDias)}
              placeholder="0"
            />
          </Field>

          <Field
            label="Prazo de recebimento (dias)"
            hint="Em quantos dias o dinheiro cai. Marketplace costuma pagar em D+30; venda na mão é 0."
          >
            <Input
              name="prazoRecebimentoDias"
              type="text"
              inputMode="numeric"
              defaultValue={String(config.prazoRecebimentoDias)}
              placeholder="30"
            />
          </Field>
        </div>
      </div>

      <Button type="submit" disabled={pendente}>
        {pendente ? "Salvando..." : "Salvar configurações"}
      </Button>
    </form>
  );
}
