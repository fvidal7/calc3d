/**
 * Motor de cálculo de custo.
 *
 * Módulo PURO de propósito: sem Prisma, sem `server-only`, sem I/O. O formulário
 * de impressão importa exatamente estas funções para mostrar o custo em tempo
 * real enquanto o usuário digita, e a server action usa as mesmas na hora de
 * gravar. Um motor só, sem risco de a tela e o banco discordarem.
 */

export type ConsumoInput = {
  gramasUsadas: number;
  /** R$/g já congelado (ver custoPorGrama). */
  custoPorGrama: number;
};

export type CalculoInput = {
  consumos: ConsumoInput[];
  tempoHoras: number;
  /** Consumo médio medido na tomada, em watts. */
  potenciaW: number;
  /** Tarifa em R$/kWh. */
  custoKwh: number;
  qtdPecas: number;
  custoExtraCents?: number;
  /** Depreciação só entra se ligada nas configurações E a impressora tiver os dados. */
  usarDepreciacao?: boolean;
  valorCompraCents?: number | null;
  vidaUtilHoras?: number | null;
  custoManutencaoHoraCents?: number | null;
};

export type ConsumoCalculado = ConsumoInput & { custoCents: number };

export type CalculoResultado = {
  consumos: ConsumoCalculado[];
  gramasTotais: number;
  energiaKwh: number;
  custoFilamentoCents: number;
  custoEnergiaCents: number;
  custoDepreciacaoCents: number;
  custoManutencaoCents: number;
  custoExtraCents: number;
  custoTotalCents: number;
  custoPorPecaCents: number;
};

const emCentavos = (reais: number) =>
  Number.isFinite(reais) ? Math.round(reais * 100) : 0;

/** Custo por grama de um rolo, em R$/g. O frete rateado entra aqui. */
export function custoPorGrama(
  precoPagoCents: number,
  freteCents: number,
  pesoLiquidoG: number,
): number {
  if (!pesoLiquidoG || pesoLiquidoG <= 0) return 0;
  return (precoPagoCents + freteCents) / 100 / pesoLiquidoG;
}

/**
 * O mesmo preço convertido para R$/kg, em centavos — é a unidade em que o
 * filamento é anunciado, e a única que serve para comparar duas lojas.
 * Passe `freteCents: 0` para ter o preço de vitrine em vez do custo real.
 */
export function precoPorKgCents(
  precoPagoCents: number,
  freteCents: number,
  pesoLiquidoG: number,
): number {
  if (!pesoLiquidoG || pesoLiquidoG <= 0) return 0;
  return Math.round(((precoPagoCents + freteCents) / pesoLiquidoG) * 1000);
}

export function calcularCusto(input: CalculoInput): CalculoResultado {
  // Arredonda cada consumo individualmente e só depois soma, para que o
  // breakdown exibido feche exatamente com o total gravado.
  const consumos: ConsumoCalculado[] = input.consumos.map((c) => ({
    ...c,
    custoCents: emCentavos(c.gramasUsadas * c.custoPorGrama),
  }));

  const custoFilamentoCents = consumos.reduce((s, c) => s + c.custoCents, 0);
  const gramasTotais = consumos.reduce((s, c) => s + c.gramasUsadas, 0);

  const energiaKwh = (input.potenciaW / 1000) * input.tempoHoras;
  const custoEnergiaCents = emCentavos(energiaKwh * input.custoKwh);

  let custoDepreciacaoCents = 0;
  if (
    input.usarDepreciacao &&
    input.valorCompraCents &&
    input.vidaUtilHoras &&
    input.vidaUtilHoras > 0
  ) {
    custoDepreciacaoCents = Math.round(
      (input.valorCompraCents / input.vidaUtilHoras) * input.tempoHoras,
    );
  }

  const custoManutencaoCents = Math.round(
    (input.custoManutencaoHoraCents ?? 0) * input.tempoHoras,
  );

  const custoExtraCents = input.custoExtraCents ?? 0;

  const custoTotalCents =
    custoFilamentoCents +
    custoEnergiaCents +
    custoDepreciacaoCents +
    custoManutencaoCents +
    custoExtraCents;

  const qtd = Math.max(1, Math.floor(input.qtdPecas || 1));

  return {
    consumos,
    gramasTotais,
    energiaKwh,
    custoFilamentoCents,
    custoEnergiaCents,
    custoDepreciacaoCents,
    custoManutencaoCents,
    custoExtraCents,
    custoTotalCents,
    custoPorPecaCents: Math.round(custoTotalCents / qtd),
  };
}

/* ------------------------------------------------------------------ *
 * Projetos: consolidam impressões + peças compradas + mão de obra.
 *
 * Só CUSTO. Receita e lucro não moram aqui: um projeto pode ser vendido
 * várias vezes, por canais com taxas diferentes, e cada venda congela os
 * próprios números — quem faz essa conta é o `venda.ts`.
 * ------------------------------------------------------------------ */

