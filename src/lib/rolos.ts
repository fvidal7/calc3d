/**
 * Qual rolo saiu nesta impressão?
 *
 * O fatiador grava a cor em hexadecimal ("#DCC7A1") e o cadastro de rolos guarda
 * o nome ("Bege"). Casar só pelo material, como era antes, sempre escolhia o
 * primeiro PLA da lista: a peça bege ia parar no rolo preto, sem aviso.
 *
 * A comparação é por FAMÍLIA de cor e não por distância pura. Verde-militar
 * (#5B6340) está mais perto do cinza do que do verde-bandeira em qualquer
 * métrica, mas ninguém que tem um rolo "Verde" lançaria a peça no cinza.
 *
 * Puro: roda no navegador e no servidor.
 */

export type Familia =
  | "preto"
  | "branco"
  | "cinza"
  | "bege"
  | "marrom"
  | "vermelho"
  | "laranja"
  | "amarelo"
  | "verde"
  | "ciano"
  | "azul"
  | "roxo"
  | "rosa";

const HEX_DA_FAMILIA: Record<Familia, string> = {
  preto: "#2b2b2d",
  branco: "#f7f7f5",
  cinza: "#8b8f94",
  bege: "#dcc7a1",
  marrom: "#7a4e2d",
  vermelho: "#c8372d",
  laranja: "#f07a24",
  amarelo: "#f2c531",
  verde: "#3f9a4f",
  ciano: "#19b5c9",
  azul: "#2d62c4",
  roxo: "#7747b5",
  rosa: "#ec86ad",
};

/** Nomes que aparecem nos rolos; o primeiro que casar vence. */
const NOMES: [RegExp, Familia, string?][] = [
  [/militar|oliva|musgo/, "verde", "#5b6340"],
  [/pret[oa]|black/, "preto"],
  [/branc[oa]|white|natural/, "branco"],
  [/cinza|grafite|prata|silver|gray|grey/, "cinza"],
  [/bege|areia|creme|marfim|pele|nude/, "bege"],
  [/marrom|madeira|chocolate|cafe|bronze|cobre/, "marrom"],
  [/vermelh|vinho|red/, "vermelho"],
  [/laranja|orange/, "laranja"],
  [/amarel|dourad|ouro|gold|yellow/, "amarelo"],
  [/ciano|turquesa|tiffany|cyan/, "ciano"],
  [/verde|green/, "verde"],
  [/azul|blue/, "azul"],
  [/rox[oa]|lilas|violeta|purple/, "roxo"],
  [/rosa|pink|magenta/, "rosa"],
];

function semAcento(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function hexValido(bruto: unknown): string | null {
  const m = String(bruto ?? "")
    .trim()
    .match(/^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/i);
  return m ? `#${m[1].toLowerCase()}` : null;
}

function hsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };

  const s = d / (1 - Math.abs(2 * l - 1));
  const h =
    max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

export function familiaDoHex(hex: string): Familia {
  const { h, s, l } = hsl(hex);
  if (l < 0.2 && s < 0.35) return "preto";
  if (l < 0.08) return "preto";
  if (l > 0.93) return "branco";
  if (s < 0.1) return l > 0.85 ? "branco" : "cinza";

  if (h < 15 || h >= 345) return l > 0.7 ? "rosa" : "vermelho";
  if (h < 62) {
    if (l > 0.6 && s < 0.7) return "bege";
    if (l < 0.42) return h < 48 ? "marrom" : "verde";
    return h < 40 ? "laranja" : "amarelo";
  }
  if (h < 168) return "verde";
  if (h < 200) return "ciano";
  if (h < 255) return "azul";
  if (h < 300) return "roxo";
  return "rosa";
}

/** A cor de um rolo para desenhar na tela: a escolhida, senão a do nome. */
export function hexDoRolo(rolo: { cor: string; corHex?: string | null }): string | null {
  const escolhida = hexValido(rolo.corHex);
  if (escolhida) return escolhida;
  const nome = semAcento(rolo.cor);
  const achado = NOMES.find(([padrao]) => padrao.test(nome));
  return achado ? (achado[2] ?? HEX_DA_FAMILIA[achado[1]]) : null;
}

function distancia(a: string, b: string): number {
  return Math.hypot(
    ...[1, 3, 5].map(
      (i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16),
    ),
  );
}

export type RoloParaCasar = {
  id: string;
  material: string;
  cor: string;
  corHex: string | null;
  pesoRestanteG: number;
  status: string;
};

/**
 * O rolo mais provável para uma parte da impressão, ou null quando nenhum tem a
 * cor. Null é resposta, não falha: a tela pede a escolha em vez de chutar.
 *
 *  1. o rolo escolhido da última vez neste arquivo, se ainda estiver em uso;
 *  2. acabou? outro rolo em uso da mesma cor e material;
 *  3. sem escolha anterior: a família da cor que o fatiador gravou.
 */
export function acharRolo(
  parte: { gramas: number; corHex: string | null; filamentoId?: string | null },
  material: string | null,
  rolos: RoloParaCasar[],
): RoloParaCasar | null {
  const lembrado = parte.filamentoId
    ? rolos.find((r) => r.id === parte.filamentoId)
    : undefined;
  if (lembrado?.status === "ativo") return lembrado;

  const hex = lembrado ? hexDoRolo(lembrado) : hexValido(parte.corHex);
  if (!hex) return null;

  const alvo = (lembrado?.material ?? material)?.trim().toUpperCase();
  const candidatos = rolos.filter((r) => {
    if (r.status !== "ativo") return false;
    if (alvo && r.material.trim().toUpperCase() !== alvo) return false;
    const cor = hexDoRolo(r);
    return cor !== null && familiaDoHex(cor) === familiaDoHex(hex);
  });

  // Entre dois pretos, primeiro o que dá conta da peça; entre esses, o que está
  // mais perto do fim, porque é o que a pessoa costuma querer terminar.
  candidatos.sort((a, b) => {
    const cabeA = a.pesoRestanteG >= parte.gramas ? 0 : 1;
    const cabeB = b.pesoRestanteG >= parte.gramas ? 0 : 1;
    if (cabeA !== cabeB) return cabeA - cabeB;
    const d = distancia(hexDoRolo(a)!, hex) - distancia(hexDoRolo(b)!, hex);
    return Math.abs(d) > 40 ? d : a.pesoRestanteG - b.pesoRestanteG;
  });

  return candidatos[0] ?? null;
}
