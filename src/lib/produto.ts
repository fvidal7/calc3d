/**
 * Produto: o catálogo. O que se VENDE, ao lado do que se PRODUZ.
 *
 * O projeto sempre soube o custo de um lote — impressões + peças compradas +
 * mão de obra ÷ peças produzidas. O que ele não sabe é que "o vaso espiral" e
 * "vaso espiral (2º lote)" são a mesma coisa à venda. Enquanto o catálogo não
 * existia, cada lote tinha seu preço de tabela e seu saldo de prateleira, e
 * "quantos vasos eu tenho?" só tinha resposta somando projetos na mão.
 *
 * Aqui o projeto vira ORDEM DE PRODUÇÃO e o produto responde as três perguntas
 * que atravessam os lotes: quanto custa uma unidade (média ponderada), quantas
 * há prontas (produzidas − ocupadas) e por quanto ela sai (preço de tabela).
 *
 * Puro de propósito, como `custo.ts` e `venda.ts`: a tela e a gravação usam as
 * mesmas funções, então nunca discordam.
 */

import {
  estoqueAcabado,
  resumoVendasDeLinhas,
  type ItemCalculado,
  type ResumoVendas,
  type VendaInput,
} from "./venda";

/* ------------------------------------------------------------------ *
 * Custo: média ponderada das ordens
 * ------------------------------------------------------------------ */

/** Um lote produzido, como o `calcularProjeto` o deixa. */
export type OrdemDeProducao = {
  id: string;
  /** Custo do lote INTEIRO, falhas incluídas. */
  custoTotalCents: number;
  /** Peças que o lote entregou — as falhas já ficaram de fora desta conta. */
  pecasProduzidas: number;
};

export type CustoProduto = {
  ordens: number;
  /** Quantas entregaram peça: um lote que só falhou custou e não produziu. */
  ordensComPeca: number;
  pecasProduzidas: number;
  custoTotalCents: number;
  /**
   * Média PONDERADA por unidade: custo de todos os lotes ÷ peças de todos os
   * lotes. Não é a média das médias — três peças a R$10 e uma a R$20 dão
   * R$12,50, não R$15.
   */
  custoPorPecaCents: number;
  /** O mesmo em reais, que é como a venda congela o snapshot (Float). */
  custoPorPecaReais: number;
  /** O lote mais barato e o mais caro por peça, para justificar a média. */
  custoPorPecaMinCents: number;
  custoPorPecaMaxCents: number;
};

const SEM_ORDEM: CustoProduto = {
  ordens: 0,
  ordensComPeca: 0,
  pecasProduzidas: 0,
  custoTotalCents: 0,
  custoPorPecaCents: 0,
  custoPorPecaReais: 0,
  custoPorPecaMinCents: 0,
  custoPorPecaMaxCents: 0,
};

/**
 * O custo de uma unidade do produto, pela média ponderada das ordens.
 *
 * Um lote que só falhou entra no numerador e não no denominador: o filamento
 * queimou igual, e é a mesma régua que o `calcularProjeto` já aplica dentro de
 * um projeto. Por isso a média sobe quando se perde um lote — que é o que de
 * fato aconteceu com o custo da peça.
 */
export function custoMedioProduto(ordens: OrdemDeProducao[]): CustoProduto {
  if (ordens.length === 0) return { ...SEM_ORDEM };

  const custoTotalCents = ordens.reduce((s, o) => s + o.custoTotalCents, 0);
  const pecasProduzidas = ordens.reduce((s, o) => s + o.pecasProduzidas, 0);
  const custoPorPecaCents =
    pecasProduzidas > 0 ? Math.round(custoTotalCents / pecasProduzidas) : 0;

  // Só os lotes que produziram entram na faixa: um que falhou inteiro daria
  // "R$ 0,00 por peça" no mínimo, que é o contrário do que aconteceu.
  const porPeca = ordens
    .filter((o) => o.pecasProduzidas > 0)
    .map((o) => Math.round(o.custoTotalCents / o.pecasProduzidas));

  return {
    ordens: ordens.length,
    ordensComPeca: porPeca.length,
    pecasProduzidas,
    custoTotalCents,
    custoPorPecaCents,
    custoPorPecaReais: custoPorPecaCents / 100,
    custoPorPecaMinCents: porPeca.length > 0 ? Math.min(...porPeca) : 0,
    custoPorPecaMaxCents: porPeca.length > 0 ? Math.max(...porPeca) : 0,
  };
}

/* ------------------------------------------------------------------ *
 * Quais linhas de venda são deste produto
 * ------------------------------------------------------------------ */

/**
 * O produto e as ordens de produção dele. Os dois lados importam porque as
 * vendas anteriores à fase 6 têm `produtoId` nulo: elas apontam para o projeto,
 * e o projeto é que aponta para o produto.
 */
export type EscopoProduto = {
  produtoId: string;
  /** Ids dos projetos que são ordem de produção deste produto. */
  projetoIds: string[];
};

