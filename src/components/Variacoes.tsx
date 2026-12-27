import Link from "next/link";
import { abrirVariacao, cancelarVariacao, excluirVariacao } from "@/actions/variacoes";
import { formatData } from "@/lib/money";
import { cabeNaMesa, MESA_MM, type Medidas } from "@/lib/stl";
import type { VariacaoResumida } from "@/lib/variacoes";
import { AcaoBotao } from "./AcaoBotao";
import { AtualizarSozinho } from "./AtualizarSozinho";

const mm = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const medidas = (m: Medidas) => `${mm(m.x)} × ${mm(m.y)} × ${mm(m.z)} mm`;

function duracao(s: number): string {
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

/** As variações já geradas de um modelo, com o que dá para fazer com cada uma. */
export function Variacoes({
  modeloId,
  variacoes,
}: {
  modeloId: string;
  variacoes: VariacaoResumida[];
}) {
  if (variacoes.length === 0) return null;
  const andando = variacoes.some((v) => v.estado === "gerando" || v.estado === "espera");

  return (
    <section id="variacoes" className="scroll-mt-20">
      {andando && <AtualizarSozinho intervaloMs={2000} />}
      <h2 className="mt-10 mb-2 text-base font-semibold text-zinc-100">Variações</h2>
      <ul className="divide-y divide-zinc-800">
        {variacoes.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-zinc-100">
                {v.nome}
                {v.peca && (
                  <span className="font-normal text-zinc-400">
                    , {v.peca.replaceAll("_", " ")}
                  </span>
                )}
              </p>
              <Situacao v={v} />
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {v.estado === "pronta" && (
                <AcaoBotao
                  acao={abrirVariacao.bind(null, v.id)}
                  variant="secondary"
                  aviso="Abrindo no Bambu Studio."
                >
                  Abrir no Bambu
                </AcaoBotao>
              )}
              <Link
                href={`/catalogo/${modeloId}/variacao?de=${v.id}`}
                className="rounded-md px-2.5 py-1 text-xs font-medium text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                Partir desta
              </Link>
              {v.estado === "gerando" || v.estado === "espera" ? (
                <AcaoBotao acao={cancelarVariacao.bind(null, v.id)}>Cancelar</AcaoBotao>
              ) : (
                <AcaoBotao
                  acao={excluirVariacao.bind(null, v.id)}
                  confirmar={
                    v.estado === "pronta"
                      ? `Excluir "${v.nome}" e o STL dela? O 3MF que você fatiou fica.`
                      : undefined
                  }
                >
                  Excluir
                </AcaoBotao>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Situacao({ v }: { v: VariacaoResumida }) {
  if (v.estado === "gerando" || v.estado === "espera") {
    return (
      <p className="mt-0.5 text-xs text-orange-400" role="status">
        {v.estado === "gerando"
          ? "Gerando a peça. Pode levar alguns minutos, e dá para sair desta tela."
          : "Esperando as outras terminarem."}
      </p>
    );
  }
  if (v.estado === "erro") return <p className="mt-0.5 text-xs text-red-300">{v.erro}</p>;
  if (v.estado === "sumiu") {
    return (
      <p className="mt-0.5 text-xs text-amber-400">
        O STL foi apagado. Parta desta para gerar de novo.
      </p>
    );
  }
  return (
    <>
      <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-zinc-400 tabular-nums">
        <span>{formatData(v.criadoEm)}</span>
        {v.medidas && <span>{medidas(v.medidas)}</span>}
        {v.segundos !== null && <span>gerada em {duracao(v.segundos)}</span>}
      </p>
      {v.medidas && !cabeNaMesa(v.medidas) && (
        <p className="mt-0.5 text-xs text-amber-400">
          Passa dos {MESA_MM} mm da mesa da A1 mini.
        </p>
      )}
    </>
  );
}
