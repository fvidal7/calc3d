/**
 * O que a venda deixou.
 *
 * Módulo PURO, como o `custo.ts` e o `preco.ts`: sem Prisma, sem I/O. O
 * formulário mostra o lucro enquanto o usuário digita e a server action grava
 * com as mesmas funções.
 *
 * A divisão de trabalho entre os três módulos:
 *
 *   custo.ts   quanto SAIU para fabricar        (filamento, energia, peças)
 *   preco.ts   quanto DEVERIA cobrar            (simulação, antes de vender)
 *   venda.ts   quanto SOBROU de fato            (realizado, depois de vender)
 *
 * O `preco.ts` trabalha com a configuração atual; este aqui trabalha só com os
 * snapshots gravados na venda. É o que garante que mudar a taxa da plataforma
 * hoje não reescreva o lucro de um pedido de março.
 *
 * A venda tem cabeçalho e linhas porque um pedido leva itens de projetos
 * diferentes num frete só. Isso obriga a ratear frete, desconto e taxas entre
 * as linhas — é o que `ratear` faz, sem perder nem inventar centavo.
 */

/**
 * `conta`    a venda entra no faturamento.
 * `ocupa`    as unidades saíram do estoque de peças prontas.
 * `aguarda`  a peça ainda tem de chegar ao comprador — é o que dá sentido ao
 *            prazo da encomenda. Entregue cumpriu; cancelado e devolvido não
 *            devem mais nada.
 *
 * Reservado ocupa mas não fatura: a peça está separada para alguém, o dinheiro
 * não entrou. Cancelado e devolvido não fazem nem um nem outro — a peça voltou
 * para a prateleira. A exceção é a devolução em que a peça NÃO voltou vendável:
 * ver `ocupaEstoqueDaVenda`, que é quem a tela deve chamar.
 */
export const STATUS_VENDA = [
  { valor: "reservado", label: "Reservado", conta: false, ocupa: true, aguarda: true, tom: "warn" },
  { valor: "pago", label: "Pago", conta: true, ocupa: true, aguarda: true, tom: "good" },
  { valor: "enviado", label: "Enviado", conta: true, ocupa: true, aguarda: true, tom: "good" },
  { valor: "entregue", label: "Entregue", conta: true, ocupa: true, aguarda: false, tom: "good" },
  { valor: "cancelado", label: "Cancelado", conta: false, ocupa: false, aguarda: false, tom: "neutral" },
  { valor: "devolvido", label: "Devolvido", conta: false, ocupa: false, aguarda: false, tom: "danger" },
] as const;

export type StatusVenda = (typeof STATUS_VENDA)[number]["valor"];

/**
 * O próximo passo natural do funil. Um botão por situação encheria a linha de
 * seis botões; o que se quer quase sempre é só empurrar a venda adiante.
 */
const PROXIMO: Record<string, { status: StatusVenda; label: string }> = {
  reservado: { status: "pago", label: "Marcar pago" },
  pago: { status: "enviado", label: "Marcar enviado" },
  enviado: { status: "entregue", label: "Marcar entregue" },
  cancelado: { status: "pago", label: "Reabrir" },
  devolvido: { status: "pago", label: "Reabrir" },
};

/** Rótulo dos pedidos lançados sem canal. */
export const SEM_CANAL = "Não informado";

const porStatus = (valor: string) =>
  STATUS_VENDA.find((s) => s.valor === valor);

export function proximoStatusVenda(
  status: string,
): { status: StatusVenda; label: string } | null {
  return PROXIMO[status] ?? null;
}

export function contaReceita(status: string): boolean {
  return porStatus(status)?.conta ?? false;
}

export function ocupaEstoque(status: string): boolean {
  return porStatus(status)?.ocupa ?? false;
}

/** O pedido ainda deve a entrega — é o que faz o prazo da encomenda correr. */
export function aguardaEntrega(status: string): boolean {
  return porStatus(status)?.aguarda ?? false;
}

/**
 * O estoque visto pelo PEDIDO, e não só pelo status.
 *
 * Devolvido normalmente libera a peça: ela voltou para a prateleira. Mas a
 * peça que voltou quebrada, ou não voltou, sumiu do estoque do mesmo jeito que
 * se tivesse sido vendida — o saldo é derivado, então a única forma de ela não
 * reaparecer disponível é continuar ocupando.
 */
