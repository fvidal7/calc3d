import type { Prisma, Produto } from "@/generated/prisma/client";
import { calcularProjeto, custoPorGrama } from "./custo";
import { prisma } from "./db";
import { A_VENDA, type FiltroVendas, whereVendas } from "./filtros";
import {
  custoMedioProduto,
  estoqueProduto,
  itemDoProduto,
  precoDeTabela,
  resumoVendasDoProduto,
  valorDoAlvo,
} from "./produto";
import {
  PRAZO_PROXIMO_DIAS,
  aguardaEntrega,
  calcularVenda,
  estoqueAcabado,
  prejuizoDevolucaoDoItem,
  rankingPorCanal,
  resumoVendasDoProjeto,
  situacaoEntrega,
  totaisVendas,
  vendaParaCalculo,
} from "./venda";

/** Lê a configuração global, criando o registro único (id=1) na primeira vez. */
export async function getConfiguracao() {
  return prisma.configuracao.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
}

/** Campos de custo da impressão que o cálculo do projeto consome. */
const CUSTOS_DA_IMPRESSAO = {
  status: true,
  qtdPecas: true,
  tempoHoras: true,
  custoFilamentoCents: true,
  custoEnergiaCents: true,
  custoDepreciacaoCents: true,
  custoManutencaoCents: true,
  custoExtraCents: true,
  custoTotalCents: true,
} as const;

/** Ordem de exibição: o que ainda está aberto vem primeiro. */
const ORDEM_STATUS_PROJETO = { em_andamento: 0, concluido: 1 } as const;

/**
 * O que o cálculo da venda precisa de cada linha do pedido. O `produtoId` anda
 * junto do `projetoId` desde a fase 6: é ele que diz de qual item do catálogo a
 * linha é quando o projeto dela já não existe mais.
 */
const LINHAS_DA_VENDA = {
  select: {
    projetoId: true,
    produtoId: true,
    quantidade: true,
    precoUnitarioCents: true,
    custoCents: true,
  },
} as const;

/**
 * O cabeçalho que `vendaParaCalculo` consome. Os três campos de devolução vão
 * junto: sem eles o prejuízo de um pedido devolvido sairia zerado em vez de
 * apurado, e o painel mostraria uma devolução de graça.
 */
const CABECALHO_DA_VENDA = {
  status: true,
  descontoCents: true,
  freteCobradoCents: true,
  freteEmbalagemCents: true,
  taxaPlataformaPctSnap: true,
  taxaFixaCents: true,
  impostoPctSnap: true,
  pecaVoltouEstoque: true,
  taxaEstornada: true,
  custoDevolucaoCents: true,
} as const;

/**
 * Lista de projetos, cada um com o custo consolidado e o que as vendas
 * deixaram.
 *
 * As vendas vêm numa consulta só para a lista inteira, não uma por projeto: o
 * `resumoVendasDoProjeto` ignora as linhas dos outros projetos, então dá para
 * jogar a lista completa em cada um.
 */
export async function getProjetos(where: Prisma.ProjetoWhereInput = {}) {
  const [projetos, config] = await Promise.all([
    prisma.projeto.findMany({
      where,
      orderBy: { criadoEm: "desc" },
      include: {
        impressoes: { select: CUSTOS_DA_IMPRESSAO },
        pecas: { select: { quantidadeUsada: true, custoUnitarioSnap: true } },
        _count: { select: { impressoes: true, pecas: true } },
        // O produto vem junto porque é dele que sai o preço de tabela quando o
        // projeto é ordem de produção (ver `precoDeTabela`).
        produto: { select: { id: true, nome: true, precoTabelaCents: true } },
      },
    }),
    getConfiguracao(),
  ]);

  const ids = projetos.map((p) => p.id);
  const vendas = ids.length
    ? (
        await prisma.venda.findMany({
          where: { itens: { some: { projetoId: { in: ids } } } },
          select: { ...CABECALHO_DA_VENDA, itens: LINHAS_DA_VENDA },
        })
      ).map(vendaParaCalculo)
    : [];

  return projetos
    .map((p) => {
      const resumo = calcularProjeto({
        impressoes: p.impressoes,
        pecas: p.pecas.map((x) => ({
          quantidadeUsada: x.quantidadeUsada,
          custoUnitario: x.custoUnitarioSnap,
        })),
        horasMaoObra: p.horasMaoObra,
        custoMaoObraHoraCents: config.custoMaoObraHoraCents,
      });
      const resumoVendas = resumoVendasDoProjeto(vendas, p.id);

      return {
        ...p,
        resumo,
        vendas: resumoVendas,
        estoque: estoqueAcabado(
          resumo.pecasProduzidas,
          resumoVendas.unidadesOcupadas,
        ),
        /** O preço que vale: o do produto quando há um, senão o do projeto. */
        preco: precoDeTabela(p),
      };
    })
    .sort(
      (a, b) =>
        (ORDEM_STATUS_PROJETO[a.status as keyof typeof ORDEM_STATUS_PROJETO] ??
          9) -
        (ORDEM_STATUS_PROJETO[b.status as keyof typeof ORDEM_STATUS_PROJETO] ??
          9),
    );
}

