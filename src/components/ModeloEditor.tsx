"use client";

import { useActionState } from "react";
import { salvarModelo } from "@/actions/catalogo";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { Alerta } from "./Alerta";
import { Button, Field, Input, Textarea } from "./ui";

export function ModeloEditor({
  modelo,
  categorias,
}: {
  modelo: { id: string; nome: string; categoria: string | null; descricao: string | null };
  categorias: string[];
}) {
  const [state, formAction, pendente] = useActionState(
    salvarModelo.bind(null, modelo.id),
    ESTADO_INICIAL,
  );

  return (
    <form action={formAction} className="space-y-4">
      <Alerta state={state} />
      <Field label="Nome">
        <Input name="nome" defaultValue={modelo.nome} required />
      </Field>
      <Field label="Categoria" hint="Agrupa a grade do catálogo.">
        <Input
          name="categoria"
          list="categorias"
          defaultValue={modelo.categoria ?? ""}
          placeholder="Presentes"
        />
      </Field>
      <datalist id="categorias">
        {categorias.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <Field label="Descrição">
        <Textarea name="descricao" rows={2} defaultValue={modelo.descricao ?? ""} />
      </Field>
      <Button type="submit" variant="secondary" disabled={pendente}>
        {pendente ? "Salvando..." : "Salvar"}
      </Button>
    </form>
  );
}