export function ocupaEstoqueDaVenda(v: {
  status?: string;
  pecaVoltouEstoque?: boolean;
}): boolean {
  const status = v.status ?? "pago";
  if (status === "devolvido") return v.pecaVoltouEstoque === false;
  return ocupaEstoque(status);
}

export function labelStatusVenda(status: string): string {
  return porStatus(status)?.label ?? status;
}

export function tomStatusVenda(
  status: string,
): "neutral" | "good" | "warn" | "danger" {
  return porStatus(status)?.tom ?? "neutral";
}

/* ------------------------------------------------------------------ *
 * Rateio
 * ------------------------------------------------------------------ */

/**
 * Distribui `totalCents` entre os pesos informados. Só aceita total e pesos
 * não negativos — todos os valores rateados aqui (frete, desconto, taxas,
 * imposto) são.
 *
 * O centavo que sobra da divisão vai para as maiores frações perdidas. Sem
 * isso a soma das partes não fecha com o total e o lucro por projeto passa a
 * discordar do lucro do pedido em um ou dois centavos — exatamente o tipo de
 * diferença que faz perder a tarde conferindo relatório.
 */
export function ratear(totalCents: number, pesos: number[]): number[] {
  const n = pesos.length;
  if (n === 0) return [];

  const total = Math.max(0, Math.round(totalCents));
  if (total === 0) return pesos.map(() => 0);

  const limpos = pesos.map((p) => (Number.isFinite(p) && p > 0 ? p : 0));
  const soma = limpos.reduce((s, p) => s + p, 0);

  // Pedido sem base para ratear (tudo de graça, um brinde): divide por igual.
  const base = soma > 0 ? limpos : limpos.map(() => 1);
  const somaBase = soma > 0 ? soma : n;

  const exatos = base.map((p) => (total * p) / somaBase);
  const partes = exatos.map((v) => Math.floor(v));

  let resto = total - partes.reduce((s, v) => s + v, 0);
  const ordem = exatos
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);

  for (let k = 0; resto > 0 && k < ordem.length; k++, resto--) {
    partes[ordem[k].i] += 1;
  }

  return partes;
}

/* ------------------------------------------------------------------ *
 * Cálculo da venda
 * ------------------------------------------------------------------ */

export type ItemVendaInput = {
  /** Null num item avulso: revenda ou peça que não veio de um projeto. */
  projetoId?: string | null;
  /**
   * O produto do catálogo, quando a linha aponta para um. Anda ao lado do
   * projeto, não no lugar dele: o produto diz O QUE saiu, o projeto diz de qual
   * lote — e as vendas anteriores à fase 6 têm só o segundo.
   */
  produtoId?: string | null;
  quantidade: number;
  precoUnitarioCents: number;
  /** Custo da linha inteira, já congelado (ver `custoItemCents`). */
  custoCents: number;
};

export type VendaInput = {
  /**
   * `calcularVenda` NÃO olha o status: ela responde quanto a venda vale. Quem
   * decide se um pedido cancelado entra num total é quem soma.
   */
  status?: string;
  itens: ItemVendaInput[];
  descontoCents?: number;
  /** O cliente pagou: receita. */
  freteCobradoCents?: number;
  /** Você pagou (caixa, etiqueta, postagem): custo. */
  freteEmbalagemCents?: number;
  taxaPlataformaPct?: number;
  taxaFixaCents?: number;
  impostoPct?: number;

  // --- devolução: só pesam com status = devolvido (ver `prejuizoDevolucao`) ---
  /** A peça voltou vendável. Ausente = sim, que é o caso comum. */
  pecaVoltouEstoque?: boolean;
  /** A plataforma estornou a taxa. Ausente = não, que é o caso comum. */
  taxaEstornada?: boolean;
  /** Frete de retorno e retrabalho: o que a devolução custou a mais. */
  custoDevolucaoCents?: number;
};

/** A fatia do pedido que caiu nesta linha, mais o resultado dela. */
export type ItemCalculado = {
  projetoId?: string | null;
  produtoId?: string | null;
  quantidade: number;
  precoUnitarioCents: number;
  totalCents: number;
  custoCents: number;
  descontoCents: number;
  freteCobradoCents: number;
  freteEmbalagemCents: number;
  taxasCents: number;
  impostoCents: number;
  receitaCents: number;
  recebeCents: number;
  lucroCents: number;
  /** A fatia desta linha no custo extra da devolução (frete de volta). */
  custoDevolucaoCents: number;
};

