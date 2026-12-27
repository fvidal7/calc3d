"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { criarFilamento } from "@/actions/filamentos";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { custoPorGrama, MATERIAIS, precoPorKgCents } from "@/lib/custo";
import type { ResumoMaterial } from "@/lib/historicoPreco";
import {
  dataParaInput,
  formatBRL,
  formatData,
  formatRsGrama,
  formatRsKg,
  formatVariacao,
  parseCents,
  parseDecimal,
} from "@/lib/money";
import { hexDoRolo } from "@/lib/rolos";
import { Alerta } from "./Alerta";
import { Button, Field, Input, Select } from "./ui";

export function FilamentoForm({
  /** Histórico de preço por material, para comparar a compra com as anteriores. */
  referencias = [],
}: {
  referencias?: ResumoMaterial[];
}) {
  const [state, formAction, pendente] = useActionState(
    criarFilamento,
    ESTADO_INICIAL,
  );
  const ref = useRef<HTMLFormElement>(null);

  // Controlados só para alimentar a prévia de custo por grama.
  const [material, setMaterial] = useState("PLA");
  const [preco, setPreco] = useState("");
  const [frete, setFrete] = useState("");
  const [peso, setPeso] = useState("1000");
  const [hoje] = useState(() => dataParaInput(new Date()));
  // O tom acompanha o nome digitado até a pessoa escolher um.
  const [cor, setCor] = useState("");
  const [corHex, setCorHex] = useState<string | null>(null);

  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      setMaterial("PLA");
      setPreco("");
      setFrete("");
      setPeso("1000");
      setCor("");
      setCorHex(null);
    }
  }, [state]);

  const rsPorGrama = custoPorGrama(
    parseCents(preco),
    parseCents(frete),
    parseDecimal(peso),
  );

  const rsPorKg = precoPorKgCents(
    parseCents(preco),
    parseCents(frete),
    parseDecimal(peso),
  );

  const historico = referencias.find((r) => r.material === material);
  const variacaoPct =
    historico && rsPorKg > 0 && historico.medioCents > 0
      ? ((rsPorKg - historico.medioCents) / historico.medioCents) * 100
      : null;

  return (
    <form ref={ref} action={formAction} className="space-y-5">
      <Alerta state={state} sucesso="Rolo cadastrado." />

      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Marca">
          <Input name="marca" placeholder="3D Fila" required />
        </Field>
        <Field label="Material">
          <Select
            name="material"
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
            required
          >
            {MATERIAIS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Cor"
          hint="O tom faz o rolo ser reconhecido."
        >
          <span className="flex gap-2">
            <Input
              name="cor"
              placeholder="Preto"
              value={cor}
              onChange={(e) => setCor(e.target.value)}
              required
            />
            <input
              type="color"
              aria-label="Tom da cor"
              value={corHex ?? hexDoRolo({ cor }) ?? "#808080"}
              onChange={(e) => setCorHex(e.target.value)}
              className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-zinc-700 bg-zinc-900 p-1"
            />
            <input type="hidden" name="corHex" value={corHex ?? ""} />
          </span>
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Preço pago (R$)">
          <Input
            name="precoPago"
            type="text"
            inputMode="decimal"
            placeholder="89,90"
            value={preco}
            onChange={(e) => setPreco(e.target.value)}
            required
          />
        </Field>
        <Field label="Frete rateado (R$)" hint="Opcional, mas entra no custo/g.">
          <Input
            name="frete"
            type="text"
            inputMode="decimal"
            placeholder="15,00"
            value={frete}
            onChange={(e) => setFrete(e.target.value)}
          />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <Field
          label="Peso líquido (g)"
          hint="Só o filamento, sem o carretel (que pesa 200–250g)."
        >
          <Input
            name="pesoLiquidoG"
            type="text"
            inputMode="decimal"
            value={peso}
            onChange={(e) => setPeso(e.target.value)}
            required
          />
        </Field>
        <Field label="Já usado? Peso restante (g)" hint="Vazio = rolo cheio.">
          <Input
            name="pesoRestanteG"
            type="text"
            inputMode="decimal"
            placeholder="1000"
          />
        </Field>
        <Field label="Densidade (g/cm³)" hint="Opcional. PLA ≈ 1,24.">
          <Input
            name="densidade"
            type="text"
            inputMode="decimal"
            placeholder="1,24"
          />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Data da compra">
          <Input name="dataCompra" type="date" defaultValue={hoje} />
        </Field>
        <Field label="Fornecedor (opcional)">
          <Input name="fornecedor" placeholder="Loja" />
        </Field>
        <Field label="Link (opcional)">
          <Input name="url" type="url" placeholder="https://" />
        </Field>
      </div>

      {historico && (
        <p className="text-xs text-zinc-500">
          Você já comprou {material} {historico.compras}×: média{" "}
          <strong className="tabular-nums text-zinc-400">
            {formatRsKg(historico.medioCents)}
          </strong>
          , menor {formatRsKg(historico.menorCents)}. A última foi em{" "}
          {formatData(historico.ultimaData)} por{" "}
          {formatRsKg(historico.ultimoCents)}
          {historico.ultimoFornecedor && ` (${historico.ultimoFornecedor})`}.
        </p>
      )}

      {rsPorGrama > 0 && (
        <div className="space-y-1.5 rounded-lg border border-orange-900/50 bg-orange-950/30 px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <span className="text-zinc-400">
              Custo por grama:{" "}
              <strong className="tabular-nums text-orange-300">
                {formatRsGrama(rsPorGrama)}
              </strong>
            </span>
            <span className="text-zinc-500">
              Uma peça de 30 g sai por{" "}
              <strong className="tabular-nums text-zinc-300">
                {formatBRL(Math.round(rsPorGrama * 30 * 100))}
              </strong>{" "}
              de material
            </span>
          </div>

          <p className="text-xs text-zinc-500">
            Equivale a{" "}
            <strong className="tabular-nums text-zinc-400">
              {formatRsKg(rsPorKg)}
            </strong>
            {variacaoPct !== null && Math.abs(variacaoPct) >= 1 && (
              <>
                {" — "}
                <strong
                  className={
                    variacaoPct > 0 ? "text-amber-400" : "text-emerald-400"
                  }
                >
                  {formatVariacao(variacaoPct)}
                </strong>{" "}
                em relação à sua média de {material}
              </>
            )}
          </p>
        </div>
      )}

      <Button type="submit" disabled={pendente}>
        {pendente ? "Salvando..." : "Cadastrar rolo"}
      </Button>
    </form>
  );
}
