"use client";

import { useState } from "react";
import type { FiltroImpressoes } from "@/lib/filtros";
import { ORDENS, PERIODOS } from "@/lib/filtros";
import { BarraFiltro } from "./BarraFiltro";
import { Field, Input, Select } from "./ui";

/**
 * Filtro da listagem de impressões. É cliente só por causa do período
 * personalizado: os campos de data precisam aparecer e sumir conforme a
 * escolha, e ficar fora do DOM no resto do tempo para não sujarem a URL.
 */
export function FiltrosImpressoes({
  filtro,
  impressoras,
  listas,
  projetos,
  materiais,
  exportHref,
}: {
  filtro: FiltroImpressoes;
  impressoras: { id: string; nome: string }[];
  listas: { id: string; nome: string }[];
  projetos: { id: string; nome: string }[];
  materiais: string[];
  exportHref: string;
}) {
  const [periodo, setPeriodo] = useState(filtro.periodo);

  const [abrirMais] = useState(
    Boolean(
      filtro.impressora ||
        filtro.material ||
        filtro.projeto ||
        filtro.ordem !== "data_desc",
    ),
  );

  const temFiltro = Boolean(
    filtro.q ||
      filtro.status ||
      filtro.impressora ||
      filtro.lista ||
      filtro.projeto ||
      filtro.material ||
      filtro.periodo !== "tudo" ||
      filtro.ordem !== "data_desc",
  );

  return (
    <BarraFiltro
      limparHref="/impressoes"
      temFiltro={temFiltro}
      exportHref={exportHref}
    >
      <Field label="Buscar">
        <Input
          name="q"
          type="search"
          defaultValue={filtro.q}
          placeholder="Nome, modelo, cor ou observação"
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

      <Field label="Resultado">
        <Select name="status" defaultValue={filtro.status}>
          <option value="">Todos</option>
          <option value="sucesso">Sucesso</option>
          <option value="parcial">Parcial</option>
          <option value="falha">Falha</option>
        </Select>
      </Field>

      <Field label="Lista">
        <Select name="lista" defaultValue={filtro.lista}>
          <option value="">Todas</option>
          <option value="sem">Sem lista</option>
          {listas.map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </Select>
      </Field>

      {/* Fechado, os campos continuam no formulário: o filtro não se perde. */}
      <details
        open={abrirMais}
        className="col-span-full"
      >
        <summary className="cursor-pointer text-xs text-zinc-400 hover:text-zinc-100">
          Mais filtros
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Impressora">
            <Select name="impressora" defaultValue={filtro.impressora}>
              <option value="">Todas</option>
              {impressoras.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nome}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Material">
            <Select name="material" defaultValue={filtro.material}>
              <option value="">Todos</option>
              {materiais.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Projeto">
            <Select name="projeto" defaultValue={filtro.projeto}>
              <option value="">Todos</option>
              <option value="avulsa">Sem projeto</option>
              {projetos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Ordenar por">
            <Select name="ordem" defaultValue={filtro.ordem}>
              {ORDENS.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </details>
    </BarraFiltro>
  );
}
