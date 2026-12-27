"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { desfazer } from "@/actions/fila";

type Mensagem = {
  texto: string;
  /** Ressalva que a pessoa precisa ler (rolo zerado, por exemplo). */
  detalhe?: string;
  desfazer?: { trabalhoId?: string; impressaoId?: string };
};

const Contexto = createContext<(m: Mensagem) => void>(() => {});
export const useAviso = () => useContext(Contexto);

/**
 * A barra que confirma o que acabou de ser registrado e oferece "Desfazer". Mora
 * no layout porque o cartão que a disparou some da tela no mesmo instante. É ela
 * que permite registrar com um clique, sem janela de "tem certeza?".
 */
export function AvisoProvider({ children }: { children: ReactNode }) {
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [pendente, iniciar] = useTransition();
  const avisar = useCallback((m: Mensagem) => setMensagem(m), []);

  useEffect(() => {
    // Com ressalva para ler, fica até a pessoa fechar.
    if (!mensagem || mensagem.detalhe || pendente) return;
    const t = setTimeout(() => setMensagem(null), 12_000);
    return () => clearTimeout(t);
  }, [mensagem, pendente]);

  return (
    <Contexto.Provider value={avisar}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-4"
      >
        {mensagem && (
          <div className="pointer-events-auto flex max-w-xl items-center gap-3 rounded-lg border border-zinc-700 bg-zinc-800 py-2 pr-2 pl-4 text-sm shadow-xl shadow-black/50">
            <div>
              <p className="text-zinc-100">{mensagem.texto}</p>
              {mensagem.detalhe && (
                <p className="mt-0.5 text-xs text-amber-300">{mensagem.detalhe}</p>
              )}
            </div>
            {mensagem.desfazer && (
              <button
                type="button"
                className="shrink-0 rounded-md px-3 py-1.5 font-medium text-orange-400 hover:bg-zinc-700 disabled:opacity-50"
                disabled={pendente}
                onClick={() =>
                  iniciar(async () => {
                    const r = await desfazer(mensagem.desfazer!);
                    setMensagem(r.erro ? { texto: r.erro } : null);
                  })
                }
              >
                {pendente ? "Desfazendo..." : "Desfazer"}
              </button>
            )}
            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() => setMensagem(null)}
              className="shrink-0 rounded-md px-2 py-1 text-zinc-400 hover:text-zinc-100"
            >
              ✕
            </button>
          </div>
        )}
      </div>
    </Contexto.Provider>
  );
}