export type VendaResultado = {
  /** Σ preço × quantidade, antes de desconto e frete. */
  produtosCents: number;
  descontoCents: number;
  freteCobradoCents: number;
  /** Tudo que o comprador pagou. É sobre isto que incidem taxa e imposto. */
  receitaCents: number;
  taxasCents: number;
  impostoCents: number;
  /** O que cai na conta. */
  recebeCents: number;
  custoProdutosCents: number;
  freteEmbalagemCents: number;
  custoTotalCents: number;
  lucroCents: number;
  /** lucro / receita, em %. */
  margemPct: number;
  unidades: number;
  itens: ItemCalculado[];
};

const naoNegativo = (n: number | undefined) =>
  Number.isFinite(n) && (n as number) > 0 ? Math.round(n as number) : 0;

const fracao = (pct: number | undefined) =>
  Number.isFinite(pct) && (pct as number) > 0 ? (pct as number) / 100 : 0;

/**
 * Custo de uma linha. Mesma regra do `ProjetoPeca`: arredonda a linha, não a
 * soma, para o que aparece na tela fechar com o que está gravado.
 */
export function custoItemCents(
  quantidade: number,
  custoUnitarioReais: number,
): number {
  return Math.round(
    Math.max(0, quantidade) * Math.max(0, custoUnitarioReais) * 100,
  );
}

/**
 * A venda como está gravada. O tipo é estrutural de propósito: o objeto que o
 * Prisma devolve já serve, sem este módulo precisar importar o client.
 */
export type VendaGravada = {
  status: string;
  descontoCents: number;
  freteCobradoCents: number;
  freteEmbalagemCents: number;
  taxaPlataformaPctSnap: number;
  taxaFixaCents: number;
  impostoPctSnap: number;
  pecaVoltouEstoque: boolean;
  taxaEstornada: boolean;
  custoDevolucaoCents: number;
  itens: {
    projetoId: string | null;
    produtoId: string | null;
    quantidade: number;
    precoUnitarioCents: number;
    custoCents: number;
  }[];
};

/**
 * Traduz a venda gravada para o input do cálculo. Os campos `...Snap` perdem o
 * sufixo no caminho: para a conta eles são só "a taxa desta venda". O sufixo
 * existe no banco para lembrar que aquilo é história congelada, e não a
 * configuração viva que o `preco.ts` consulta.
 */
export function vendaParaCalculo(v: VendaGravada): VendaInput {
  return {
    status: v.status,
    itens: v.itens.map((i) => ({
      projetoId: i.projetoId,
      produtoId: i.produtoId,
      quantidade: i.quantidade,
      precoUnitarioCents: i.precoUnitarioCents,
      custoCents: i.custoCents,
    })),
    descontoCents: v.descontoCents,
    freteCobradoCents: v.freteCobradoCents,
    freteEmbalagemCents: v.freteEmbalagemCents,
    taxaPlataformaPct: v.taxaPlataformaPctSnap,
    taxaFixaCents: v.taxaFixaCents,
    impostoPct: v.impostoPctSnap,
    pecaVoltouEstoque: v.pecaVoltouEstoque,
    taxaEstornada: v.taxaEstornada,
    custoDevolucaoCents: v.custoDevolucaoCents,
  };
}