/**
 * Um projeto com tudo que a tela de detalhe mostra, mais as impressões
 * avulsas (sem projeto) que podem ser puxadas para dentro dele.
 */
export async function getProjeto(id: string) {
  const projeto = await prisma.projeto.findUnique({
    where: { id },
    include: {
      // O produto de quem este projeto é ordem de produção, quando há um: é
      // dele que sai o preço de tabela e, na venda, o custo e o saldo.
      produto: { select: { id: true, nome: true, precoTabelaCents: true } },
      impressoes: {
        orderBy: { data: "desc" },
        include: {
          impressora: { select: { nome: true } },
          consumos: {
            select: {
              gramasUsadas: true,
              filamento: { select: { material: true, cor: true } },
            },
          },
        },
      },
      pecas: {
        orderBy: { peca: { nome: "asc" } },
        include: { peca: true },
      },
    },
  });
  if (!projeto) return null;

  const [config, avulsas, pecasDisponiveis, vendasBrutas, canais] =
    await Promise.all([
      getConfiguracao(),
      prisma.impressao.findMany({
        where: { projetoId: null },
        orderBy: { data: "desc" },
        select: { id: true, nome: true, data: true, custoTotalCents: true },
        take: 50,
      }),
      prisma.pecaComprada.findMany({
        where: { arquivada: false },
        orderBy: { nome: "asc" },
      }),
      prisma.venda.findMany({
        where: { itens: { some: { projetoId: id } } },
        orderBy: { data: "desc" },
        include: { itens: { include: { projeto: { select: { nome: true } } } } },
      }),
      getCanaisUsados(),
    ]);

  const resumo = calcularProjeto({
    impressoes: projeto.impressoes,
    pecas: projeto.pecas.map((x) => ({
      quantidadeUsada: x.quantidadeUsada,
      custoUnitario: x.custoUnitarioSnap,
    })),
    horasMaoObra: projeto.horasMaoObra,
    custoMaoObraHoraCents: config.custoMaoObraHoraCents,
  });

  // Cada venda aparece com DOIS conjuntos de números: a fatia que é deste
  // projeto e o total do pedido. Num pedido com mais de um item eles não são
  // iguais, e mostrar só o total faria o projeto parecer mais lucrativo do que
  // foi.
  const vendas = vendasBrutas.map((v) => {
    const entrada = vendaParaCalculo(v);
    const total = calcularVenda(entrada);
    const minhas = total.itens.filter((i) => i.projetoId === id);
    const soma = (f: (i: (typeof minhas)[number]) => number) =>
      minhas.reduce((s, i) => s + f(i), 0);

    return {
      ...v,
      total,
      unidades: soma((i) => i.quantidade),
      receitaCents: soma((i) => i.receitaCents),
      recebeCents: soma((i) => i.recebeCents),
      lucroCents: soma((i) => i.lucroCents),
      /** Zero fora de uma devolução — só ela tem prejuízo a apurar. */
      prejuizoCents: soma((i) => prejuizoDevolucaoDoItem(entrada, i)),
      /** O pedido levou itens de outros projetos junto. */
      compartilhado: total.itens.length > minhas.length,
    };
  });

  const resumoVendas = resumoVendasDoProjeto(
    vendasBrutas.map(vendaParaCalculo),
    id,
  );

  // Sendo ordem de produção, quem responde pelo custo por unidade e pelo saldo
  // de prateleira é o produto — a média dos lotes e uma prateleira só. O
  // formulário de venda precisa mostrar exatamente o que a gravação vai
  // congelar, senão a tela promete um lucro que o banco não confirma.
  const produto = projeto.produtoId
    ? ((await getResumosProdutos([projeto.produtoId])).get(projeto.produtoId) ??
      null)
    : null;

  return {
    projeto,
    resumo,
    config,
    avulsas,
    pecasDisponiveis,
    vendas,
    resumoVendas,
    estoque: estoqueAcabado(
      resumo.pecasProduzidas,
      resumoVendas.unidadesOcupadas,
    ),
    canais,
    produto,
    /** O preço que vale: o do produto quando há um, senão o do projeto. */
    preco: precoDeTabela(projeto),
  };
}

