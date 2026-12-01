"use client";

import { useActionState, useRef } from "react";
import { enviarFoto, removerFoto, type AlvoFoto } from "@/actions/fotos";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { TAMANHO_MAX_MB, TIPOS_ACEITOS } from "@/lib/fotos";
import { AcaoBotao } from "./AcaoBotao";

/**
 * Envio da foto de uma impressão ou de um projeto. Dispara assim que o arquivo
 * é escolhido — um botão "enviar" separado só cobraria um clique a mais para
 * fazer exatamente a mesma coisa.
 */
export function FotoBotao({
  alvo,
  id,
  foto,
}: {
  alvo: AlvoFoto;
  id: string;
  foto: string | null;
}) {
  const [state, formAction, pendente] = useActionState(
    enviarFoto.bind(null, alvo, id),
    ESTADO_INICIAL,
  );
  const form = useRef<HTMLFormElement>(null);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={formAction} ref={form}>
        <input
          id={`foto-${alvo}-${id}`}
          type="file"
          name="foto"
          accept={TIPOS_ACEITOS}
          className="hidden"
          onChange={() => form.current?.requestSubmit()}
        />
        <label
          htmlFor={`foto-${alvo}-${id}`}
          className="inline-flex cursor-pointer items-center justify-center rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-100 transition hover:bg-zinc-700"
        >
          {pendente ? "Enviando..." : foto ? "Trocar foto" : "Adicionar foto"}
        </label>
      </form>

      {foto && (
        <AcaoBotao
          acao={removerFoto.bind(null, alvo, id)}
          confirmar="Remover a foto? O arquivo é apagado do disco."
        >
          Remover
        </AcaoBotao>
      )}

      {state?.erro && (
        <span className="w-full text-xs text-red-400">{state.erro}</span>
      )}
    </div>
  );
}

/** Foto em tamanho de card, com a área de envio embaixo. */
export function FotoUpload({
  alvo,
  id,
  foto,
  legenda,
}: {
  alvo: AlvoFoto;
  id: string;
  foto: string | null;
  legenda?: string;
}) {
  return (
    <div className="space-y-3">
      {foto ? (
        <a href={foto} target="_blank" rel="noreferrer" className="block">
          <img
            src={foto}
            alt={legenda ?? "Foto"}
            className="max-h-72 w-full rounded-lg border border-zinc-800 object-cover transition hover:opacity-90"
          />
        </a>
      ) : (
        <div className="rounded-lg border border-dashed border-zinc-800 px-4 py-8 text-center">
          <p className="text-sm text-zinc-500">Sem foto ainda.</p>
          <p className="mt-1 text-xs text-zinc-600">
            JPG, PNG, WebP ou GIF até {TAMANHO_MAX_MB} MB.
          </p>
        </div>
      )}

      <FotoBotao alvo={alvo} id={id} foto={foto} />
    </div>
  );
}
