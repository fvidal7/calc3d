/**
 * Precificação de venda — quanto COBRAR.
 *
 * Módulo puro, como o `custo.ts`: o painel do projeto calcula enquanto o usuário
 * mexe nos campos e a gravação usa o mesmo resultado.
 *
 * Este arquivo é a simulação, feita com a configuração atual; quem calcula o
 * realizado, a partir dos snapshots gravados em cada pedido, é o `venda.ts`.
 * Os dois tratam taxa e imposto da mesma forma, senão o preço sugerido aqui não
 * fecharia com o lucro apurado lá.
 *
 * As duas contas que este arquivo existe para não deixar confundir:
 *
 *   markup  = lucro / CUSTO   -> "custo + 40%"
 *   margem  = lucro / PREÇO   -> "40% de margem"
 *
 * Não são a mesma coisa: 40% de markup dá 28,6% de margem. Quem quer margem de
 * 40% precisa cobrar custo ÷ 0,6, que é markup de 66,7%.
 *
 * E há o pedaço que quase toda planilha caseira esquece: a plataforma (Mercado
 * Livre, Shopee, maquininha) fica com uma fatia do PREÇO, não do custo. Somar
 * a taxa ao custo antes de aplicar a margem dá um preço menor do que o
 * necessário — por isso o preço por margem desejada divide por
 * (1 − margem − taxa) em vez de multiplicar o custo por algo.
 */

export const MODOS_PRECO = [
  { valor: "margem", label: "Por margem desejada" },
  { valor: "markup", label: "Por markup sobre o custo" },
  { valor: "preco", label: "Preço que eu escolhi" },
] as const;

export type ModoPreco = (typeof MODOS_PRECO)[number]["valor"];

export const ARREDONDAMENTOS = [
  { valor: "nenhum", label: "Centavo exato" },
  { valor: "real", label: "Real inteiro" },
  { valor: "noventa", label: "Terminar em ,90" },
  { valor: "dez", label: "Dezena inteira" },
] as const;

export type Arredondamento = (typeof ARREDONDAMENTOS)[number]["valor"];

export type PrecoInput = {
  /** Custo consolidado do projeto (impressões + peças + mão de obra). */
  custoCents: number;
  /** Embalagem, etiqueta, envio: sai do seu bolso em cada venda. */
  embalagemCents?: number;
  /** % que a plataforma/maquininha retém do preço final. */
  taxaPlataformaPct?: number;
  /** Parcela fixa por venda (tarifa por transação). */
  taxaFixaVendaCents?: number;
  /** Imposto sobre a receita (MEI, Simples). Incide sobre o preço, como a taxa. */
  impostoPct?: number;
  modo: ModoPreco;
  /** Modo "margem": quanto do preço deve sobrar como lucro. */
  margemPct?: number;
  /** Modo "markup": quanto se soma por cima do custo. */
  markupPct?: number;
  /** Modo "preco": o valor que o usuário digitou. */
  precoCents?: number;
  arredondar?: Arredondamento;
};

export type PrecoResultado = {
  /** Custo + embalagem: tudo que sai do bolso antes das taxas. */
  custoBaseCents: number;
  precoCents: number;
  taxasCents: number;
  impostoCents: number;
  /** O que cai na conta depois das taxas e do imposto. */
  recebeCents: number;
  lucroCents: number;
  /** lucro / preço, em %. */
  margemRealPct: number;
  /** lucro / custo, em % — o markup que o preço acabou representando. */
  markupEfetivoPct: number;
  /** Preço de lucro zero: abaixo dele a venda dá prejuízo. */
  precoMinimoCents: number;
  /** false quando margem + taxa + imposto ≥ 100%: nenhum preço fecha a conta. */
  possivel: boolean;
};

const fracao = (pct: number | undefined) => Math.max(0, pct ?? 0) / 100;

/**
 * Arredonda SEMPRE para cima: arredondar para baixo é dar desconto silencioso
 * justo depois de calcular a margem com cuidado.
 */
export function arredondarPreco(cents: number, modo: Arredondamento): number {
  if (!Number.isFinite(cents) || cents <= 0) return 0;

  switch (modo) {
    case "real":
      return Math.ceil(cents / 100) * 100;
    case "dez":
      return Math.ceil(cents / 1000) * 1000;
    case "noventa":
      // Menor valor terminado em ,90 que não fica abaixo do preço calculado.
      return Math.max(0, Math.ceil((cents - 90) / 100)) * 100 + 90;
    default:
      return Math.round(cents);
  }
}

export function calcularPreco(input: PrecoInput): PrecoResultado {
  const taxa = Math.min(0.99, fracao(input.taxaPlataformaPct));
  const imposto = Math.min(0.99, fracao(input.impostoPct));
  const fixa = Math.max(0, input.taxaFixaVendaCents ?? 0);

  // Taxa da plataforma e imposto saem os dois de uma fatia do PREÇO, então para
  // a conta do preço eles são a mesma coisa: parte do que o comprador paga que
  // nunca foi sua. Só na exibição vale separar, porque um é da plataforma e o
  // outro é do governo.
  const retido = Math.min(0.99, taxa + imposto);

  const custoBaseCents = Math.max(
    0,
    input.custoCents + Math.max(0, input.embalagemCents ?? 0),
  );

  const precoMinimoCents = Math.ceil((custoBaseCents + fixa) / (1 - retido));

  let bruto = 0;
  let possivel = true;

  if (input.modo === "preco") {
    bruto = Math.max(0, input.precoCents ?? 0);
  } else if (input.modo === "markup") {
    bruto = custoBaseCents * (1 + fracao(input.markupPct));
  } else {
    const margem = fracao(input.margemPct);
    if (margem + retido >= 1) possivel = false;
    else bruto = (custoBaseCents + fixa) / (1 - margem - retido);
  }

  const precoCents = possivel ? arredondarPreco(bruto, input.arredondar ?? "nenhum") : 0;
  const taxasCents = precoCents > 0 ? Math.round(precoCents * taxa) + fixa : 0;
  const impostoCents = precoCents > 0 ? Math.round(precoCents * imposto) : 0;
  const recebeCents = precoCents - taxasCents - impostoCents;
  const lucroCents = recebeCents - custoBaseCents;

  return {
    custoBaseCents,
    precoCents,
    taxasCents,
    impostoCents,
    recebeCents,
    lucroCents,
    margemRealPct: precoCents > 0 ? (lucroCents / precoCents) * 100 : 0,
    markupEfetivoPct: custoBaseCents > 0 ? (lucroCents / custoBaseCents) * 100 : 0,
    precoMinimoCents,
    possivel,
  };
}

/** "custo + 40%" vale 28,6% de margem. */
export function margemDeMarkup(markupPct: number): number {
  const m = Math.max(0, markupPct) / 100;
  return (m / (1 + m)) * 100;
}

/** Para 40% de margem é preciso markup de 66,7%. */
export function markupDeMargem(margemPct: number): number {
  const m = Math.min(99.9, Math.max(0, margemPct)) / 100;
  return (m / (1 - m)) * 100;
}
