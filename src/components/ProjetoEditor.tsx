"use client";

import { useActionState, useState } from "react";
import { salvarProjeto } from "@/actions/projetos";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { formatBRL, parseDecimal } from "@/lib/money";
import { Alerta } from "./Alerta";
import { Button, Field, Input, Select, Textarea } from "./ui";

type Projeto = {
  id: string;
  nome: string;
  descricao: string | null;
  status: string;
  horasMaoObra: number;
};

export function ProjetoEditor({
  projeto,
  custoMaoObraHoraCents,
}: {
  projeto: Projeto;
  custoMaoObraHoraCents: number;
}) {
  const [state, formAction, pendente] = useActionState(
    salvarProjeto.bind(null, projeto.id),
    ESTADO_INICIAL,
  );

  // Vírgula no campo, como no resto dos formulários em pt-BR.
  const [horas, setHoras] = useState(
    String(projeto.horasMaoObra).replace(".", ","),
  );

  const maoObraCents = Math.round(
    Math.max(0, parseDecimal(horas)) * custoMaoObraHoraCents,
  );

  return (
    <form action={formAction} className="space-y-5">
      <Alerta state={state} sucesso="Projeto atualizado." />

      <Field label="Nome">
        <Input name="nome" defaultValue={projeto.nome} required />
      </Field>

      <Field label="Descrição">
        <Textarea
          name="descricao"
          rows={2}
          defaultValue={projeto.descricao ?? ""}
          placeholder="Modelo, versão, para quem é..."
        />
      </Field>

      <Field label="Situação">
        <Select name="status" defaultValue={projeto.status}>
          <option value="em_andamento">Em andamento</option>
          <option value="concluido">Concluído</option>
        </Select>
      </Field>

      <Field
        label="Horas de mão de obra"
        hint={
          custoMaoObraHoraCents > 0
            ? `${formatBRL(custoMaoObraHoraCents)}/h nas configurações = ${formatBRL(maoObraCents)}.`
            : "Defina o valor da sua hora nas configurações para isso virar custo."
        }
      >
        <Input
          name="horasMaoObra"
          inputMode="decimal"
          value={horas}
          onChange={(e) => setHoras(e.target.value)}
        />
      </Field>

      <Button type="submit" disabled={pendente}>
        {pendente ? "Salvando..." : "Salvar"}
      </Button>
    </form>
  );
}
