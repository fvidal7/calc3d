"use client";

import { useActionState, useEffect, useRef } from "react";
import { criarProduto } from "@/actions/produtos";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { Alerta } from "./Alerta";
import { Button, Field, Input, Textarea } from "./ui";

export function ProdutoForm() {
  const [state, formAction, pendente] = useActionState(
    criarProduto,
    ESTADO_INICIAL,
  );
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);

  return (
    <form ref={ref} action={formAction} className="space-y-5">
      <Alerta
        state={state}
        sucesso="Produto criado. Ligue os projetos que produziram ele para o custo aparecer."
      />

      <Field label="Nome do produto">
        <Input name="nome" placeholder="Vaso espiral 15 cm" required />
      </Field>

      <Field label="Descrição (opcional)">
        <Textarea
          name="descricao"
          rows={2}
          placeholder="Material, tamanho, variações..."
        />
      </Field>

      <Field
        label="Preço de tabela (R$, opcional)"
        hint="Dá para deixar em branco e fechar o preço depois, no painel que faz a conta com custo, taxas e margem."
      >
        <Input name="precoTabela" inputMode="decimal" placeholder="0,00" />
      </Field>

      <Button type="submit" disabled={pendente}>
        {pendente ? "Criando..." : "Criar produto"}
      </Button>
    </form>
  );
}
