"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { criarProjeto } from "@/actions/projetos";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { dataParaInput } from "@/lib/money";
import { Alerta } from "./Alerta";
import { Button, Field, Input, Textarea } from "./ui";

export function ProjetoForm() {
  const [state, formAction, pendente] = useActionState(
    criarProjeto,
    ESTADO_INICIAL,
  );
  const ref = useRef<HTMLFormElement>(null);
  const [hoje] = useState(() => dataParaInput(new Date()));

  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);

  return (
    <form ref={ref} action={formAction} className="space-y-5">
      <Alerta state={state} sucesso="Projeto criado. Abra-o para lançar impressões e peças." />

      <Field label="Nome do projeto">
        <Input name="nome" placeholder="Suporte de monitor" required />
      </Field>

      <Field label="Descrição (opcional)">
        <Textarea name="descricao" rows={2} placeholder="Modelo, versão, para quem é..." />
      </Field>

      <Field label="Início">
        <Input name="dataInicio" type="date" defaultValue={hoje} />
      </Field>

      <Button type="submit" disabled={pendente}>
        {pendente ? "Criando..." : "Criar projeto"}
      </Button>
    </form>
  );
}