export function calcularVenda(venda: VendaInput): VendaResultado {
  const itens = venda.itens.map((i) => ({
    ...i,
    quantidade: Math.max(0, Math.floor(i.quantidade || 0)),
    totalCents: Math.max(0, Math.floor(i.quantidade || 0)) * naoNegativo(i.precoUnitarioCents),
    custoCents: naoNegativo(i.custoCents),
  }));

  const produtosCents = itens.reduce((s, i) => s + i.totalCents, 0);

  // O desconto não passa do valor dos produtos: dar mais desconto do que o
  // preço faria a receita ficar negativa e a margem virar ficção.
  const descontoCents = Math.min(naoNegativo(venda.descontoCents), produtosCents);
  const freteCobradoCents = naoNegativo(venda.freteCobradoCents);
  const freteEmbalagemCents = naoNegativo(venda.freteEmbalagemCents);

  const receitaCents = produtosCents - descontoCents + freteCobradoCents;

  const taxasCents =
    receitaCents > 0
      ? Math.round(receitaCents * fracao(venda.taxaPlataformaPct)) +
        naoNegativo(venda.taxaFixaCents)
      : 0;
  const impostoCents =
    receitaCents > 0 ? Math.round(receitaCents * fracao(venda.impostoPct)) : 0;

  const recebeCents = receitaCents - taxasCents - impostoCents;

  const custoProdutosCents = itens.reduce((s, i) => s + i.custoCents, 0);
  const custoTotalCents = custoProdutosCents + freteEmbalagemCents;
  const lucroCents = recebeCents - custoTotalCents;

  // Rateio proporcional ao valor de cada linha. Como `ratear` é exato, a soma
  // dos lucros das linhas é igual ao lucro do pedido — o relatório por projeto
  // e o por venda contam a mesma história.
  const pesos = itens.map((i) => i.totalCents);
  const desc = ratear(descontoCents, pesos);
  const freteRec = ratear(freteCobradoCents, pesos);
  const freteCusto = ratear(freteEmbalagemCents, pesos);
  const taxas = ratear(taxasCents, pesos);
  const impostos = ratear(impostoCents, pesos);
  // O custo da devolução é do pedido, como o frete, e é rateado pela mesma
  // régua: sem isso o prejuízo por projeto não fecharia com o do pedido.
  const devolucao = ratear(naoNegativo(venda.custoDevolucaoCents), pesos);

  const calculados: ItemCalculado[] = itens.map((i, k) => {
    const receita = i.totalCents - desc[k] + freteRec[k];
    const recebe = receita - taxas[k] - impostos[k];
    return {
      projetoId: i.projetoId,
      produtoId: i.produtoId,
      quantidade: i.quantidade,
      precoUnitarioCents: i.precoUnitarioCents,
      totalCents: i.totalCents,
      custoCents: i.custoCents,
      descontoCents: desc[k],
      freteCobradoCents: freteRec[k],
      freteEmbalagemCents: freteCusto[k],
      taxasCents: taxas[k],
      impostoCents: impostos[k],
      receitaCents: receita,
      recebeCents: recebe,
      lucroCents: recebe - i.custoCents - freteCusto[k],
      custoDevolucaoCents: devolucao[k],
    };
  });

  return {
    produtosCents,
    descontoCents,
    freteCobradoCents,
    receitaCents,
    taxasCents,
    impostoCents,
    recebeCents,
    custoProdutosCents,
    freteEmbalagemCents,
    custoTotalCents,
    lucroCents,
    margemPct: receitaCents > 0 ? (lucroCents / receitaCents) * 100 : 0,
    unidades: itens.reduce((s, i) => s + i.quantidade, 0),
    itens: calculados,
  };
}

/* ------------------------------------------------------------------ *
 * Devolução: o que a venda desfeita deixou de conta
 * ------------------------------------------------------------------ */

/**
 * O prejuízo de uma devolução, parcela por parcela.
 *
 * Devolver não é o mesmo que nunca ter vendido. O filamento queimou, a energia
 * foi paga, a postagem saiu do bolso e a plataforma costuma ficar com a taxa
 * mesmo depois do estorno. Tirar a venda do faturamento (o que o status já
 * fazia) some com a receita, mas some também com esses gastos — e eles
 * aconteceram.
 *
 * O imposto NÃO entra: receita estornada não é receita tributável, então essa
 * fatia volta. É a diferença entre ela e a taxa, que é cobrada pelo serviço já
 * prestado de anunciar e cobrar.
 */
export type PrejuizoDevolucao = {
  /** Custo das peças que não voltaram vendáveis. */
  custoPecasCents: number;
  /** Embalagem e postagem: pagas antes de saber que voltaria. */
  freteEmbalagemCents: number;
  /** A fatia da plataforma que não foi estornada. */
  taxasRetidasCents: number;
  /** Frete de retorno, retrabalho, o que a devolução custou a mais. */
  custoDevolucaoCents: number;
  totalCents: number;
};

