/**
 * Cores dos gráficos e das barras de custo.
 *
 * O mesmo componente de custo tem sempre a mesma cor em todo o app — filamento
 * é laranja no painel, na barra do projeto e na legenda. Como o Recharts recebe
 * hex e o resto da UI usa classe do Tailwind, os dois moram juntos aqui para
 * não saírem do lugar um sem o outro.
 */

export const CORES_CUSTO = {
  filamento: { rotulo: "Filamento", hex: "#f97316", classe: "bg-orange-500" },
  energia: { rotulo: "Energia", hex: "#fbbf24", classe: "bg-amber-400" },
  maquina: {
    rotulo: "Depreciação + manutenção",
    hex: "#71717a",
    classe: "bg-zinc-500",
  },
  extra: { rotulo: "Extras", hex: "#f43f5e", classe: "bg-rose-500" },
  pecas: { rotulo: "Peças compradas", hex: "#0ea5e9", classe: "bg-sky-500" },
  maoObra: { rotulo: "Mão de obra", hex: "#8b5cf6", classe: "bg-violet-500" },
} as const;

export type ChaveCusto = keyof typeof CORES_CUSTO;

/**
 * Cores do lado da receita. Ficam separadas das de custo porque respondem
 * outra pergunta: ali as fatias são componentes do gasto de fabricar, aqui são
 * o que entrou e para onde foi. O laranja se repete de propósito — custo é
 * laranja no app inteiro, inclusive quando é o custo do que saiu pela porta.
 */
export const CORES_VENDA = {
  receita: { rotulo: "Receita", hex: "#10b981", classe: "bg-emerald-500" },
  custo: { rotulo: "Custo das peças", hex: "#f97316", classe: "bg-orange-500" },
  taxas: { rotulo: "Taxas e imposto", hex: "#71717a", classe: "bg-zinc-500" },
  lucro: { rotulo: "Lucro", hex: "#fbbf24", classe: "bg-amber-400" },
} as const;

export type ChaveVenda = keyof typeof CORES_VENDA;

/** Paleta cíclica para séries que não têm cor fixa, como os materiais. */
export const PALETA = [
  "#f97316",
  "#0ea5e9",
  "#fbbf24",
  "#8b5cf6",
  "#10b981",
  "#f43f5e",
  "#38bdf8",
  "#a3e635",
  "#e879f9",
  "#94a3b8",
] as const;

export function corDaSerie(indice: number): string {
  return PALETA[indice % PALETA.length];
}

/** Estilo do tooltip do Recharts, igual ao dos cards escuros. */
export const TOOLTIP_ESCURO = {
  backgroundColor: "#18181b",
  border: "1px solid #3f3f46",
  borderRadius: "0.5rem",
  fontSize: "0.8rem",
} as const;
