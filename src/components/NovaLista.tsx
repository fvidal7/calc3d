"use client";

import { useActionState } from "react";
import { criarLista } from "@/actions/listas";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { Button, inputCls } from "./ui";

export function NovaLista() {
  const [state, formAction, pendente] = useActionState(criarLista, ESTADO_INICIAL);
  return (
    <form action={formAction} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <input
        name="nome"
        required
        aria-label="Nome da lista"
        placeholder="Presentes de Natal"
        className={`${inputCls} flex-1 sm:w-64`}
      />
      <Button type="submit" disabled={pendente}>
        {pendente ? "Criando..." : "Criar lista"}
      </Button>
      {state?.erro && <p className="basis-full text-sm text-red-300">{state.erro}</p>}
    </form>
  );
}