/**
 * Custo consolidado de um projeto só. O registro de venda usa isto para
 * congelar o R$/un no momento em que a peça sai.
 */
export async function getResumoProjeto(id: string) {
  const [projeto, config] = await Promise.all([
    prisma.projeto.findUnique({
      where: { id },
      select: {
        id: true,
        nome: true,
        horasMaoObra: true,
        precoTabelaCents: true,
        // Sendo ordem de produção, quem responde pelo custo e pelo saldo é o
        // produto — a gravação da venda decide isso por este campo.
        produtoId: true,
        impressoes: { select: CUSTOS_DA_IMPRESSAO },
        pecas: { select: { quantidadeUsada: true, custoUnitarioSnap: true } },
      },
    }),
    getConfiguracao(),
  ]);
  if (!projeto) return null;

  return {
    projeto,
    resumo: calcularProjeto({
      impressoes: projeto.impressoes,
      pecas: projeto.pecas.map((x) => ({
        quantidadeUsada: x.quantidadeUsada,
        custoUnitario: x.custoUnitarioSnap,
      })),
      horasMaoObra: projeto.horasMaoObra,
      custoMaoObraHoraCents: config.custoMaoObraHoraCents,
    }),
  };
}

/* ------------------------------------------------------------------ *
 * Catálogo de produtos (fase 6)
 * ------------------------------------------------------------------ */

/** Todas as vendas, no formato que o cálculo consome. */
async function vendasParaCalculo() {
  const linhas = await prisma.venda.findMany({
    select: { ...CABECALHO_DA_VENDA, itens: LINHAS_DA_VENDA },
  });
  return linhas.map(vendaParaCalculo);
}

/**
 * Junta as ordens de produção de um produto e responde as perguntas que
 * atravessam os lotes: custo médio, estoque e o que as vendas deixaram.
 *
 * As ordens saem do `getProjetos` de propósito — o custo por unidade tem um
 * dono só. Uma segunda consulta "mais leve" com a mesma conta é exatamente como
 * os dois números começam a divergir.
 */
function montarProduto(
  produto: Produto,
  projetos: Awaited<ReturnType<typeof getProjetos>>,
  vendas: Awaited<ReturnType<typeof vendasParaCalculo>>,
) {
  const ordens = projetos.filter((p) => p.produtoId === produto.id);
  const custo = custoMedioProduto(
    ordens.map((o) => ({
      id: o.id,
      custoTotalCents: o.resumo.custoTotalCents,
      pecasProduzidas: o.resumo.pecasProduzidas,
    })),
  );
  const escopo = {
    produtoId: produto.id,
    projetoIds: ordens.map((o) => o.id),
  };
  const resumoVendas = resumoVendasDoProduto(vendas, escopo);

  return {
    ...produto,
    ordens,
    escopo,
    custo,
    vendas: resumoVendas,
    estoque: estoqueProduto(custo, resumoVendas),
  };
}

/** O produto com as contas que atravessam os lotes. */
export type ProdutoComResumo = ReturnType<typeof montarProduto>;

/** O catálogo, cada produto já com custo médio, estoque e resultado. */
export async function getProdutos(where: Prisma.ProdutoWhereInput = {}) {
  const [produtos, projetos, vendas] = await Promise.all([
    prisma.produto.findMany({
      where,
      // Descontinuado no fim: continua consultável, mas sai da frente.
      orderBy: [{ ativo: "desc" }, { nome: "asc" }],
    }),
    getProjetos(),
    vendasParaCalculo(),
  ]);

  return produtos.map((p) => montarProduto(p, projetos, vendas));
}

/**
 * Um produto com tudo que a tela de detalhe mostra, mais os projetos soltos que
 * podem virar ordem de produção dele.
 */
