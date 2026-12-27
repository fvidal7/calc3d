"use client";

import { useActionState } from "react";
import { salvarLista } from "@/actions/listas";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { Alerta } from "./Alerta";
import { Button, Field, Input, Textarea } from "./ui";

export function ListaEditor({
  lista,
}: {
  lista: { id: string; nome: string; nota: string | null };
}) {
  const [state, formAction, pendente] = useActionState(
    salvarLista.bind(null, lista.id),
    ESTADO_INICIAL,
  );
  return (
    <form action={formAction} className="space-y-4">
      <Alerta state={state} />
      <Field label="Nome">
        <Input name="nome" defaultValue={lista.nome} required />
      </Field>
      <Field label="Anotação">
        <Textarea
          name="nota"
          rows={2}
          defaultValue={lista.nota ?? ""}
          placeholder="Para quem é, até quando"
        />
      </Field>
      <Button type="submit" variant="secondary" disabled={pendente}>
        {pendente ? "Salvando..." : "Salvar"}
      </Button>
    </form>
  );
}