/** Custo de uma unidade do lote, em R$/un. O frete rateado entra aqui. */
export function custoUnitarioPeca(
  precoTotalCents: number,
  freteCents: number,
  qtdComprada: number,
): number {
  if (!qtdComprada || qtdComprada <= 0) return 0;
  return (precoTotalCents + freteCents) / 100 / qtdComprada;
}

export type ImpressaoDoProjeto = {
  status: string;
  qtdPecas: number;
  tempoHoras: number;
  custoFilamentoCents: number;
  custoEnergiaCents: number;
  custoDepreciacaoCents: number;
  custoManutencaoCents: number;
  custoExtraCents: number;
  custoTotalCents: number;
};

export type PecaDoProjeto = {
  quantidadeUsada: number;
  /** R$/un já congelado (ver custoUnitarioPeca). */
  custoUnitario: number;
};

export type ProjetoInput = {
  impressoes: ImpressaoDoProjeto[];
  pecas: PecaDoProjeto[];
  horasMaoObra: number;
  custoMaoObraHoraCents: number;
};

export type ProjetoResultado = {
  pecas: (PecaDoProjeto & { custoCents: number })[];
  custoFilamentoCents: number;
  custoEnergiaCents: number;
  custoMaquinaCents: number; // depreciação + manutenção
  custoExtraCents: number;
  custoImpressoesCents: number;
  custoPecasCents: number;
  custoMaoObraCents: number;
  custoTotalCents: number;
  /** Quanto das impressões foi para o lixo (status = falha). */
  desperdicioCents: number;
  horasImpressao: number;
  /** Peças prontas que este projeto entregou — o estoque de acabados vem daqui. */
  pecasProduzidas: number;
  custoPorPecaCents: number;
};

export function calcularProjeto(input: ProjetoInput): ProjetoResultado {
  // Impressões entram INTEIRAS, inclusive as que falharam: o filamento e a
  // energia foram gastos do mesmo jeito para chegar no objeto final.
  const soma = (f: (i: ImpressaoDoProjeto) => number) =>
    input.impressoes.reduce((s, i) => s + f(i), 0);

  const custoImpressoesCents = soma((i) => i.custoTotalCents);

  // Mesmo critério do cálculo da impressão: arredonda linha a linha e só
  // depois soma, para o breakdown exibido fechar com o total.
  const pecas = input.pecas.map((p) => ({
    ...p,
    custoCents: Math.round(p.quantidadeUsada * p.custoUnitario * 100),
  }));
  const custoPecasCents = pecas.reduce((s, p) => s + p.custoCents, 0);

  const custoMaoObraCents = Math.round(
    Math.max(0, input.horasMaoObra) * input.custoMaoObraHoraCents,
  );

  const custoTotalCents =
    custoImpressoesCents + custoPecasCents + custoMaoObraCents;

  const pecasProduzidas = input.impressoes
    .filter((i) => i.status !== "falha")
    .reduce((s, i) => s + i.qtdPecas, 0);

  return {
    pecas,
    custoFilamentoCents: soma((i) => i.custoFilamentoCents),
    custoEnergiaCents: soma((i) => i.custoEnergiaCents),
    custoMaquinaCents: soma(
      (i) => i.custoDepreciacaoCents + i.custoManutencaoCents,
    ),
    custoExtraCents: soma((i) => i.custoExtraCents),
    custoImpressoesCents,
    custoPecasCents,
    custoMaoObraCents,
    custoTotalCents,
    desperdicioCents: input.impressoes
      .filter((i) => i.status === "falha")
      .reduce((s, i) => s + i.custoTotalCents, 0),
    horasImpressao: soma((i) => i.tempoHoras),
    pecasProduzidas,
    custoPorPecaCents:
      pecasProduzidas > 0 ? Math.round(custoTotalCents / pecasProduzidas) : 0,
  };
}

export const STATUS_IMPRESSAO = ["sucesso", "falha", "parcial"] as const;
export type StatusImpressao = (typeof STATUS_IMPRESSAO)[number];

export const STATUS_PROJETO = ["em_andamento", "concluido"] as const;
export type StatusProjeto = (typeof STATUS_PROJETO)[number];

export const CATEGORIAS_PECA = [
  { valor: "parafuso", label: "Parafuso / porca" },
  { valor: "ima", label: "Ímã" },
  { valor: "rolamento", label: "Rolamento / eixo" },
  { valor: "eletronica", label: "Eletrônica" },
  { valor: "outro", label: "Outro" },
] as const;

export function labelCategoria(valor: string): string {
  return CATEGORIAS_PECA.find((c) => c.valor === valor)?.label ?? valor;
}

export const MATERIAIS = [
  "PLA",
  "PLA+",
  "PETG",
  "ABS",
  "ASA",
  "TPU",
  "PLA-CF",
  "PETG-CF",
  "Nylon",
  "Resina",
  "Outro",
] as const;
