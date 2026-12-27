"use client";

import { useEffect, useRef, useState } from "react";
import { receberArquivo } from "@/actions/fila";
import { EXTENSOES_FATIA, gramasDoConsumo, densidadeDoMaterial, lerArquivoFatiado } from "@/lib/fatiado";
import { lerTresMf, type ParteImpressa } from "@/lib/tresmf";
import { useAviso } from "./Aviso";
import { Button } from "./ui";

async function hashDe(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Lê o arquivo aqui mesmo e manda só o resultado: um 3MF pode ter 100 MB. */
async function resumir(arquivo: File): Promise<FormData> {
  const buffer = await arquivo.arrayBuffer();
  const envio = new FormData();
  envio.set("nome", arquivo.name);

  if (/\.3mf$/i.test(arquivo.name)) {
    const l = await lerTresMf(new Uint8Array(buffer));
    if (!l.fatiado) {
      throw new Error(
        `${arquivo.name} ainda não foi fatiado. Fatie no Bambu Studio e exporte a placa como 3MF.`,
      );
    }
    envio.set("hash", l.hash ?? (await hashDe(buffer)));
    envio.set("tempoHoras", String(l.dados.tempoHoras));
    envio.set("material", l.material ?? "");
    envio.set("partes", JSON.stringify(l.partes));
    if (l.miniatura) envio.set("miniatura", new Blob([l.miniatura], { type: "image/png" }));
    return envio;
  }

  const dados = await lerArquivoFatiado(arquivo);
  const partes: ParteImpressa[] = dados.consumos.flatMap((c) => {
    const g = gramasDoConsumo(c, densidadeDoMaterial(c.material));
    return g
      ? [{ gramas: Math.round(g.gramas * 100) / 100, corHex: null, aposPausa: false, filamentoId: null }]
      : [];
  });
  envio.set("hash", await hashDe(buffer));
  envio.set("tempoHoras", String(dados.tempoHoras ?? 0));
  envio.set("material", dados.consumos[0]?.material ?? "");
  envio.set("partes", JSON.stringify(partes));
  return envio;
}

/**
 * Para o que não mora na pasta dos modelos (baixado da internet). Vale soltar o
 * arquivo em qualquer lugar da tela: mirar numa caixinha é justamente o tipo de
 * esforço que faz deixar para depois.
 */
export function SoltarArquivo() {
  const input = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const avisar = useAviso();

  async function processar(lista: FileList | null | undefined) {
    const arquivos = [...(lista ?? [])];
    if (arquivos.length === 0) return;
    setErro(null);
    setLendo(true);
    const erros: string[] = [];
    let certos = 0;
    for (const a of arquivos) {
      try {
        const r = await receberArquivo(await resumir(a));
        if (r?.erro) erros.push(r.erro);
        else certos++;
      } catch (e) {
        erros.push(e instanceof Error ? e.message : `Não consegui ler ${a.name}.`);
      }
    }
    setLendo(false);
    setErro(erros.join(" ") || null);
    if (certos > 0) {
      avisar({ texto: certos === 1 ? "Arquivo na fila." : `${certos} arquivos na fila.` });
    }
  }

  const aoSoltar = useRef(processar);
  aoSoltar.current = processar;

  useEffect(() => {
    // Só arquivo: arrastar um link ou um texto pela página não é com a gente.
    const temArquivo = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;
    const sobre = (e: DragEvent) => {
      if (!temArquivo(e)) return;
      e.preventDefault();
      setArrastando(true);
    };
    const saiu = (e: DragEvent) => {
      if (!e.relatedTarget) setArrastando(false);
    };
    const soltou = (e: DragEvent) => {
      if (!temArquivo(e)) return;
      e.preventDefault();
      setArrastando(false);
      void aoSoltar.current(e.dataTransfer?.files);
    };
    document.addEventListener("dragover", sobre);
    document.addEventListener("dragleave", saiu);
    document.addEventListener("drop", soltou);
    return () => {
      document.removeEventListener("dragover", sobre);
      document.removeEventListener("dragleave", saiu);
      document.removeEventListener("drop", soltou);
    };
  }, []);

  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        accept={EXTENSOES_FATIA}
        className="hidden"
        onChange={(e) => {
          void processar(e.target.files);
          e.target.value = "";
        }}
      />
      <Button
        type="button"
        variant="secondary"
        disabled={lendo}
        onClick={() => input.current?.click()}
        title="Para modelos baixados, fora da pasta. Também dá para arrastar o arquivo para cá."
      >
        {lendo ? "Lendo..." : "Abrir arquivo baixado"}
      </Button>
      {erro && (
        <p role="alert" className="basis-full text-sm text-red-300">
          {erro}
        </p>
      )}
      {arrastando && (
        <div className="pointer-events-none fixed inset-3 z-40 grid place-items-center rounded-2xl border-2 border-dashed border-orange-500 bg-zinc-950/85 text-lg font-medium text-zinc-100">
          Solte o 3MF fatiado para pôr na fila
        </div>
      )}
    </>
  );
}