const SEM_PREJUIZO: PrejuizoDevolucao = {
  custoPecasCents: 0,
  freteEmbalagemCents: 0,
  taxasRetidasCents: 0,
  custoDevolucaoCents: 0,
  totalCents: 0,
};

/** Zero em qualquer status que não seja `devolvido`: não houve devolução. */
export function prejuizoDevolucao(venda: VendaInput): PrejuizoDevolucao {
  if ((venda.status ?? "pago") !== "devolvido") return { ...SEM_PREJUIZO };

  const r = calcularVenda(venda);

  const p = {
    custoPecasCents:
      venda.pecaVoltouEstoque === false ? r.custoProdutosCents : 0,
    freteEmbalagemCents: r.freteEmbalagemCents,
    taxasRetidasCents: venda.taxaEstornada ? 0 : r.taxasCents,
    custoDevolucaoCents: naoNegativo(venda.custoDevolucaoCents),
    totalCents: 0,
  };

  p.totalCents =
    p.custoPecasCents +
    p.freteEmbalagemCents +
    p.taxasRetidasCents +
    p.custoDevolucaoCents;

  return p;
}

/**
 * A fatia do prejuízo que é de UMA linha, para o relatório por projeto.
 *
 * Cada parcela já vem rateada do `calcularVenda`, então a soma das linhas é
 * exatamente o `prejuizoDevolucao` do pedido — a mesma propriedade do lucro.
 */
export function prejuizoDevolucaoDoItem(
  venda: VendaInput,
  item: ItemCalculado,
): number {
  if ((venda.status ?? "pago") !== "devolvido") return 0;

  return (
    (venda.pecaVoltouEstoque === false ? item.custoCents : 0) +
    item.freteEmbalagemCents +
    (venda.taxaEstornada ? 0 : item.taxasCents) +
    item.custoDevolucaoCents
  );
}

/* ------------------------------------------------------------------ *
 * O que as vendas deixaram para um recorte de linhas
 * (um projeto, um produto — quem pergunta escolhe)
 * ------------------------------------------------------------------ */

export type ResumoVendas = {
  /** Pedidos que têm ao menos uma linha deste projeto (fora os cancelados). */
  pedidos: number;
  /** Unidades que saíram da prateleira, incluindo as apenas reservadas. */
  unidadesOcupadas: number;
  unidadesReservadas: number;
  /** Devolvidas que não voltaram vendáveis: continuam fora do estoque. */
  unidadesPerdidas: number;
  /** Unidades em pedidos que contam como faturamento. */
  unidadesFaturadas: number;
  receitaCents: number;
  recebeCents: number;
  custoCents: number;
  lucroCents: number;
  margemPct: number;
  /** O que as devoluções deste recorte custaram — fora do lucro, de propósito. */
  prejuizoDevolucaoCents: number;
};

/** Nome antigo, de quando o único recorte possível era o projeto. */
export type ResumoVendasProjeto = ResumoVendas;

const VAZIO: ResumoVendas = {
  pedidos: 0,
  unidadesOcupadas: 0,
  unidadesReservadas: 0,
  unidadesPerdidas: 0,
  unidadesFaturadas: 0,
  receitaCents: 0,
  recebeCents: 0,
  custoCents: 0,
  lucroCents: 0,
  margemPct: 0,
  prejuizoDevolucaoCents: 0,
};

/**
 * Soma a fatia que as vendas deixaram para as linhas que `pertence` aceitar.
 * Pode receber a lista inteira de vendas: as que não têm linha do recorte
 * simplesmente não somam nada, então a tela de lista faz uma consulta só para
 * todos.
 *
 * O recorte é um predicado, e não um id, porque produto e projeto perguntam
 * coisas diferentes: o projeto quer as linhas que apontam para ele, o produto
 * quer as que apontam para ele OU para uma das suas ordens de produção (ver
 * `itemDoProduto`). A conta que vem depois é a mesma.
 */