export async function getProduto(id: string) {
  const produto = await prisma.produto.findUnique({ where: { id } });
  if (!produto) return null;

  const [projetos, vendasCalc, config, soltos] = await Promise.all([
    getProjetos(),
    vendasParaCalculo(),
    getConfiguracao(),
    prisma.projeto.findMany({
      where: { produtoId: null },
      orderBy: { criadoEm: "desc" },
      select: { id: true, nome: true, dataInicio: true },
      take: 50,
    }),
  ]);

  const dados = montarProduto(produto, projetos, vendasCalc);

  // Os pedidos que levaram este produto, com DOIS conjuntos de números: a fatia
  // que é dele e o total do pedido. Mesma regra da tela do projeto — num pedido
  // com mais de um item eles não são iguais.
  const brutas = await prisma.venda.findMany({
    where: {
      itens: {
        some: {
          OR: [
            { produtoId: id },
            ...(dados.escopo.projetoIds.length > 0
              ? [{ projetoId: { in: dados.escopo.projetoIds } }]
              : []),
          ],
        },
      },
    },
    orderBy: { data: "desc" },
    include: { itens: true },
  });

  // `pedidos` e não `vendas`: o `montarProduto` já devolve um `vendas`, que é o
  // resumo somado. Um é a lista, o outro é o total, e trocar os dois de nome
  // faria a tela mostrar um no lugar do outro sem erro nenhum de tipo.
  const pedidos = brutas.map((v) => {
    const entrada = vendaParaCalculo(v);
    const total = calcularVenda(entrada);
    const minhas = total.itens.filter((i) => itemDoProduto(i, dados.escopo));
    const soma = (f: (i: (typeof minhas)[number]) => number) =>
      minhas.reduce((s, i) => s + f(i), 0);

    return {
      ...v,
      total,
      unidades: soma((i) => i.quantidade),
      receitaCents: soma((i) => i.receitaCents),
      recebeCents: soma((i) => i.recebeCents),
      lucroCents: soma((i) => i.lucroCents),
      /** Zero fora de uma devolução — só ela tem prejuízo a apurar. */
      prejuizoCents: soma((i) => prejuizoDevolucaoDoItem(entrada, i)),
      /** O pedido levou itens de outros produtos junto. */
      compartilhado: total.itens.length > minhas.length,
    };
  });

  return { ...dados, pedidos, config, soltos };
}

/**
 * Custo médio e estoque de vários produtos de uma vez. É o que a gravação da
 * venda consulta para congelar o R$/un e conferir o saldo.
 *
 * Recebe a lista inteira em vez de um id por chamada porque as duas consultas
 * pesadas (projetos e vendas) são as mesmas para todos: fazer uma por produto
 * multiplicaria o trabalho sem mudar o resultado.
 */
export async function getResumosProdutos(ids: string[]) {
  if (ids.length === 0) return new Map<string, ProdutoComResumo>();

  const [produtos, projetos, vendas] = await Promise.all([
    prisma.produto.findMany({ where: { id: { in: ids } } }),
    getProjetos(),
    vendasParaCalculo(),
  ]);

  return new Map(
    produtos.map((p) => [p.id, montarProduto(p, projetos, vendas)] as const),
  );
}

/**
 * Os projetos soltos agrupados por nome — a sugestão de catálogo da tela de
 * produtos.
 *
 * Quem já usa o sistema há meses tem "Vaso espiral" três vezes, um por lote.
 * Montar o catálogo abrindo projeto por projeto seria o trabalho que a fase 6
 * existe para acabar, então a tela oferece o agrupamento pronto: os repetidos
 * primeiro, que são os que claramente já eram um produto só.
 */
export async function getProjetosSemProduto() {
  const projetos = await prisma.projeto.findMany({
    where: { produtoId: null },
    orderBy: { criadoEm: "desc" },
    select: { id: true, nome: true },
  });

  const porNome = new Map<string, { nome: string; projetos: number }>();
  for (const p of projetos) {
    const atual = porNome.get(p.nome) ?? { nome: p.nome, projetos: 0 };
    atual.projetos += 1;
    porNome.set(p.nome, atual);
  }

  return {
    total: projetos.length,
    grupos: [...porNome.values()].sort(
      (a, b) => b.projetos - a.projetos || a.nome.localeCompare(b.nome, "pt-BR"),
    ),
  };
}

/**
 * Os canais já usados, para o autocomplete do formulário. Sai dos próprios
 * registros de venda — mesma ideia do fornecedor do rolo: um canal não precisa
 * de cadastro porque as taxas dele já ficam congeladas em cada venda.
 */
export async function getCanaisUsados(): Promise<string[]> {
  const linhas = await prisma.venda.findMany({
    where: { canal: { not: "" } },
    distinct: ["canal"],
    orderBy: { canal: "asc" },
    select: { canal: true },
  });
  return linhas.map((l) => l.canal);
}

/**
 * A lista de pedidos da tela `/vendas`, já com o rateio de cada linha e o
 * total do recorte.
 *
 * A rota do CSV chama esta mesma função com o mesmo filtro: o arquivo baixado
 * é exatamente a lista que está na tela, inclusive na ordem.
 */
