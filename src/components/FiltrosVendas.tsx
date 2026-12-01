"use client";

import { useState } from "react";
import type { FiltroVendas } from "@/lib/filtros";
import { ENTREGAS, ORDENS_VENDAS, PERIODOS, RECEBIMENTOS } from "@/lib/filtros";
import { SEM_CANAL, STATUS_VENDA } from "@/lib/venda";
import { BarraFiltro } from "./BarraFiltro";
import { Field, Input, Select } from "./ui";

/**
 * Filtro da listagem de vendas. Cliente pelo mesmo motivo do filtro de
 * impressões: os campos do período personalizado precisam aparecer e sumir
 * conforme a escolha, e ficar fora do DOM no resto do tempo para não sujarem
 * a URL.
 */
export function FiltrosVendas({
  filtro,
  canais,
  projetos,
  exportHref,
}: {
  filtro: FiltroVendas;
  canais: string[];
  projetos: { id: string; nome: string }[];
  exportHref: string;
}) {
  const [periodo, setPeriodo] = useState(filtro.periodo);

  const temFiltro = Boolean(
    filtro.q ||
      filtro.status ||
      filtro.canal ||
      filtro.projeto ||
      filtro.entrega ||
      filtro.recebimento ||
      filtro.periodo !== "tudo" ||
      filtro.ordem !== "data_desc",
  );

  return (
    <BarraFiltro
      limparHref="/vendas"
      temFiltro={temFiltro}
      exportHref={exportHref}
    >
      <Field label="Buscar">
        <Input
          name="q"
          defaultValue={filtro.q}
          placeholder="Comprador, item ou observação"
        />
      </Field>

      <Field label="Período">
        <Select
          name="periodo"
          value={periodo}
          onChange={(e) => setPeriodo(e.target.value as typeof periodo)}
        >
          {PERIODOS.map((p) => (
            <option key={p.valor} value={p.valor}>
              {p.label}
            </option>
          ))}
        </Select>
      </Field>

      {/* Só existem no DOM quando escolhidos — assim não vão vazios na URL. */}
      {periodo === "custom" && (
        <>
          <Field label="De">
            <Input name="de" type="date" defaultValue={filtro.de} />
          </Field>
          <Field label="Até">
            <Input name="ate" type="date" defaultValue={filtro.ate} />
          </Field>
        </>
      )}

      <Field label="Situação">
        <Select name="status" defaultValue={filtro.status}>
          <option value="">Todas</option>
          {STATUS_VENDA.map((s) => (
            <option key={s.valor} value={s.valor}>
              {s.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Canal">
        <Select name="canal" defaultValue={filtro.canal}>
          <option value="">Todos</option>
          {canais.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          <option value={SEM_CANAL}>{SEM_CANAL}</option>
        </Select>
      </Field>

      <Field label="Projeto" hint="Traz o pedido inteiro, não só a linha dele.">
        <Select name="projeto" defaultValue={filtro.projeto}>
          <option value="">Todos</option>
          {projetos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </Select>
      </Field>

      {/* Os dois prazos do pedido viram recorte: o que devo entregar e o que
          tenho a receber são as duas perguntas de quem vende por encomenda. */}
      <Field label="Entrega" hint="Só pedidos que ainda devem a peça.">
        <Select name="entrega" defaultValue={filtro.entrega}>
          {ENTREGAS.map((e) => (
            <option key={e.valor} value={e.valor}>
              {e.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Recebimento">
        <Select name="recebimento" defaultValue={filtro.recebimento}>
          {RECEBIMENTOS.map((r) => (
            <option key={r.valor} value={r.valor}>
              {r.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Ordenar por">
        <Select name="ordem" defaultValue={filtro.ordem}>
          {ORDENS_VENDAS.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>
    </BarraFiltro>
  );
}