export function resumoVendasDeLinhas(
  vendas: VendaInput[],
  pertence: (item: ItemCalculado) => boolean,
): ResumoVendas {
  const r = { ...VAZIO };

  for (const venda of vendas) {
    const status = venda.status ?? "pago";
    const linhas = calcularVenda(venda).itens.filter(pertence);
    if (linhas.length === 0) continue;

    const unidades = linhas.reduce((s, i) => s + i.quantidade, 0);

    if (ocupaEstoqueDaVenda(venda)) {
      r.pedidos += 1;
      r.unidadesOcupadas += unidades;
      if (status === "reservado") r.unidadesReservadas += unidades;
      // Devolvida sem voltar vendável: ocupa por perda, não por venda.
      if (status === "devolvido") r.unidadesPerdidas += unidades;
    }

    if (status === "devolvido") {
      for (const i of linhas) {
        r.prejuizoDevolucaoCents += prejuizoDevolucaoDoItem(venda, i);
      }
    }

    if (contaReceita(status)) {
      r.unidadesFaturadas += unidades;
      for (const i of linhas) {
        r.receitaCents += i.receitaCents;
        r.recebeCents += i.recebeCents;
        r.custoCents += i.custoCents + i.freteEmbalagemCents;
        r.lucroCents += i.lucroCents;
      }
    }
  }

  r.margemPct = r.receitaCents > 0 ? (r.lucroCents / r.receitaCents) * 100 : 0;
  return r;
}

/** O que as vendas deixaram para UM projeto. */
export function resumoVendasDoProjeto(
  vendas: VendaInput[],
  projetoId: string,
): ResumoVendas {
  return resumoVendasDeLinhas(vendas, (i) => i.projetoId === projetoId);
}

/* ------------------------------------------------------------------ *
 * O que um recorte de vendas deixou
 * ------------------------------------------------------------------ */

/** A venda como a lista precisa dela: o cálculo mais se o dinheiro já caiu. */
export type VendaParaTotal = VendaInput & {
  recebido?: boolean;
  /** Quando o dinheiro deveria cair. Null = a receber sem vencimento. */
  previsaoRecebimento?: Date | null;
};

export type TotaisVendas = {
  /** Pedidos no recorte, de qualquer situação. */
  pedidos: number;
  /** Só os que contam como faturamento (ver STATUS_VENDA). */
  pedidosFaturados: number;
  unidades: number;
  produtosCents: number;
  descontoCents: number;
  receitaCents: number;
  taxasCents: number;
  impostoCents: number;
  recebeCents: number;
  custoCents: number;
  lucroCents: number;
  margemPct: number;
  /** Receita ÷ pedidos faturados: quanto vale um pedido médio. */
  ticketMedioCents: number;
  /** Receita ÷ unidades faturadas: quanto vale uma peça média. */
  precoMedioCents: number;
  /** Vendido e ainda não recebido — o marketplace paga em D+30. */
  aReceberCents: number;
  pedidosAReceber: number;
  /** Do que há a receber, o que já passou da previsão. */
  aReceberVencidoCents: number;
  pedidosAReceberVencidos: number;
  /** O que as devoluções custaram. Fica FORA do lucro: ver `resultadoCents`. */
  prejuizoDevolucaoCents: number;
  pedidosDevolvidos: number;
  /** Lucro do que faturou menos o prejuízo das devoluções: o saldo do período. */
  resultadoCents: number;
};

const TOTAIS_ZERO: TotaisVendas = {
  pedidos: 0,
  pedidosFaturados: 0,
  unidades: 0,
  produtosCents: 0,
  descontoCents: 0,
  receitaCents: 0,
  taxasCents: 0,
  impostoCents: 0,
  recebeCents: 0,
  custoCents: 0,
  lucroCents: 0,
  margemPct: 0,
  ticketMedioCents: 0,
  precoMedioCents: 0,
  aReceberCents: 0,
  pedidosAReceber: 0,
  aReceberVencidoCents: 0,
  pedidosAReceberVencidos: 0,
  prejuizoDevolucaoCents: 0,
  pedidosDevolvidos: 0,
  resultadoCents: 0,
};

/**
 * Soma um recorte de pedidos — o rodapé da tela de vendas.
 *
 * Cancelado, devolvido e reservado continuam contados em `pedidos`, porque
 * estão ali na lista, mas ficam fora de todo o resto: orçamento que virou nada
 * não pode inflar o faturamento do mês.
 *
 * A devolução é a exceção que confirma a regra: ela não entra na receita nem
 * no lucro, mas o que custou é somado à parte, em `prejuizoDevolucaoCents`.
 * Misturá-la ao lucro quebraria a identidade que o gráfico do painel usa
 * (receita = custo + taxas + imposto + lucro) — e o saldo de quem quer os dois
 * juntos é o `resultadoCents`.
 *
 * `agora` é parâmetro para o vencimento do "a receber" ser testável.
 */
