"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { dispensar, porNaFila, responder, type RespostaDaFila } from "@/actions/fila";
import { listaDoTrabalho } from "@/actions/listas";
import type { Contexto, ItemDaFila, ListaOpt, ModeloOpt } from "@/lib/catalogo";
import { custoPrevisto } from "@/lib/fila";
import { formatBRL, formatDia, formatHoras, formatNumero } from "@/lib/money";
import { gastoAte } from "@/lib/tresmf";
import { useAviso } from "./Aviso";
import { EscolherLista } from "./EscolherLista";
import { LigarModelo } from "./LigarModelo";
import { Placa } from "./Placa";
import { EscolhaDeRolos } from "./Rolos";
import { Button } from "./ui";

/**
 * Um arquivo esperando resposta: "Deu certo", "Falhou" ou "Não imprimi".
 *
 * Tempo, gramas e cor vêm do arquivo, e o rolo vem da cor. A pessoa só é
 * interrompida quando o arquivo não tem como saber: a cor para que se trocou no
 * meio da peça. E só na primeira vez, porque a escolha fica lembrada.
 */
export function CartaoConfirmar({
  item,
  contexto,
  modelos,
  listas,
}: {
  item: ItemDaFila;
  contexto: Contexto;
  modelos: ModeloOpt[];
  /** Fora da tela de uma lista, para dizer a qual ela pertence. */
  listas?: ListaOpt[];
}) {
  const { arquivo } = item;
  const naFila = item.estado === "fila";
  const { rolos, maquina } = contexto;

  const [escolhidos, setEscolhidos] = useState(arquivo.rolos);
  const [falhou, setFalhou] = useState(false);
  const [pct, setPct] = useState(50);
  const [refazer, setRefazer] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [cobrar, setCobrar] = useState(false);
  const [pendente, iniciar] = useTransition();
  const avisar = useAviso();

  const fracao = falhou ? pct / 100 : 1;
  const partes = falhou
    ? gastoAte(
        arquivo.partes.map((p) => ({ ...p, corHex: null, filamentoId: null })),
        fracao,
      )
    : arquivo.partes;
  const custo = custoPrevisto(
    partes,
    escolhidos,
    arquivo.tempoHoras * fracao,
    rolos,
    maquina,
  );

  function executar(
    acao: () => Promise<RespostaDaFila>,
    aviso: (r: RespostaDaFila) => Parameters<typeof avisar>[0],
  ) {
    setErro(null);
    iniciar(async () => {
      const r = await acao();
      if (r.erro) setErro(r.erro);
      else avisar(aviso(r));
    });
  }

  function registrar(resultado: "sucesso" | "falha") {
    const certos = escolhidos.filter((r): r is string => Boolean(r));
    if (certos.length !== escolhidos.length) {
      setCobrar(true);
      setErro("Falta escolher o rolo destacado. Da próxima vez ele já vem preenchido.");
      return;
    }
    executar(
      () => responder(item.id, { resultado, rolos: certos, fracao, refazer }),
      (r) => ({
        texto: `${arquivo.nome}: ${resultado === "falha" ? "falha registrada" : "registrada"}, ${formatBRL(r.custoCents ?? 0)}.`,
        detalhe: r.aviso,
        desfazer: { impressaoId: r.impressaoId },
      }),
    );
  }

  return (
    <article
      className={`grid grid-cols-[84px_1fr] items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5 sm:grid-cols-[112px_1fr_auto] ${pendente ? "opacity-60" : ""}`}
    >
      <Placa src={arquivo.miniatura} />

      <div className="min-w-0">
        <h3 className="font-medium text-zinc-50">{arquivo.nome}</h3>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-400">
          {item.modelo ? (
            <Link href={`/catalogo/${item.modelo.id}`} className="hover:text-orange-400">
              {item.modelo.nome}
            </Link>
          ) : (
            <LigarModelo arquivoId={arquivo.id} modelos={modelos} />
          )}
          <span className="tabular-nums">{formatHoras(arquivo.tempoHoras * fracao)}</span>
          <span className="tabular-nums">
            {custo.estimado && "cerca de "}
            {formatBRL(custo.cents)}
          </span>
          {!naFila && <span>{formatDia(item.data)}</span>}
          {item.lista && (
            <Link href={`/listas/${item.lista.id}`} className="hover:text-orange-400">
              Lista: {item.lista.nome}
            </Link>
          )}
          {listas && !item.lista && (
            <EscolherLista
              acao={listaDoTrabalho.bind(null, item.id)}
              listas={listas}
              rotulo="Lista"
              pequeno
            />
          )}
          {item.impressao?.status === "falha" && (
            <span className="text-red-300">última tentativa falhou</span>
          )}
          {arquivo.sumiu && <span className="text-amber-400">saiu da pasta</span>}
        </p>
        <div className="mt-2.5">
          <EscolhaDeRolos
            partes={partes}
            escolhidos={escolhidos}
            rolos={rolos}
            cobrar={cobrar}
            aoTrocar={(i, id) => {
              setEscolhidos((e) => e.map((x, k) => (k === i ? id : x)));
              setErro(null);
            }}
          />
        </div>

        {falhou && (
          <div className="mt-3 max-w-md space-y-2 text-sm">
            <label className="block">
              <span className="text-zinc-300">
                Parou em <strong className="tabular-nums">{pct}%</strong>, gastou{" "}
                <span className="tabular-nums">
                  {formatNumero(partes.reduce((s, p) => s + p.gramas, 0), 1)} g
                </span>
              </span>
              <input
                type="range"
                min={5}
                max={100}
                step={5}
                value={pct}
                onChange={(e) => setPct(Number(e.target.value))}
                className="mt-1 block w-full accent-orange-500"
              />
            </label>
            <label className="flex items-center gap-2 text-zinc-300">
              <input
                type="checkbox"
                checked={refazer}
                onChange={(e) => setRefazer(e.target.checked)}
                className="size-4 accent-orange-600"
              />
              Deixar na fila para imprimir de novo
            </label>
          </div>
        )}
        {erro && (
          <p role="alert" className="mt-2 text-sm text-red-300">
            {erro}
          </p>
        )}
      </div>

      <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-1 sm:w-36 sm:flex-col">
        {falhou ? (
          <>
            <Button
              type="button"
              variant="danger"
              className="flex-1"
              disabled={pendente}
              onClick={() => registrar("falha")}
            >
              Registrar falha
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="flex-1"
              onClick={() => setFalhou(false)}
            >
              Voltar
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              className="flex-1"
              disabled={pendente}
              onClick={() => registrar("sucesso")}
            >
              Deu certo
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              disabled={pendente}
              onClick={() => setFalhou(true)}
            >
              Falhou
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="flex-1 py-1.5"
              disabled={pendente}
              onClick={() =>
                executar(
                  () => dispensar(item.id),
                  () => ({
                    texto: naFila
                      ? `${arquivo.nome} saiu da fila.`
                      : `${arquivo.nome}: não impresso.`,
                    desfazer: { trabalhoId: item.id },
                  }),
                )
              }
            >
              {naFila ? "Tirar da fila" : "Não imprimi"}
            </Button>
            {!naFila && (
              <button
                type="button"
                disabled={pendente}
                onClick={() =>
                  executar(
                    async () => ({ erro: (await porNaFila([arquivo.id]))?.erro }),
                    () => ({ texto: `${arquivo.nome} foi para a fila.` }),
                  )
                }
                className="flex-1 text-xs text-zinc-400 underline-offset-2 hover:text-zinc-100 hover:underline"
              >
                Vou imprimir depois
              </button>
            )}
          </>
        )}
      </div>
    </article>
  );
}