export async function getVendas(f: FiltroVendas) {
  const linhas = await prisma.venda.findMany({
    where: whereVendas(f),
    orderBy: { data: f.ordem === "data_asc" ? "asc" : "desc" },
    include: {
      itens: {
        include: {
          projeto: { select: { id: true, nome: true } },
          produto: { select: { id: true, nome: true } },
        },
      },
    },
  });

  const vendas = linhas.map((v) => ({
    ...v,
    // `itens` do include e `calc.itens` ficam na mesma ordem, então a linha k
    // de um casa com a k do outro.
    calc: calcularVenda(vendaParaCalculo(v)),
  }));

  // Valor e lucro não existem como coluna — são o resultado do rateio. Ordenar
  // por eles é em memória; é um sistema pessoal, a lista cabe folgada.
  if (f.ordem === "valor_desc") {
    vendas.sort((a, b) => b.calc.receitaCents - a.calc.receitaCents);
  } else if (f.ordem === "lucro_desc") {
    vendas.sort((a, b) => b.calc.lucroCents - a.calc.lucroCents);
  } else if (f.ordem === "prazo") {
    // Prazo mais apertado primeiro; quem não combinou prazo vai para o fim, e
    // não para o topo (que é onde o NULL do SQL cairia sozinho).
    vendas.sort((a, b) => {
      const pa = a.prazoEntrega?.getTime() ?? Infinity;
      const pb = b.prazoEntrega?.getTime() ?? Infinity;
      return pa === pb ? b.data.getTime() - a.data.getTime() : pa - pb;
    });
  }

  return {
    vendas,
    totais: totaisVendas(
      vendas.map((v) => ({
        ...vendaParaCalculo(v),
        recebido: v.dataRecebimento !== null,
        previsaoRecebimento: v.previsaoRecebimento,
      })),
    ),
  };
}

/** Uma opção da linha do pedido: um produto do catálogo ou um projeto solto. */
export type ItemParaPedido = {
  /** `produto:<id>` ou `projeto:<id>` — é o que o formulário manda de volta. */
  valor: string;
  tipo: "produto" | "projeto";
  id: string;
  nome: string;
  /** O que será congelado na linha ao gravar. */
  custoPorPecaCents: number;
  precoTabelaCents: number | null;
  disponivel: number;
};

/**
 * O que pode virar linha de um pedido, com o custo que será congelado e o saldo
 * de peças prontas.
 *
 * Duas origens, uma lista: o **produto** do catálogo (a partir da fase 6.2 dá
 * para vender direto por ele, sem escolher lote) e o **projeto solto**, de quem
 * ainda não montou catálogo — inclusive o que o atalho "Vender" da lista de
 * impressões cria.
 *
 * Projeto que é ordem de produção fica de fora de propósito: quem o representa
 * na venda é o produto dele. Listar os dois seria oferecer duas portas para a
 * mesma peça, com o mesmo custo e o mesmo saldo atrás das duas.
 *
 * Tudo sai do `getProjetos` e do `montarProduto`: o custo por unidade tem um
 * dono só, e uma segunda consulta "mais leve" com a mesma conta é exatamente
 * como os dois números começam a divergir.
 */
export async function getItensParaPedido(
  /** Produto pedido pela URL: entra mesmo sem nunca ter sido vendido. */
  incluir?: string,
): Promise<ItemParaPedido[]> {
  const [catalogo, projetos, vendas] = await Promise.all([
    // Descontinuado não entra: ele existe para o histórico, não para vender de
    // novo. Quem quiser vender o resto do estoque reativa o produto.
    prisma.produto.findMany({
      where: { ativo: true, OR: [A_VENDA, ...(incluir ? [{ id: incluir }] : [])] },
      orderBy: { nome: "asc" },
    }),
    getProjetos(),
    vendasParaCalculo(),
  ]);

  const produtos = catalogo.map((p) => montarProduto(p, projetos, vendas));

  return [
    ...produtos.map((p) => ({
      valor: valorDoAlvo("produto", p.id),
      tipo: "produto" as const,
      id: p.id,
      nome: p.nome,
      custoPorPecaCents: p.custo.custoPorPecaCents,
      precoTabelaCents: p.precoTabelaCents,
      disponivel: p.estoque.disponivel,
    })),
    ...projetos
      .filter((p) => p.produtoId === null)
      .map((p) => ({
        valor: valorDoAlvo("projeto", p.id),
        tipo: "projeto" as const,
        id: p.id,
        nome: p.nome,
        custoPorPecaCents: p.resumo.custoPorPecaCents,
        precoTabelaCents: p.precoTabelaCents,
        disponivel: p.estoque.disponivel,
      })),
  ];
}