export function totaisVendas(
  vendas: VendaParaTotal[],
  agora: Date = new Date(),
): TotaisVendas {
  const t = { ...TOTAIS_ZERO };

  for (const venda of vendas) {
    t.pedidos += 1;

    if ((venda.status ?? "pago") === "devolvido") {
      t.pedidosDevolvidos += 1;
      t.prejuizoDevolucaoCents += prejuizoDevolucao(venda).totalCents;
    }

    if (!contaReceita(venda.status ?? "pago")) continue;

    const r = calcularVenda(venda);
    t.pedidosFaturados += 1;
    t.unidades += r.unidades;
    t.produtosCents += r.produtosCents;
    t.descontoCents += r.descontoCents;
    t.receitaCents += r.receitaCents;
    t.taxasCents += r.taxasCents;
    t.impostoCents += r.impostoCents;
    t.recebeCents += r.recebeCents;
    t.custoCents += r.custoTotalCents;
    t.lucroCents += r.lucroCents;

    if (!venda.recebido) {
      t.aReceberCents += r.recebeCents;
      t.pedidosAReceber += 1;

      // Vencido é o que passou da previsão. Pedido sem previsão fica em "a
      // receber" mas nunca em "vencido": não dá para atrasar sem combinar
      // uma data.
      // Vencer é virar o dia, não passar da hora: `diasAte` é a mesma régua do
      // aviso na tela e do filtro da lista.
      if (
        venda.previsaoRecebimento &&
        diasAte(venda.previsaoRecebimento, agora) < 0
      ) {
        t.aReceberVencidoCents += r.recebeCents;
        t.pedidosAReceberVencidos += 1;
      }
    }
  }

  t.margemPct = t.receitaCents > 0 ? (t.lucroCents / t.receitaCents) * 100 : 0;
  t.resultadoCents = t.lucroCents - t.prejuizoDevolucaoCents;

  // Médias sobre o que FATURA, não sobre tudo que está na lista: um orçamento
  // reservado e um pedido cancelado derrubariam o ticket sem nunca ter entrado
  // um centavo.
  t.ticketMedioCents =
    t.pedidosFaturados > 0 ? Math.round(t.receitaCents / t.pedidosFaturados) : 0;
  t.precoMedioCents =
    t.unidades > 0 ? Math.round(t.receitaCents / t.unidades) : 0;

  return t;
}

/* ------------------------------------------------------------------ *
 * Onde a receita foi feita
 * ------------------------------------------------------------------ */

/** A venda como o ranking precisa dela: o cálculo mais por onde ela saiu. */
export type VendaComCanal = VendaParaTotal & { canal: string };

export type ResumoCanal = TotaisVendas & { canal: string };

/**
 * Receita, custo e lucro por canal de venda.
 *
 * O agrupamento é sobre o texto livre do campo, com os pedidos sem canal caindo
 * num rótulo só (`SEM_CANAL`) — o mesmo que o filtro da tela de vendas usa,
 * para o link do ranking levar exatamente ao recorte que ele resume.
 *
 * Canais que só têm pedido cancelado ou reservado ficam de fora: o ranking é
 * sobre onde o dinheiro entrou, e uma linha zerada em cima de zero pedidos
 * faturados só ocuparia espaço. É a mesma régua do rodapé da lista.
 */
export function rankingPorCanal(vendas: VendaComCanal[]): ResumoCanal[] {
  const grupos = new Map<string, VendaComCanal[]>();

  for (const v of vendas) {
    const canal = v.canal.trim() || SEM_CANAL;
    const lista = grupos.get(canal);
    if (lista) lista.push(v);
    else grupos.set(canal, [v]);
  }

  return [...grupos.entries()]
    .map(([canal, lista]) => ({ canal, ...totaisVendas(lista) }))
    .filter((c) => c.pedidosFaturados > 0)
    .sort((a, b) => b.receitaCents - a.receitaCents);
}

/* ------------------------------------------------------------------ *
 * Prazos: o da encomenda e o do dinheiro
 * ------------------------------------------------------------------ */

