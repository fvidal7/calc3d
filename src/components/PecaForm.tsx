"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { criarPeca } from "@/actions/pecas";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { CATEGORIAS_PECA, custoUnitarioPeca } from "@/lib/custo";
import {
  dataParaInput,
  formatBRL,
  formatRsUnidade,
  parseCents,
  parseDecimal,
} from "@/lib/money";
import { Alerta } from "./Alerta";
import { Button, Field, Input, Select } from "./ui";

export function PecaForm() {
  const [state, formAction, pendente] = useActionState(criarPeca, ESTADO_INICIAL);
  const ref = useRef<HTMLFormElement>(null);

  // Controlados só para alimentar a prévia de custo unitário.
  const [preco, setPreco] = useState("");
  const [frete, setFrete] = useState("");
  const [qtd, setQtd] = useState("");
  const [hoje] = useState(() => dataParaInput(new Date()));

  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      setPreco("");
      setFrete("");
      setQtd("");
    }
  }, [state]);

  const unitario = custoUnitarioPeca(
    parseCents(preco),
    parseCents(frete),
    Math.floor(parseDecimal(qtd)),
  );

  return (
    <form ref={ref} action={formAction} className="space-y-5">
      <Alerta state={state} sucesso="Lote cadastrado." />

      <Field label="Nome" hint="Descreva o suficiente para reconhecer depois.">
        <Input name="nome" placeholder="Parafuso M3x8 cabeça cilíndrica" required />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Categoria">
          <Select name="categoria" defaultValue="parafuso">
            {CATEGORIAS_PECA.map((c) => (
              <option key={c.valor} value={c.valor}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Quantidade do lote" hint="Quantas unidades vieram.">
          <Input
            name="qtdComprada"
            inputMode="numeric"
            placeholder="100"
            value={qtd}
            onChange={(e) => setQtd(e.target.value)}
            required
          />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Preço do lote (R$)">
          <Input
            name="precoTotal"
            inputMode="decimal"
            placeholder="24,90"
            value={preco}
            onChange={(e) => setPreco(e.target.value)}
            required
          />
        </Field>
        <Field label="Frete rateado (R$)" hint="Opcional, entra no custo unitário.">
          <Input
            name="frete"
            inputMode="decimal"
            placeholder="0,00"
            value={frete}
            onChange={(e) => setFrete(e.target.value)}
          />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Sobrou quanto? (un.)" hint="Vazio = lote intacto.">
          <Input name="qtdRestante" inputMode="numeric" placeholder="100" />
        </Field>
        <Field label="Data da compra">
          <Input name="dataCompra" type="date" defaultValue={hoje} />
        </Field>
        <Field label="Fornecedor (opcional)">
          <Input name="fornecedor" placeholder="Loja" />
        </Field>
      </div>

      <Field label="Link (opcional)">
        <Input name="url" type="url" placeholder="https://" />
      </Field>

      {unitario > 0 && (
        <div className="rounded-lg border border-orange-900/50 bg-orange-950/30 px-4 py-3 text-sm">
          <span className="text-zinc-400">
            Custo por unidade:{" "}
            <strong className="tabular-nums text-orange-300">
              {formatRsUnidade(unitario)}
            </strong>
          </span>
          <span className="ml-4 text-zinc-500">
            4 unidades numa peça ={" "}
            <strong className="tabular-nums text-zinc-300">
              {formatBRL(Math.round(unitario * 4 * 100))}
            </strong>
          </span>
        </div>
      )}

      <Button type="submit" disabled={pendente}>
        {pendente ? "Salvando..." : "Cadastrar lote"}
      </Button>
    </form>
  );
}
