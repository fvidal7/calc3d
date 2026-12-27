"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { recuperar, type ItemDoLote } from "@/actions/fila";
import type { Contexto, ItemDaFila } from "@/lib/catalogo";
import { custoPrevisto } from "@/lib/fila";
import { formatBRL, formatDia, formatHoras, formatNumero } from "@/lib/money";
import { useAviso } from "./Aviso";
import { Placa } from "./Placa";
import { EscolhaDeRolos, OpcoesDeRolo } from "./Rolos";
import { Button } from "./ui";

type Resposta = "sim" | "nao" | null;

/**
 * Responde de uma vez por tudo que ficou para trás. Nada vem marcado: o arquivo
 * na pasta prova que a peça foi fatiada, não que foi impressa.
 */
export function Recuperacao({
  itens,
  contexto,
}: {
  itens: ItemDaFila[];
  contexto: Contexto;
}) {
  const { rolos, maquina } = contexto;
  const [respostas, setRespostas] = useState<Record<string, Resposta>>({});
  const [trocas, setTrocas] = useState<Record<string, (string | null)[]>>({});
  const [baixar, setBaixar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [cobrar, setCobrar] = useState(false);
  const [pendente, iniciar] = useTransition();
  const avisar = useAviso();
  const router = useRouter();

  const rolosDe = (i: ItemDaFila) => trocas[i.id] ?? i.arquivo.rolos;
  const sim = itens.filter((i) => respostas[i.id] === "sim");
  const nao = itens.filter((i) => respostas[i.id] === "nao");
  const faltaRolo = sim.filter((i) => rolosDe(i).some((r) => !r));

  const totais = sim.reduce(
    (s, i) => {
      const c = custoPrevisto(
        i.arquivo.partes,
        rolosDe(i),
        i.arquivo.tempoHoras,
        rolos,
        maquina,
      );
      return { cents: s.cents + c.cents, gramas: s.gramas + i.arquivo.gramas };
    },
    { cents: 0, gramas: 0 },
  );

  const dias = new Map<string, ItemDaFila[]>();
  for (const i of itens) {
    const dia = formatDia(i.arquivo.modificadoEm);
    dias.set(dia, [...(dias.get(dia) ?? []), i]);
  }

  const marcar = (grupo: ItemDaFila[], r: Resposta) =>
    setRespostas((atual) => ({
      ...atual,
      ...Object.fromEntries(grupo.map((i) => [i.id, r])),
    }));

  function preencher(rolo: string) {
    setTrocas((atual) => {
      const novo = { ...atual };
      for (const i of faltaRolo) novo[i.id] = rolosDe(i).map((r) => r ?? rolo);
      return novo;
    });
    setErro(null);
  }

  function enviar() {
    if (faltaRolo.length > 0) {
      setCobrar(true);
      setErro(
        faltaRolo.length === 1
          ? "Falta escolher o rolo de 1 arquivo marcado."
          : `Falta escolher o rolo de ${faltaRolo.length} arquivos marcados.`,
      );
      return;
    }
    const lote: ItemDoLote[] = [
      ...sim.map((i) => ({
        id: i.id,
        resposta: "sim" as const,
        rolos: rolosDe(i).filter((r): r is string => Boolean(r)),
      })),
      ...nao.map((i) => ({ id: i.id, resposta: "nao" as const })),
    ];
    setErro(null);
    iniciar(async () => {
      const r = await recuperar(lote, baixar);
      if (r?.erro) {
        setErro(r.erro);
        return;
      }
      avisar({
        texto:
          sim.length === 1
            ? "1 impressão entrou no histórico."
            : `${sim.length} impressões entraram no histórico.`,
        detalhe: r?.aviso,
      });
      if (lote.length === itens.length) router.push("/");
    });
  }

  return (
    <>
      <div className="space-y-8">
        {[...dias].map(([dia, grupo]) => (
          <section key={dia}>
            <div className="mb-2 flex flex-wrap items-center gap-3">
              <h2 className="text-base font-semibold text-zinc-100 first-letter:uppercase">
                {dia}
              </h2>
              <button
                type="button"
                onClick={() => marcar(grupo, "sim")}
                className="text-sm text-orange-400 hover:underline"
              >
                Imprimi todos
              </button>
              <button
                type="button"
                onClick={() => marcar(grupo, "nao")}
                className="text-sm text-zinc-400 hover:text-zinc-100 hover:underline"
              >
                Nenhum
              </button>
            </div>
            <ul className="grid gap-3 lg:grid-cols-2">
              {grupo.map((i) => {
                const r = respostas[i.id] ?? null;
                return (
                  <li
                    key={i.id}
                    className={`grid grid-cols-[72px_1fr] gap-3 rounded-xl border p-3 transition ${
                      r === "sim"
                        ? "border-emerald-800 bg-emerald-950/30"
                        : r === "nao"
                          ? "border-zinc-800 bg-zinc-900/40 opacity-60"
                          : "border-zinc-800 bg-zinc-900/70"
                    }`}
                  >
                    <Placa src={i.arquivo.miniatura} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-medium text-zinc-50">
                            {i.arquivo.nome}
                          </h3>
                          <p className="text-xs text-zinc-400 tabular-nums">
                            {formatHoras(i.arquivo.tempoHoras)},{" "}
                            {formatNumero(i.arquivo.gramas, 1)} g
                          </p>
                        </div>
                        <div
                          role="group"
                          aria-label={`Resposta para ${i.arquivo.nome}`}
                          className="flex shrink-0 overflow-hidden rounded-md border border-zinc-700 text-xs"
                        >
                          {(["sim", "nao"] as const).map((v) => (
                            <button
                              key={v}
                              type="button"
                              aria-pressed={r === v}
                              onClick={() => marcar([i], r === v ? null : v)}
                              className={`px-3 py-1.5 transition ${
                                r === v
                                  ? v === "sim"
                                    ? "bg-emerald-700 text-white"
                                    : "bg-zinc-600 text-white"
                                  : "text-zinc-300 hover:bg-zinc-800"
                              }`}
                            >
                              {v === "sim" ? "Imprimi" : "Não"}
                            </button>
                          ))}
                        </div>
                      </div>
                      {r === "sim" && (
                        <div className="mt-2">
                          <EscolhaDeRolos
                            partes={i.arquivo.partes}
                            escolhidos={rolosDe(i)}
                            rolos={rolos}
                            cobrar={cobrar}
                            aoTrocar={(k, id) =>
                              setTrocas((t) => ({
                                ...t,
                                [i.id]: rolosDe(i).map((x, n) => (n === k ? id : x)),
                              }))
                            }
                          />
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <div className="sticky bottom-3 z-10 mt-8 space-y-3 rounded-xl border border-zinc-700 bg-zinc-900 p-4 shadow-xl shadow-black/50">
        {faltaRolo.length > 0 && (
          <label className="flex flex-wrap items-center gap-2 text-sm text-amber-200">
            {faltaRolo.length === 1
              ? "1 marcado não diz a cor."
              : `${faltaRolo.length} marcados não dizem a cor.`}{" "}
            Usar em todos:
            <select
              value=""
              onChange={(e) => preencher(e.target.value)}
              className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-sm text-zinc-100"
            >
              <option value="" disabled>
                Escolha o rolo
              </option>
              <OpcoesDeRolo rolos={rolos} />
            </select>
          </label>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <label className="flex items-start gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={baixar}
              onChange={(e) => setBaixar(e.target.checked)}
              className="mt-0.5 size-4 accent-orange-600"
            />
            <span>
              Descontar do peso dos rolos
              <span className="block text-xs text-zinc-400">
                Deixe desmarcado se for pesar os rolos agora.
              </span>
            </span>
          </label>
          <div className="flex items-center gap-4">
            <p className="text-right text-sm text-zinc-300 tabular-nums">
              {sim.length} impresso{sim.length === 1 ? "" : "s"}, {nao.length} não
              <span className="block text-xs text-zinc-400">
                {formatNumero(totais.gramas)} g, {formatBRL(totais.cents)}
              </span>
            </p>
            <Button
              type="button"
              disabled={pendente || sim.length + nao.length === 0}
              onClick={enviar}
            >
              {pendente ? "Registrando..." : "Registrar"}
            </Button>
          </div>
        </div>
        {erro && (
          <p role="alert" className="text-sm text-red-300">
            {erro}
          </p>
        )}
      </div>
    </>
  );
}
