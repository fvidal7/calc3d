"use client";

import { useState, useTransition } from "react";
import { novaLista } from "@/actions/listas";
import type { ActionState } from "@/lib/actionState";
import type { ListaOpt } from "@/lib/catalogo";
import { useAviso } from "./Aviso";

const NOVA = "+nova";

const campo =
  "rounded-md border border-zinc-700 bg-zinc-900 text-zinc-200 outline-none hover:border-zinc-500 focus:border-orange-500 disabled:opacity-50";

/**
 * "Pôr numa lista", de qualquer tela. Dá para criar a lista ali mesmo: ter de ir
 * até Listas, criar e voltar era o bastante para ninguém usar.
 */
export function EscolherLista({
  listas,
  acao,
  rotulo = "Pôr numa lista",
  pequeno = false,
  aoTerminar,
}: {
  listas: ListaOpt[];
  acao: (listaId: string) => Promise<ActionState>;
  rotulo?: string;
  pequeno?: boolean;
  aoTerminar?: () => void;
}) {
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const avisar = useAviso();
  const tamanho = pequeno ? "px-2 py-1 text-xs" : "px-3 py-2 text-sm";

  function por(obterId: () => Promise<{ id?: string; erro?: string }>, titulo: string) {
    setErro(null);
    iniciar(async () => {
      const { id, erro } = await obterId();
      const r = id ? await acao(id) : { erro };
      if (r?.erro) return setErro(r.erro);
      setCriando(false);
      setNome("");
      avisar({ texto: `Entrou em "${titulo}".` });
      aoTerminar?.();
    });
  }

  function criar() {
    if (nome.trim()) por(() => novaLista(nome), nome.trim());
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {criando ? (
        <>
          <input
            autoFocus
            aria-label="Nome da lista nova"
            placeholder="Nome da lista"
            value={nome}
            disabled={pendente}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                criar();
              }
              if (e.key === "Escape") setCriando(false);
            }}
            className={`${campo} ${tamanho} w-44`}
          />
          <button
            type="button"
            disabled={pendente || !nome.trim()}
            onClick={criar}
            className={`${tamanho} rounded-md bg-orange-600 font-medium text-white hover:bg-orange-500 disabled:opacity-50`}
          >
            {pendente ? "Criando..." : "Criar"}
          </button>
        </>
      ) : (
        <select
          aria-label={rotulo}
          value=""
          disabled={pendente}
          onChange={(e) => {
            const id = e.target.value;
            if (id === NOVA) return setCriando(true);
            const lista = listas.find((l) => l.id === id);
            if (lista) por(async () => ({ id }), lista.nome);
          }}
          className={`${campo} ${tamanho} max-w-56`}
        >
          <option value="" disabled>
            {pendente ? "Pondo..." : rotulo}
          </option>
          {listas.map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
          <option value={NOVA}>+ Criar lista nova</option>
        </select>
      )}
      {erro && <span className="text-xs text-red-300">{erro}</span>}
    </span>
  );
}