/** Quantos meses o gráfico do painel mostra; o primeiro é o padrão. */
export const MESES_DO_GRAFICO = [6, 12, 24] as const;

/**
 * Os N meses até o corrente, já com o rótulo do eixo.
 *
 * Os dois gráficos do painel (gasto e resultado das vendas) passam por aqui:
 * ficam lado a lado, com o mesmo seletor de janela, então rotular "jan" num e
 * "jan/26" no outro seria o tipo de detalhe que faz duvidar do gráfico inteiro.
 */
function janelaDeMeses(meses: number, agora: Date) {
  const janela: { ini: Date; fim: Date; mes: string }[] = [];

  for (let i = meses - 1; i >= 0; i--) {
    const ini = new Date(agora.getFullYear(), agora.getMonth() - i, 1);
    const curto = ini
      .toLocaleDateString("pt-BR", { month: "short" })
      .replace(".", "");

    janela.push({
      ini,
      fim: new Date(agora.getFullYear(), agora.getMonth() - i + 1, 1),
      // Acima de 12 meses o ano entra no rótulo, senão "jan" repete e o
      // gráfico fica ambíguo. O pt-BR devolve "jan. de 25"; "jan/25" é menor.
      mes:
        meses > 12 ? `${curto}/${String(ini.getFullYear()).slice(-2)}` : curto,
    });
  }

  return janela;
}

/** O que o painel financeiro precisa de cada pedido. */
const VENDA_DO_PAINEL = {
  id: true,
  data: true,
  canal: true,
  comprador: true,
  dataRecebimento: true,
  previsaoRecebimento: true,
  prazoEntrega: true,
  ...CABECALHO_DA_VENDA,
  // A descrição vem junto só aqui: é o que a fila de encomendas mostra para
  // dizer o que está atrasado sem obrigar a abrir o pedido.
  itens: { select: { ...LINHAS_DA_VENDA.select, descricao: true } },
} as const;

/**
 * O outro lado do painel: o que entrou.
 *
 * Fica separado do `getDashboard` porque responde outra pergunta e usa outra
 * fonte — ali são as impressões (o que se gastou fabricando), aqui são os
 * pedidos (o que se faturou vendendo). Somar os dois no mesmo total seria
 * misturar produção com venda: o rolo comprado em março ainda está na
 * prateleira em maio, e a peça vendida em maio pode ter sido impressa em
 * janeiro. Por isso a comparação acontece no gráfico, lado a lado, e não numa
 * subtração só.
 */
