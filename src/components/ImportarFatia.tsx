"use client";

import { useRef, useState } from "react";
import {
  EXTENSOES_FATIA,
  lerArquivoFatiado,
  type DadosFatia,
} from "@/lib/fatiado";
import { formatHoras, formatNumero } from "@/lib/money";
import { lerTresMf, type ParteImpressa } from "@/lib/tresmf";
import { Button } from "./ui";

/**
 * Puxa tempo e gramas do arquivo fatiado.
 *
 * A leitura é toda no navegador (ver lib/fatiado): o arquivo não sobe para
 * lugar nenhum, o que evita o limite das server actions e faz o preenchimento
 * ser instantâneo mesmo com G-code de centenas de MB.
 */
export type ResultadoImportacao = {
  /** Campos que foram preenchidos, para dizer ao usuário o que mudou na tela. */
  preenchidos: string[];
  /** Ressalvas de quem preencheu (rolo escolhido no chute, grama estimada...). */
  avisos?: string[];
};

export function ImportarFatia({
  onImportar,
}: {
  /** Recebe o que o arquivo tinha; quem chama decide como preencher o formulário. */
  onImportar: (
    dados: DadosFatia,
    arquivo: string,
    /** Gramas por cor, com a cor do fatiador. Só o 3MF traz; no G-code é null. */
    partes: ParteImpressa[] | null,
  ) => ResultadoImportacao;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [resumo, setResumo] = useState<{
    arquivo: string;
    dados: DadosFatia;
    preenchidos: string[];
    avisos: string[];
  } | null>(null);

  async function processar(arquivo: File | undefined) {
    if (!arquivo) return;

    setLendo(true);
    setErro(null);
    try {
      const dados = await lerArquivoFatiado(arquivo);
      const partes = /\.3mf$/i.test(arquivo.name)
        ? (await lerTresMf(new Uint8Array(await arquivo.arrayBuffer()))).partes
        : null;
      const { preenchidos, avisos = [] } = onImportar(
        dados,
        arquivo.name,
        partes?.length ? partes : null,
      );
      setResumo({
        arquivo: arquivo.name,
        dados,
        preenchidos,
        avisos: [...dados.avisos, ...avisos],
      });
    } catch (e) {
      setResumo(null);
      setErro(e instanceof Error ? e.message : "Não consegui ler esse arquivo.");
    } finally {
      setLendo(false);
    }
  }

  const gramasTotais = resumo
    ? resumo.dados.consumos.reduce((s, c) => s + (c.gramas ?? 0), 0)
    : 0;

  return (
    <div className="rounded-lg border border-zinc-800 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-400">
          Importar do arquivo fatiado
        </span>
        <span className="text-xs text-zinc-600">.gcode · .3mf</span>
      </div>

      {/* Sem `name`: este input existe só para ler o arquivo aqui e não vai
          junto no envio do formulário. */}
      <input
        ref={input}
        type="file"
        accept={EXTENSOES_FATIA}
        className="hidden"
        onChange={(e) => {
          void processar(e.target.files?.[0]);
          // Permite reimportar o MESMO arquivo depois de editá-lo no slicer.
          e.target.value = "";
        }}
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastando(false);
          void processar(e.dataTransfer.files?.[0]);
        }}
        className={`flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed px-4 py-3 transition ${
          arrastando
            ? "border-orange-500 bg-orange-950/30"
            : "border-zinc-700 bg-zinc-900/40"
        }`}
      >
        <p className="text-xs text-zinc-500">
          {lendo
            ? "Lendo o arquivo..."
            : "Arraste aqui o arquivo que o slicer gerou — o tempo e as gramas vêm dele."}
        </p>
        <Button
          type="button"
          variant="secondary"
          className="px-2.5 py-1 text-xs"
          disabled={lendo}
          onClick={() => input.current?.click()}
        >
          Escolher arquivo
        </Button>
      </div>

      {erro && (
        <p className="mt-3 rounded-md border border-red-900 bg-red-950 px-3 py-2 text-xs text-red-300">
          {erro}
        </p>
      )}

      {resumo && (
        <div className="mt-3 space-y-2 rounded-md border border-emerald-900/60 bg-emerald-950/30 px-3 py-2.5">
          <p className="text-xs text-emerald-300">
            <strong className="font-medium">{resumo.arquivo}</strong>
            {resumo.dados.fatiador && (
              <span className="text-emerald-400/70"> · {resumo.dados.fatiador}</span>
            )}
          </p>

          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-300">
            {resumo.dados.tempoHoras !== null && (
              <span>
                <span className="text-zinc-500">tempo</span>{" "}
                <strong className="tabular-nums font-medium">
                  {formatHoras(resumo.dados.tempoHoras)}
                </strong>
              </span>
            )}
            {gramasTotais > 0 && (
              <span>
                <span className="text-zinc-500">filamento</span>{" "}
                <strong className="tabular-nums font-medium">
                  {formatNumero(gramasTotais, 1)} g
                </strong>
              </span>
            )}
            {resumo.dados.consumos.length > 1 && (
              <span className="text-zinc-500">
                {resumo.dados.consumos.length} filamentos
              </span>
            )}
            {resumo.dados.consumos.some((c) => c.material) && (
              <span className="text-zinc-500">
                {[
                  ...new Set(
                    resumo.dados.consumos.flatMap((c) => (c.material ? [c.material] : [])),
                  ),
                ].join(" + ")}
              </span>
            )}
          </p>

          {resumo.preenchidos.length > 0 && (
            <p className="text-xs text-zinc-500">
              Preenchi: {resumo.preenchidos.join(", ")}. Confira antes de salvar.
            </p>
          )}

          {resumo.avisos.map((aviso) => (
            <p key={aviso} className="text-xs text-amber-400">
              {aviso}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