/**
 * A linha do pedido é deste produto se apontar para ele OU para uma das suas
 * ordens de produção.
 *
 * O "ou" é o que faz a fase 6 não precisar reescrever venda nenhuma: pedido de
 * março aponta só para o projeto, pedido de hoje aponta para os dois, e ambos
 * contam uma vez só — uma linha tem um projeto e um produto, então os dois
 * lados do "ou" nunca somam em dobro.
 *
 * Vale também quando o projeto sai do produto depois: a linha antiga carimbada
 * com `produtoId` continua sendo daquele produto, que é o que a venda foi.
 */
export function itemDoProduto(
  item: Pick<ItemCalculado, "projetoId" | "produtoId">,
  escopo: EscopoProduto,
): boolean {
  if (item.produtoId) return item.produtoId === escopo.produtoId;
  return item.projetoId ? escopo.projetoIds.includes(item.projetoId) : false;
}

/** O que as vendas deixaram para UM produto, somando todas as suas ordens. */
export function resumoVendasDoProduto(
  vendas: VendaInput[],
  escopo: EscopoProduto,
): ResumoVendas {
  return resumoVendasDeLinhas(vendas, (i) => itemDoProduto(i, escopo));
}

/**
 * Estoque de peças prontas do produto: o que todas as ordens entregaram menos o
 * que as vendas ocuparam. Derivado, como o do projeto — não há tabela de
 * inventário para manter em dia.
 */
export function estoqueProduto(custo: CustoProduto, vendas: ResumoVendas) {
  return estoqueAcabado(custo.pecasProduzidas, vendas.unidadesOcupadas);
}

/* ------------------------------------------------------------------ *
 * Para onde a linha do pedido aponta
 * ------------------------------------------------------------------ */

/**
 * As duas pontas de uma linha: `produtoId` diz O QUE saiu, `projetoId` diz de
 * qual lote. Ambas vazias = item avulso.
 */
export type AlvoDaLinha = { projetoId: string; produtoId: string };

/**
 * O valor do `<option>` da linha do pedido.
 *
 * O prefixo existe porque a lista oferece produtos e projetos soltos juntos, e
 * um id sozinho não diria de qual das duas origens ele é — as duas usam cuid.
 */
export function valorDoAlvo(tipo: "produto" | "projeto", id: string): string {
  return `${tipo}:${id}`;
}

/**
 * Lê de volta o que `valorDoAlvo` escreveu. Vazio ou desconhecido vira item
 * avulso, que é o comportamento seguro: sem alvo, o custo é o digitado e a
 * venda não encosta em estoque nenhum.
 *
 * Fica aqui, e não na server action, para ter o mesmo dono que `valorDoAlvo`:
 * as duas pontas do formulário precisam concordar, e é isso que o teste
 * confere.
 */
export function lerAlvoDaLinha(bruto: unknown): AlvoDaLinha {
  const valor = String(bruto ?? "").trim();
  const corte = valor.indexOf(":");
  if (corte <= 0) return { projetoId: "", produtoId: "" };

  const tipo = valor.slice(0, corte);
  const id = valor.slice(corte + 1);
  if (!id) return { projetoId: "", produtoId: "" };

  if (tipo === "produto") return { projetoId: "", produtoId: id };
  if (tipo === "projeto") return { projetoId: id, produtoId: "" };
  return { projetoId: "", produtoId: "" };
}

/* ------------------------------------------------------------------ *
 * Preço de tabela: quem manda
 * ------------------------------------------------------------------ */

export type PrecoDeTabela = {
  cents: number | null;
  /** De onde saiu o número — o rodapé da tela diz isso em voz alta. */
  dono: "produto" | "projeto" | null;
};

/**
 * O preço de tabela que vale para um projeto.
 *
 * Tendo produto COM preço, quem manda é o catálogo: dois lotes do mesmo vaso
 * não podem valer coisas diferentes, e foi para isso que o preço subiu na fase
 * 6. Projeto solto continua com o preço dele — senão vender uma impressão
 * avulsa pelo atalho passaria a exigir cadastro de produto, que é justamente o
 * caminho longo que o atalho existe para evitar.
 *
 * Produto ainda SEM preço cai no preço do projeto em vez de zerar: quem acabou
 * de montar o catálogo não perde a precificação que já tinha feito no lote. O
 * `dono` diz qual dos dois respondeu, e a tela mostra isso em voz alta.
 */
export function precoDeTabela(projeto: {
  precoTabelaCents: number | null;
  produto?: { precoTabelaCents: number | null } | null;
}): PrecoDeTabela {
  const doProduto = projeto.produto?.precoTabelaCents ?? null;
  if (doProduto !== null) return { cents: doProduto, dono: "produto" };
  if (projeto.precoTabelaCents !== null) {
    return { cents: projeto.precoTabelaCents, dono: "projeto" };
  }
  return { cents: null, dono: null };
}