export async function getPainelFinanceiro(
  meses: number = MESES_DO_GRAFICO[0],
) {
  const [brutas, projetos, catalogo] = await Promise.all([
    prisma.venda.findMany({
      orderBy: { data: "desc" },
      select: VENDA_DO_PAINEL,
    }),
    getProjetos(),
    prisma.produto.findMany(),
  ]);

  const vendas = brutas.map((v) => ({
    ...vendaParaCalculo(v),
    data: v.data,
    canal: v.canal,
    recebido: v.dataRecebimento !== null,
    previsaoRecebimento: v.previsaoRecebimento,
  }));

  const agora = new Date();
  const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);

  const totais = totaisVendas(vendas);
  const mes = totaisVendas(vendas.filter((v) => v.data >= inicioMes));

  // Receita × custo mês a mês. As três parcelas do gasto fecham exatamente a
  // barra da receita (receita = custo + taxas + imposto + lucro), então o
  // gráfico pode empilhar sem inventar arredondamento.
  const serieMensal = janelaDeMeses(meses, agora).map((janela) => {
    const t = totaisVendas(
      vendas.filter((v) => v.data >= janela.ini && v.data < janela.fim),
    );
    return {
      mes: janela.mes,
      receita: t.receitaCents,
      custo: t.custoCents,
      taxas: t.taxasCents + t.impostoCents,
      lucro: t.lucroCents,
      pedidos: t.pedidosFaturados,
    };
  });

  // O catálogo com as contas que atravessam os lotes, reaproveitando as vendas
  // que já foram lidas para o painel.
  const produtos = catalogo.map((p) => montarProduto(p, projetos, vendas));

  /**
   * Quem tem prateleira e preço próprios: o produto, quando existe, e o projeto
   * solto, quando não. É o grão certo para as duas perguntas de estoque —
   * "quantas eu tenho" e "quanto isso vale" —, e regrupar não muda o total,
   * porque a soma das ordens de um produto é a soma dos projetos dele.
   */
  const donos = [
    ...produtos.map((p) => ({
      tipo: "produto" as const,
      id: p.id,
      nome: p.nome,
      href: `/produtos/${p.id}`,
      disponivel: p.estoque.disponivel,
      custoPorPecaCents: p.custo.custoPorPecaCents,
      precoTabelaCents: p.precoTabelaCents,
      vendas: p.vendas,
    })),
    ...projetos
      .filter((p) => p.produtoId === null)
      .map((p) => ({
        tipo: "projeto" as const,
        id: p.id,
        nome: p.nome,
        href: `/projetos/${p.id}`,
        disponivel: p.estoque.disponivel,
        custoPorPecaCents: p.resumo.custoPorPecaCents,
        precoTabelaCents: p.precoTabelaCents,
        vendas: p.vendas,
      })),
  ];

  // Valor parado em peças prontas: o que já foi impresso e ainda não saiu,
  // avaliado pelo CUSTO — mesma régua do valor parado em rolos. O potencial a
  // preço de tabela vai junto, mas separado: um é dinheiro que já saiu do
  // bolso, o outro é intenção de venda.
  const acabados = donos
    .filter((d) => d.disponivel > 0)
    .map((d) => ({
      ...d,
      valorCents: d.disponivel * d.custoPorPecaCents,
      potencialCents: d.disponivel * (d.precoTabelaCents ?? 0),
    }))
    .sort((a, b) => b.valorCents - a.valorCents);

  // O que mais vendeu. Itens avulsos ficam de fora — não têm catálogo nem
  // prateleira —, então este ranking não fecha com a receita total de
  // propósito, e a tela diz isso.
  const maisVendidos = donos
    .filter((d) => d.vendas.unidadesFaturadas > 0)
    .sort((a, b) => b.vendas.receitaCents - a.vendas.receitaCents);

  // A fila das encomendas: o que foi prometido e ainda não foi entregue, do
  // prazo mais apertado para o mais folgado. Pedido entregue, cancelado ou
  // devolvido não aparece — `situacaoEntrega` já devolve null para eles.
  const encomendas = brutas
    .flatMap((v) => {
      const prazo = situacaoEntrega(v, agora);
      if (!prazo || !v.prazoEntrega) return [];
      return [
        {
          id: v.id,
          prazoEntrega: v.prazoEntrega,
          status: v.status,
          canal: v.canal,
          comprador: v.comprador,
          itens: v.itens.map((i) => i.descricao).join(" + "),
          unidades: v.itens.reduce((s, i) => s + i.quantidade, 0),
          receitaCents: calcularVenda(vendaParaCalculo(v)).receitaCents,
          prazo,
        },
      ];
    })
    .sort((a, b) => a.prazoEntrega.getTime() - b.prazoEntrega.getTime());

  return {
    meses,
    totais,
    mes,
    serieMensal,
    canais: rankingPorCanal(vendas),
    encomendas,
    encomendasAtrasadas: encomendas.filter((e) => e.prazo.atrasado).length,
    encomendasProximas: encomendas.filter(
      (e) => !e.prazo.atrasado && e.prazo.dias <= PRAZO_PROXIMO_DIAS,
    ).length,
    /** Aguardando entrega sem data combinada: fora da fila, mas em aberto. */
    aguardandoSemPrazo: brutas.filter(
      (v) => aguardaEntrega(v.status) && !v.prazoEntrega,
    ).length,
    acabados,
    valorAcabadosCents: acabados.reduce((s, a) => s + a.valorCents, 0),
    potencialAcabadosCents: acabados.reduce((s, a) => s + a.potencialCents, 0),
    /** Com estoque mas sem preço de tabela: o potencial ignora eles. */
    semPrecoTabela: acabados.filter((a) => a.potencialCents === 0).length,
    maisVendidos,
    /** Quanto do faturamento saiu de item avulso, que não entra no ranking. */
    receitaForaDoRanking:
      totais.receitaCents -
      maisVendidos.reduce((s, d) => s + d.vendas.receitaCents, 0),
  };
}

/**
 * Números do painel. Puxa as impressões e agrega em memória: é um sistema
 * pessoal, alguns milhares de linhas, e assim os recortes (mês, material,
 * falhas) saem de uma consulta só em vez de meia dúzia de aggregates.
 */
