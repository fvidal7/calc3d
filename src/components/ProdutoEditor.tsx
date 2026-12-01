"use client";

import { useActionState } from "react";
import { salvarProduto } from "@/actions/produtos";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { Alerta } from "./Alerta";
import { Button, Field, Input, Textarea } from "./ui";

type Produto = {
  id: string;
  nome: string;
  descricao: string | null;
  ativo: boolean;
};

export function ProdutoEditor({ produto }: { produto: Produto }) {
  const [state, formAction, pendente] = useActionState(
    salvarProduto.bind(null, produto.id),
    ESTADO_INICIAL,
  );

  return (
    <form action={formAction} className="space-y-5">
      <Alerta state={state} sucesso="Produto atualizado." />

      <Field label="Nome">
        <Input name="nome" defaultValue={produto.nome} required />
      </Field>

      <Field label="Descrição">
        <Textarea
          name="descricao"
          rows={2}
          defaultValue={produto.descricao ?? ""}
          placeholder="Material, tamanho, variações..."
        />
      </Field>

      <label className="flex items-start gap-2.5">
        <input
          type="checkbox"
          name="ativo"
          defaultChecked={produto.ativo}
          className="mt-0.5 size-4 rounded border-zinc-700 bg-zinc-900 accent-orange-600"
        />
        <span className="text-sm text-zinc-300">
          À venda
          <span className="mt-0.5 block text-xs text-zinc-500">
            Desmarcar descontinua o produto: ele sai das listas do dia a dia e
            continua no histórico das vendas que já aconteceram.
          </span>
        </span>
      </label>

      <Button type="submit" disabled={pendente}>
        {pendente ? "Salvando..." : "Salvar"}
      </Button>
    </form>
  );
}
