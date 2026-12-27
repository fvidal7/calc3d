"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";
import { adicionarNaLista } from "@/actions/listas";
import type { Escolhivel } from "@/lib/catalogo";
import { bateBusca } from "@/lib/nomes";
import { useAviso } from "./Aviso";
import { Placa } from "./Placa";
import { Button, inputCls } from "./ui";

type Aba = "impressas" | "arquivos";

const SEM_GRUPO = "Sem modelo no catálogo";

/** Por modelo, na ordem em que aparecem: o grupo do que é mais novo vem antes. */
function agrupar(itens: Escolhivel[]): [string, Escolhivel[]][] {
  const grupos = new Map<string, Escolhivel[]>();
  for (const i of itens) {
    const g = i.grupo ?? SEM_GRUPO;
    grupos.set(g, [...(grupos.get(g) ?? []), i]);
  }
  const soltos = grupos.get(SEM_GRUPO);
  if (soltos) {
    grupos.delete(SEM_GRUPO);
    grupos.set(SEM_GRUPO, soltos);
  }
  return [...grupos];
}

/**
 * O seletor da lista. Mostra tudo o que existe, e não só o que é recente, porque
 * uma lista quase sempre junta coisas de épocas diferentes. O que se marca numa
 * busca continua marcado na seguinte: "bandeja", marca, "tubo", marca, pronto.
 */
