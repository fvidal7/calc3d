"use client";

import type { RoloDaFila } from "@/lib/fila";
import { formatNumero } from "@/lib/money";

/** A bolinha com a cor do rolo. Vazada quando a cor ainda não foi escolhida. */
export function Bolinha({ hex }: { hex: string | null | undefined }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-3.5 shrink-0 rounded-full border ${
        hex ? "border-zinc-500" : "border-dashed border-amber-400"
      }`}
      style={hex ? { backgroundColor: hex } : undefined}
    />
  );
}

/** Opções de rolo, com os que já acabaram separados no fim. */
export function OpcoesDeRolo({ rolos }: { rolos: RoloDaFila[] }) {
  const emUso = rolos.filter((r) => !r.acabado);
  const acabados = rolos.filter((r) => r.acabado);
  const opcao = (r: RoloDaFila) => (
    <option key={r.id} value={r.id}>
      {r.nome}
      {r.acabado ? "" : ` (${formatNumero(r.pesoRestanteG)} g)`}
    </option>
  );
  return (
    <>
      {emUso.map(opcao)}
      {acabados.length > 0 && <optgroup label="Acabados">{acabados.map(opcao)}</optgroup>}
    </>
  );
}

/**
 * Uma etiqueta por parte da peça, com cor, rolo e gramas. É um <select> de
 * verdade por baixo: trocar o rolo é um clique, e funciona pelo teclado.
 */
export function EscolhaDeRolos({
  partes,
  escolhidos,
  rolos,
  aoTrocar,
  cobrar = false,
}: {
  partes: { gramas: number; aposPausa: boolean }[];
  escolhidos: (string | null)[];
  rolos: RoloDaFila[];
  aoTrocar: (indice: number, id: string) => void;
  /** A pessoa tentou confirmar: destaca o que falta. */
  cobrar?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {partes.map((p, i) => {
        const rolo = rolos.find((r) => r.id === escolhidos[i]);
        const curto = rolo && !rolo.acabado && rolo.pesoRestanteG < p.gramas;
        return (
          <label
            key={i}
            className={`relative inline-flex items-center gap-1.5 rounded-full border py-1 pr-2.5 pl-1.5 text-sm transition focus-within:ring-2 focus-within:ring-orange-500 hover:border-zinc-500 ${
              rolo
                ? "border-zinc-700 bg-zinc-800"
                : `border-amber-700 bg-amber-950 text-amber-200 ${cobrar ? "ring-2 ring-amber-500" : ""}`
            }`}
          >
            <Bolinha hex={rolo?.hex} />
            <span>
              {rolo?.nome ?? (p.aposPausa ? "Cor depois da pausa?" : "Qual rolo?")}{" "}
              <span className="text-zinc-400 tabular-nums">
                {formatNumero(p.gramas, 1)} g
              </span>
              {curto && <span className="text-amber-400"> (tem menos no rolo)</span>}
            </span>
            <select
              aria-label={`Rolo da parte ${i + 1}, ${formatNumero(p.gramas, 1)} gramas`}
              value={escolhidos[i] ?? ""}
              onChange={(e) => aoTrocar(i, e.target.value)}
              className="absolute inset-0 cursor-pointer bg-zinc-900 text-zinc-100 opacity-0"
            >
              <option value="" disabled>
                Escolha o rolo
              </option>
              <OpcoesDeRolo rolos={rolos} />
            </select>
          </label>
        );
      })}
    </div>
  );
}