/** A partir de quantos dias um prazo deixa de ser "logo" e vira "hoje ou já". */
export const PRAZO_PROXIMO_DIAS = 3;

/**
 * Dias inteiros de calendário entre hoje e a data — negativo se já passou.
 *
 * Conta por dia virado, não por 24 h: um prazo para amanhã de manhã tem de
 * dizer "falta 1 dia" e não "faltam 0,7 dias", e às 23h de hoje ele continua
 * sendo amanhã.
 */
export function diasAte(data: Date, agora: Date = new Date()): number {
  const dia = (d: Date) =>
    Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((dia(data) - dia(agora)) / 86_400_000);
}

export type SituacaoPrazo = {
  /** Negativo = atrasado, 0 = é hoje. */
  dias: number;
  atrasado: boolean;
  label: string;
  tom: "neutral" | "good" | "warn" | "danger";
};

/**
 * O prazo da encomenda, se ele ainda vale.
 *
 * Devolve null quando não há prazo combinado ou quando o pedido já não deve
 * mais a entrega (entregue, cancelado, devolvido): prazo de coisa entregue
 * vira só ruído vermelho na lista.
 */
export function situacaoEntrega(
  venda: { prazoEntrega?: Date | null; status?: string },
  agora: Date = new Date(),
): SituacaoPrazo | null {
  if (!venda.prazoEntrega) return null;
  if (!aguardaEntrega(venda.status ?? "pago")) return null;

  const dias = diasAte(venda.prazoEntrega, agora);

  if (dias < 0) {
    const n = Math.abs(dias);
    return {
      dias,
      atrasado: true,
      label: `entrega atrasada ${n === 1 ? "há 1 dia" : `há ${n} dias`}`,
      tom: "danger",
    };
  }
  if (dias === 0) {
    return { dias, atrasado: false, label: "entrega hoje", tom: "warn" };
  }
  return {
    dias,
    atrasado: false,
    label: `entrega em ${dias === 1 ? "1 dia" : `${dias} dias`}`,
    tom: dias <= PRAZO_PROXIMO_DIAS ? "warn" : "neutral",
  };
}

/**
 * O outro prazo: quando o dinheiro cai.
 *
 * Vendido ≠ recebido, e o marketplace paga em D+30. Devolve null para quem já
 * recebeu ou para quem não tem o que receber (reservado, cancelado, devolvido).
 */
export function situacaoRecebimento(
  venda: {
    status?: string;
    recebido?: boolean;
    previsaoRecebimento?: Date | null;
  },
  agora: Date = new Date(),
): SituacaoPrazo | null {
  if (venda.recebido) return null;
  if (!contaReceita(venda.status ?? "pago")) return null;

  // Sem previsão não há vencimento: só se sabe que ainda não caiu.
  if (!venda.previsaoRecebimento) {
    return { dias: 0, atrasado: false, label: "a receber", tom: "warn" };
  }

  const dias = diasAte(venda.previsaoRecebimento, agora);

  if (dias < 0) {
    const n = Math.abs(dias);
    return {
      dias,
      atrasado: true,
      label: `recebimento atrasado ${n === 1 ? "há 1 dia" : `há ${n} dias`}`,
      tom: "danger",
    };
  }
  return {
    dias,
    atrasado: false,
    label: dias === 0 ? "cai hoje" : `a receber em ${dias === 1 ? "1 dia" : `${dias} dias`}`,
    tom: "warn",
  };
}

/** Quando o dinheiro deve cair, se houver prazo configurado. 0 dias = nunca. */
export function previsaoDeRecebimento(
  data: Date,
  prazoDias: number,
): Date | null {
  if (!Number.isFinite(prazoDias) || prazoDias <= 0) return null;
  const d = new Date(data);
  d.setDate(d.getDate() + Math.round(prazoDias));
  return d;
}

/**
 * Estoque de peças prontas, derivado — sem tabela de inventário.
 * `produzidas` vem do `calcularProjeto` (impressões que não falharam).
 */
export function estoqueAcabado(produzidas: number, ocupadas: number) {
  return {
    produzidas,
    vendidas: ocupadas,
    disponivel: produzidas - ocupadas,
    /** Vendeu mais do que imprimiu: avisa, não bloqueia. */
    inconsistente: ocupadas > produzidas,
  };
}