export function AdicionarNaLista({
  listaId,
  impressas,
  arquivos,
  destaque,
}: {
  listaId: string;
  impressas: Escolhivel[];
  arquivos: Escolhivel[];
  destaque: boolean;
}) {
  const janela = useRef<HTMLDialogElement>(null);
  const [aba, setAba] = useState<Aba>("impressas");
  const [busca, setBusca] = useState("");
  const [soMarcados, setSoMarcados] = useState(false);
  const [marcados, setMarcados] = useState<Record<Aba, Set<string>>>({
    impressas: new Set(),
    arquivos: new Set(),
  });
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const avisar = useAviso();

  const total = marcados.impressas.size + marcados.arquivos.size;
  const itens = { impressas, arquivos }[aba];
  const visiveis = useMemo(
    () => itens.filter((i) => bateBusca(i.busca, busca)),
    [itens, busca],
  );
  const mostrados = soMarcados ? visiveis.filter((i) => marcados[aba].has(i.id)) : visiveis;

  function marcar(ids: string[], sim: boolean) {
    setMarcados((m) => {
      const novo = new Set(m[aba]);
      for (const id of ids) {
        if (sim) novo.add(id);
        else novo.delete(id);
      }
      return { ...m, [aba]: novo };
    });
  }

  function limpar() {
    setMarcados({ impressas: new Set(), arquivos: new Set() });
    setSoMarcados(false);
    setBusca("");
    setErro(null);
  }

  function gravar() {
    setErro(null);
    iniciar(async () => {
      const r = await adicionarNaLista(listaId, {
        impressoes: [...marcados.impressas],
        arquivos: [...marcados.arquivos],
      });
      if (r?.erro) return setErro(r.erro);
      avisar({ texto: total === 1 ? "1 item entrou na lista." : `${total} itens entraram na lista.` });
      limpar();
      janela.current?.close();
    });
  }

  const abas: { id: Aba; nome: string; quantos: number }[] = [
    { id: "impressas", nome: "Já impressas", quantos: impressas.length },
    { id: "arquivos", nome: "Para imprimir", quantos: arquivos.length },
  ];

  return (
    <>
      <Button
        type="button"
        variant={destaque ? "primary" : "secondary"}
        onClick={() => janela.current?.showModal()}
      >
        Adicionar à lista
      </Button>

      <dialog
        ref={janela}
        aria-label="Adicionar à lista"
        onClick={(e) => {
          if (e.target === janela.current) janela.current.close();
        }}
        className="m-auto h-[88dvh] w-[min(60rem,calc(100vw-1.5rem))] max-w-none flex-col overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-100 open:flex backdrop:bg-black/70"
      >
        <header className="shrink-0 space-y-3 border-b border-zinc-800 p-4">
          <div className="flex items-center gap-3">
            <input
              type="search"
              autoFocus
              aria-label="Buscar"
              placeholder="Buscar por nome, modelo ou cor"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className={`${inputCls} flex-1 py-2.5 text-base`}
            />
            <button
              type="button"
              aria-label="Fechar"
              onClick={() => janela.current?.close()}
              className="rounded-md px-3 py-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              ✕
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {abas.map((a) => (
              <button
                key={a.id}
                type="button"
                aria-pressed={a.id === aba}
                onClick={() => setAba(a.id)}
                className={`rounded-full border px-3.5 py-1.5 text-sm transition ${
                  a.id === aba
                    ? "border-zinc-100 bg-zinc-100 text-zinc-950"
                    : "border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-100"
                }`}
              >
                {a.nome}{" "}
                <span className="tabular-nums opacity-70">{a.quantos}</span>
              </button>
            ))}
            <span className="ml-2 text-sm text-zinc-400">
              {aba === "impressas"
                ? "Entram como feitas."
                : "Entram na fila, para imprimir."}
            </span>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {mostrados.length === 0 && (
            <p className="py-10 text-center text-sm text-zinc-400">
              {soMarcados
                ? "Nada marcado nesta aba com essa busca."
                : aba === "arquivos"
                  ? "Nenhum arquivo fatiado com esse nome."
                  : "Nenhuma impressão com esse nome."}
            </p>
          )}
          {agrupar(mostrados).map(([grupo, lista]) => {
            const todos = lista.every((i) => marcados[aba].has(i.id));
            return (
              <section key={grupo} className="mb-6 last:mb-0">
                <div className="mb-2 flex items-baseline gap-3">
                  <h3 className="text-sm font-semibold text-zinc-100">{grupo}</h3>
                  {lista.length > 1 && (
                    <button
                      type="button"
                      onClick={() => marcar(lista.map((i) => i.id), !todos)}
                      className="text-xs text-orange-400 hover:underline"
                    >
                      {todos ? "Desmarcar" : `Marcar as ${lista.length}`}
                    </button>
                  )}
                </div>
                <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {lista.map((i) => {
                    const marcado = marcados[aba].has(i.id);
                    return (
                      <li key={i.id}>
                        <label
                          className={`grid cursor-pointer grid-cols-[48px_1fr_auto] items-center gap-3 rounded-lg border p-2 transition has-focus-visible:outline-2 has-focus-visible:outline-orange-500 ${
                            marcado
                              ? "border-orange-600 bg-orange-950/40"
                              : "border-zinc-800 bg-zinc-900/70 hover:border-zinc-600"
                          }`}
                        >
                          <Placa src={i.imagem} cobrir={i.foto} />
                          <span className="min-w-0 text-sm">
                            <span className="line-clamp-2 text-zinc-100">{i.nome}</span>
                            <span className="block truncate text-xs text-zinc-400">
                              {i.detalhe}
                            </span>
                          </span>
                          <input
                            type="checkbox"
                            checked={marcado}
                            onChange={(e) => marcar([i.id], e.target.checked)}
                            className="mr-1 size-4 accent-orange-600 outline-none"
                          />
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center gap-3 border-t border-zinc-800 p-4">
          {total === 0 ? (
            <p className="text-sm text-zinc-400">
              Marque o que entra. Não tem arquivo?{" "}
              <Link
                href={`/impressoes/nova?lista=${listaId}`}
                className="text-orange-400 hover:underline"
              >
                Registrar à mão
              </Link>
            </p>
          ) : (
            <label className="flex items-center gap-2 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={soMarcados}
                onChange={(e) => setSoMarcados(e.target.checked)}
                className="size-4 accent-orange-600"
              />
              Ver só o que marquei
            </label>
          )}
          {erro && (
            <p role="alert" className="text-sm text-red-300">
              {erro}
            </p>
          )}
          <Button
            type="button"
            className="ml-auto"
            disabled={pendente || total === 0}
            onClick={gravar}
          >
            {pendente
              ? "Adicionando..."
              : total === 0
                ? "Adicionar"
                : total === 1
                  ? "Adicionar 1 item"
                  : `Adicionar ${total} itens`}
          </Button>
        </footer>
      </dialog>
    </>
  );
}