export async function getDashboard(meses: number = MESES_DO_GRAFICO[0]) {
  const [impressoes, filamentos, config] = await Promise.all([
    prisma.impressao.findMany({
      orderBy: { data: "desc" },
      select: {
        id: true,
        nome: true,
        data: true,
        status: true,
        tempoHoras: true,
        qtdPecas: true,
        foto: true,
        custoFilamentoCents: true,
        custoEnergiaCents: true,
        custoDepreciacaoCents: true,
        custoManutencaoCents: true,
        custoExtraCents: true,
        custoTotalCents: true,
        impressora: { select: { id: true, nome: true } },
        consumos: {
          select: {
            gramasUsadas: true,
            custoCents: true,
            filamento: { select: { material: true } },
          },
        },
      },
    }),
    prisma.filamento.findMany({ where: { status: "ativo" } }),
    getConfiguracao(),
  ]);

  const agora = new Date();
  const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);

  const totalCents = impressoes.reduce((s, i) => s + i.custoTotalCents, 0);
  const mesCents = impressoes
    .filter((i) => i.data >= inicioMes)
    .reduce((s, i) => s + i.custoTotalCents, 0);

  const horasTotais = impressoes.reduce((s, i) => s + i.tempoHoras, 0);
  const gramasTotais = impressoes.reduce(
    (s, i) => s + i.consumos.reduce((g, c) => g + c.gramasUsadas, 0),
    0,
  );
  const pecasTotais = impressoes
    .filter((i) => i.status !== "falha")
    .reduce((s, i) => s + i.qtdPecas, 0);

  const falhas = impressoes.filter((i) => i.status === "falha");
  const falhasCents = falhas.reduce((s, i) => s + i.custoTotalCents, 0);
  const taxaFalha =
    impressoes.length > 0 ? (falhas.length / impressoes.length) * 100 : 0;

  // Série mensal quebrada por componente, para a barra empilhada do gráfico.
  const serieMensal = janelaDeMeses(meses, agora).map((janela) => {
    const doMes = impressoes.filter(
      (x) => x.data >= janela.ini && x.data < janela.fim,
    );
    const soma = (f: (x: (typeof doMes)[number]) => number) =>
      doMes.reduce((s, x) => s + f(x), 0);

    return {
      mes: janela.mes,
      filamento: soma((x) => x.custoFilamentoCents),
      energia: soma((x) => x.custoEnergiaCents),
      maquina: soma((x) => x.custoDepreciacaoCents + x.custoManutencaoCents),
      extra: soma((x) => x.custoExtraCents),
      cents: soma((x) => x.custoTotalCents),
    };
  });

  // Gasto por material.
  const porMaterial = new Map<string, number>();
  for (const imp of impressoes) {
    for (const c of imp.consumos) {
      const m = c.filamento.material;
      porMaterial.set(m, (porMaterial.get(m) ?? 0) + c.custoCents);
    }
  }

  // Gasto por impressora: mostra qual máquina está consumindo o orçamento.
  const porImpressora = new Map<
    string,
    { nome: string; cents: number; horas: number; jobs: number }
  >();
  for (const imp of impressoes) {
    const atual = porImpressora.get(imp.impressora.id) ?? {
      nome: imp.impressora.nome,
      cents: 0,
      horas: 0,
      jobs: 0,
    };
    atual.cents += imp.custoTotalCents;
    atual.horas += imp.tempoHoras;
    atual.jobs += 1;
    porImpressora.set(imp.impressora.id, atual);
  }

  const rolosBaixos = filamentos
    .filter((f) => f.pesoRestanteG < config.alertaEstoqueG)
    .sort((a, b) => a.pesoRestanteG - b.pesoRestanteG);

  const valorEstoqueCents = filamentos.reduce(
    (s, f) =>
      s +
      Math.round(
        f.pesoRestanteG *
          custoPorGrama(f.precoPagoCents, f.freteCents, f.pesoLiquidoG) *
          100,
      ),
    0,
  );

  return {
    config,
    totalCents,
    mesCents,
    horasTotais,
    gramasTotais,
    pecasTotais,
    totalImpressoes: impressoes.length,
    falhasCount: falhas.length,
    falhasCents,
    taxaFalha,
    custoMedioHoraCents:
      horasTotais > 0 ? Math.round(totalCents / horasTotais) : 0,
    custoMedioPecaCents:
      pecasTotais > 0 ? Math.round((totalCents - falhasCents) / pecasTotais) : 0,
    meses,
    serieMensal,
    porMaterial: [...porMaterial.entries()]
      .map(([material, cents]) => ({ material, cents }))
      .sort((a, b) => b.cents - a.cents),
    porImpressora: [...porImpressora.values()].sort((a, b) => b.cents - a.cents),
    rolosBaixos,
    valorEstoqueCents,
    ultimas: impressoes.slice(0, 5),
  };
}
