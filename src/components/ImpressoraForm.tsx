"use client";

import { useActionState, useEffect, useRef } from "react";
import { criarImpressora } from "@/actions/impressoras";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { Alerta } from "./Alerta";
import { Button, Field, Input } from "./ui";

export function ImpressoraForm() {
  const [state, formAction, pendente] = useActionState(
    criarImpressora,
    ESTADO_INICIAL,
  );
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);

  return (
    <form ref={ref} action={formAction} className="space-y-5">
      <Alerta state={state} sucesso="Impressora cadastrada." />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Nome">
          <Input name="nome" placeholder="Impressora da bancada" required />
        </Field>
        <Field label="Modelo (opcional)">
          <Input name="modelo" placeholder="Ender 3 V2" />
        </Field>
      </div>

      <Field
        label="Consumo médio (W)"
        hint="O consumo MEDIDO na tomada, não a potência da fonte. Uma Ender 3 é 350W de placa mas gira em ~100W. Usar o nominal infla o custo de energia em 3–4×."
      >
        <Input
          name="potenciaMediaW"
          type="text"
          inputMode="decimal"
          placeholder="110"
          required
        />
      </Field>

      <fieldset className="rounded-lg border border-zinc-800 p-4">
        <legend className="px-2 text-xs font-medium text-zinc-400">
          Depreciação (opcional)
        </legend>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Valor de compra (R$)">
            <Input
              name="valorCompra"
              type="text"
              inputMode="decimal"
              placeholder="1500,00"
            />
          </Field>
          <Field label="Vida útil (horas)">
            <Input
              name="vidaUtilHoras"
              type="text"
              inputMode="decimal"
              placeholder="5000"
            />
          </Field>
          <Field label="Manutenção (R$/hora)">
            <Input
              name="custoManutencaoHora"
              type="text"
              inputMode="decimal"
              placeholder="0,10"
            />
          </Field>
        </div>
        <p className="mt-3 text-xs text-zinc-500">
          A depreciação só entra no cálculo se estiver ligada em Configurações.
        </p>
      </fieldset>

      <Button type="submit" disabled={pendente}>
        {pendente ? "Salvando..." : "Cadastrar impressora"}
      </Button>
    </form>
  );
}
