"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  parseCents,
  parseDataLocal,
  parseDataOpcional,
  parseDecimal,
} from "@/lib/money";
import { lerAlvoDaLinha } from "@/lib/produto";
import {
  getConfiguracao,
  getResumoProjeto,
  getResumosProdutos,
} from "@/lib/queries";
import {
  STATUS_VENDA,
  contaReceita,
  custoItemCents,
  estoqueAcabado,
  previsaoDeRecebimento,
  resumoVendasDoProjeto,
  vendaParaCalculo,
} from "@/lib/venda";
import type { ActionState } from "@/lib/actionState";

/** O que o cálculo precisa das vendas já existentes de um projeto. */
const VENDA_PARA_CALCULO = {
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
  itens: {
    select: {
      projetoId: true,
      produtoId: true,
      quantidade: true,
      precoUnitarioCents: true,
      custoCents: true,
    },
  },
} as const;

function statusValido(bruto: unknown): string {
  const s = String(bruto ?? "");
  return STATUS_VENDA.some((x) => x.valor === s) ? s : "pago";
}

/**
 * Uma linha do pedido como o formulário a envia.
 *
 * As duas primeiras chaves são as duas pontas da linha: `produtoId` diz O QUE
 * saiu, `projetoId` diz DE QUAL LOTE. Vender pelo catálogo preenche só a
 * primeira, vender por um projeto solto só a segunda, e vender pela tela de um
 * projeto que é ordem de produção preenche as duas. Ambas vazias = item avulso.
 */
type LinhaPedido = {
  projetoId: string;
  produtoId: string;
  /** Só do avulso: sem projeto nem produto, o nome e o custo são digitados. */
  descricao?: string;
  custoUnitarioCents?: number;
  quantidade: number;
  precoUnitarioCents: number;
};

/** Um item avulso não tem nenhuma das duas pontas. */
const ehAvulso = (l: LinhaPedido) => !l.projetoId && !l.produtoId;

/**
 * Grava o pedido: cabeçalho do formulário, linhas já lidas por quem chamou.
 *
 * O custo unitário é CONGELADO aqui, a partir do custo por peça de cada projeto
 * no momento em que a peça sai — e vem do servidor, nunca do formulário. É o
 * ponto do modelo: vincular uma impressão nova ao projeto depois muda o custo
 * dele, e isso não pode mexer no lucro de uma venda já fechada.
 *
 * As duas telas que registram venda passam por aqui: a do projeto, com uma
 * linha só, e a de pedido, com várias. Duas implementações da mesma validação
 * acabariam discordando uma da outra.
 *
 * A exceção ao "custo vem do servidor" é o item AVULSO: sem projeto não há de
 * onde reler o custo, então ali o que a tela mandou é o que fica congelado.
 */
async function gravarPedido(
  linhas: LinhaPedido[],
  formData: FormData,
): Promise<ActionState> {
  if (linhas.length === 0) {
    return { erro: "O pedido precisa de ao menos um item." };
  }
  if (linhas.some((l) => ehAvulso(l) && !l.descricao?.trim())) {
    return { erro: "Dê um nome a cada item avulso — é ele que fica no histórico." };
  }
  if (linhas.some((l) => l.quantidade <= 0)) {
    return { erro: "Informe uma quantidade maior que zero em cada item." };
  }
  if (linhas.some((l) => l.precoUnitarioCents <= 0)) {
    return { erro: "Informe o preço de venda de cada item." };
  }

  const descontoCents = Math.max(0, parseCents(formData.get("desconto")));
  const produtosCents = linhas.reduce(
    (s, l) => s + l.quantidade * l.precoUnitarioCents,
    0,
  );
  if (descontoCents > produtosCents) {
    return { erro: "O desconto é maior que o valor dos produtos." };
  }

  const ids = [...new Set(linhas.map((l) => l.projetoId).filter(Boolean))];
  const resumos = await Promise.all(ids.map((id) => getResumoProjeto(id)));
  const projetos = new Map<string, NonNullable<(typeof resumos)[number]>>();
  for (const r of resumos) {
    if (!r) return { erro: "Projeto não encontrado." };
    projetos.set(r.projeto.id, r);
  }

  // Uma consulta para todos os projetos do pedido: o `resumoVendasDoProjeto`
  // ignora as linhas dos outros, então dá para reaproveitar a mesma lista.
  const vendasAtuais = ids.length
    ? (
        await prisma.venda.findMany({
          where: { itens: { some: { projetoId: { in: ids } } } },
          select: VENDA_PARA_CALCULO,
        })
      ).map(vendaParaCalculo)
    : [];

  // Quem responde pelo custo e pelo estoque de cada linha. Sendo o projeto uma
  // ordem de produção, quem responde é o PRODUTO: o custo é a média ponderada
  // dos lotes e a prateleira é uma só, então vender do lote 3 quando o lote 1
  // ainda tem peça não é falta de estoque. Projeto solto responde por si.
  const produtos = await getResumosProdutos([
    ...new Set([
      // Vendidos direto pelo catálogo, sem escolher lote.
      ...linhas.map((l) => l.produtoId).filter(Boolean),
      // E os donos dos projetos que entraram no pedido.
      ...[...projetos.values()]
        .map((p) => p.projeto.produtoId)
        .filter((x): x is string => x !== null),
    ]),
  ]);

  if (linhas.some((l) => l.produtoId && !produtos.has(l.produtoId))) {
    return { erro: "Produto não encontrado." };
  }

  /** O dono do custo e do saldo de uma linha: o produto ou o próprio projeto. */
  function donoDaLinha(linha: LinhaPedido) {
    const dados = linha.projetoId ? projetos.get(linha.projetoId) : undefined;
    // Ou o catálogo veio escolhido na linha, ou ele vem pelo projeto.
    const produto = linha.produtoId
      ? produtos.get(linha.produtoId)
      : dados?.projeto.produtoId
        ? produtos.get(dados.projeto.produtoId)
        : undefined;

    if (produto) {
      return {
        chave: `produto:${produto.id}`,
        produtoId: produto.id,
        // O que fica congelado na linha é o nome do PRODUTO: é ele que o
        // comprador levou. O lote de onde saiu continua no `projetoId`.
        nome: produto.nome,
        custoPorPecaCents: produto.custo.custoPorPecaCents,
        disponivel: produto.estoque.disponivel,
        semCusto: `"${produto.nome}" ainda não tem ordem de produção com impressão lançada, então o custo congelado nesta venda é zero e o lucro aparece cheio.`,
      };
    }

    if (!dados) return null; // item avulso: não há dono de custo nem de saldo

    return {
      chave: `projeto:${dados.projeto.id}`,
      produtoId: null,
      nome: dados.projeto.nome,
      custoPorPecaCents: dados.resumo.custoPorPecaCents,
      disponivel: estoqueAcabado(
        dados.resumo.pecasProduzidas,
        resumoVendasDoProjeto(vendasAtuais, dados.projeto.id).unidadesOcupadas,
      ).disponivel,
      semCusto: `"${dados.projeto.nome}" ainda não tem impressão lançada, então o custo congelado nesta venda é zero e o lucro aparece cheio.`,
    };
  }

  const avisos: string[] = [];

  // Avulso sem custo: a venda entra, mas o lucro sai cheio. Mesmo aviso do
  // projeto sem impressão — o que não pode é o número aparecer sem ressalva.
  const avulsosSemCusto = linhas.filter(
    (l) => ehAvulso(l) && !(l.custoUnitarioCents && l.custoUnitarioCents > 0),
  );
  if (avulsosSemCusto.length > 0) {
    avisos.push(
      `${avulsosSemCusto.length} item(ns) avulso(s) ficaram com custo zero, então o lucro deles aparece cheio.`,
    );
  }

  // Um aviso por DONO do estoque, não por linha: duas linhas que saem de dois
  // lotes do mesmo produto disputam a mesma prateleira, e conferir cada uma
  // contra o saldo cheio deixaria passar a falta que só aparece na soma.
  type Dono = NonNullable<ReturnType<typeof donoDaLinha>>;
  const pedidosPorDono = new Map<string, Dono & { pedidas: number }>();
  for (const l of linhas) {
    const dono = donoDaLinha(l);
    if (!dono) continue; // avulso não tem prateleira para conferir
    const atual = pedidosPorDono.get(dono.chave) ?? { ...dono, pedidas: 0 };
    atual.pedidas += l.quantidade;
    pedidosPorDono.set(dono.chave, atual);
  }

  for (const dono of pedidosPorDono.values()) {
    // Custo zero: a venda é registrada mesmo assim (pode ser encomenda paga
    // antes de imprimir), mas com aviso, senão o lucro sai inflado.
    if (dono.custoPorPecaCents === 0) avisos.push(dono.semCusto);

    if (dono.pedidas > dono.disponivel) {
      avisos.push(
        `"${dono.nome}": vendidas ${dono.pedidas} un., mas há ${dono.disponivel} pronta(s) em estoque. O saldo fica negativo — confira a contagem das impressões.`,
      );
    }
  }

  const status = statusValido(formData.get("status"));
  const data = parseDataLocal(formData.get("data"));
  const config = await getConfiguracao();

  // "Já recebi" só faz sentido em venda que conta como receita: um pedido
  // apenas reservado não tem dinheiro para ter caído.
  const recebido = formData.get("recebido") === "on" && contaReceita(status);

  // Previsão em branco cai no prazo configurado (D+30 no padrão), contado a
  // partir da DATA DO PEDIDO e não de hoje: lançar em atraso uma venda da
  // semana passada não pode empurrar o vencimento uma semana para a frente.
  const previsaoRecebimento = recebido
    ? null
    : (parseDataOpcional(formData.get("previsaoRecebimento")) ??
      previsaoDeRecebimento(data, config.prazoRecebimentoDias));

  await prisma.venda.create({
    data: {
      data,
      status,
      prazoEntrega: parseDataOpcional(formData.get("prazoEntrega")),
      previsaoRecebimento,
      canal: String(formData.get("canal") ?? "").trim(),
      comprador: String(formData.get("comprador") ?? "").trim() || null,
      observacoes: String(formData.get("observacoes") ?? "").trim() || null,
      descontoCents,
      freteCobradoCents: Math.max(0, parseCents(formData.get("freteCobrado"))),
      freteEmbalagemCents: Math.max(0, parseCents(formData.get("embalagem"))),
      taxaPlataformaPctSnap: Math.max(
        0,
        parseDecimal(formData.get("taxaPlataforma")),
      ),
      taxaFixaCents: Math.max(0, parseCents(formData.get("taxaFixa"))),
      impostoPctSnap: Math.max(0, parseDecimal(formData.get("imposto"))),
      dataRecebimento: recebido ? data : null,
      itens: {
        create: linhas.map((l) => {
          // Linha de produto ou de projeto: o custo é relido do servidor — do
          // produto quando há um. Item avulso: não há de onde reler, então vale
          // o que foi digitado.
          const dono = donoDaLinha(l);
          const custoUnitarioSnap = dono
            ? dono.custoPorPecaCents / 100
            : Math.max(0, l.custoUnitarioCents ?? 0) / 100;

          return {
            projetoId: l.projetoId || null,
            // Carimba o produto na linha: se o projeto sair do produto depois,
            // ou for apagado, a venda continua sabendo o que foi vendido.
            produtoId: dono?.produtoId ?? null,
            avulso: ehAvulso(l),
            descricao: dono ? dono.nome : l.descricao!.trim(),
            quantidade: l.quantidade,
            precoUnitarioCents: l.precoUnitarioCents,
            custoUnitarioSnap,
            custoCents: custoItemCents(l.quantidade, custoUnitarioSnap),
          };
        }),
      },
    },
  });

  revalidatePath("/", "layout");
  return { ok: true, aviso: avisos.join(" ") || undefined };
}

/** Registra a venda de um projeto — um pedido com uma linha só. */
export async function registrarVenda(
  projetoId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return gravarPedido(
    [
      {
        projetoId,
        // O produto vem do próprio projeto quando ele é ordem de produção: esta
        // tela vende O LOTE que está aberto, não um item de catálogo escolhido.
        produtoId: "",
        quantidade: Math.floor(parseDecimal(formData.get("quantidade"))),
        precoUnitarioCents: parseCents(formData.get("precoUnitario")),
      },
    ],
    formData,
  );
}

/**
 * Registra um pedido com vários itens, possivelmente de projetos diferentes —
 * "um vaso e dois chaveiros para o mesmo cliente, R$ 22 de postagem".
 *
 * As três listas chegam repetidas no FormData e casam por posição, que é a
 * ordem em que o formulário desenhou as linhas.
 */
export async function criarVenda(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const alvos = formData.getAll("itemAlvo");
  const quantidades = formData.getAll("itemQuantidade");
  const precos = formData.getAll("itemPreco");
  // As duas do avulso vêm em toda linha, vazias quando há alvo: o FormData
  // casa por posição, e um campo que só existe às vezes desalinharia as listas.
  const descricoes = formData.getAll("itemDescricao");
  const custos = formData.getAll("itemCusto");

  return gravarPedido(
    alvos.map((alvo, k) => ({
      ...lerAlvoDaLinha(alvo),
      descricao: String(descricoes[k] ?? ""),
      custoUnitarioCents: parseCents(custos[k]),
      quantidade: Math.floor(parseDecimal(quantidades[k])),
      precoUnitarioCents: parseCents(precos[k]),
    })),
    formData,
  );
}

/**
 * Move a venda no funil. Cancelar ou marcar devolvido devolve as unidades ao
 * estoque de peças prontas — o estoque é derivado, então não há nada a
 * "estornar": basta o status deixar de ocupar.
 */
export async function alterarStatusVenda(
  id: string,
  status: string,
): Promise<ActionState> {
  if (!STATUS_VENDA.some((x) => x.valor === status)) {
    return { erro: "Situação de venda desconhecida." };
  }

  const venda = await prisma.venda.findUnique({ where: { id } });
  if (!venda) return { erro: "Venda não encontrada." };

  const conta = contaReceita(status);
  const config = await getConfiguracao();

  await prisma.venda.update({
    where: { id },
    data: {
      status,
      // Sair do que conta como receita apaga a data de recebimento: cancelado
      // com dinheiro recebido é uma contradição que ninguém quer no relatório.
      dataRecebimento: conta ? venda.dataRecebimento : null,
      // O vencimento acompanha: some com quem não fatura e volta a existir
      // quando o pedido entra no faturamento sem previsão nenhuma — senão um
      // reservado que virou pago ficaria a receber para sempre, sem atrasar.
      previsaoRecebimento: !conta
        ? null
        : venda.dataRecebimento
          ? venda.previsaoRecebimento
          : (venda.previsaoRecebimento ??
            previsaoDeRecebimento(venda.data, config.prazoRecebimentoDias)),
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Carimba a data em que o dinheiro caiu na conta (marketplace paga em D+30). */
export async function marcarRecebido(id: string): Promise<ActionState> {
  const venda = await prisma.venda.findUnique({ where: { id } });
  if (!venda) return { erro: "Venda não encontrada." };
  if (!contaReceita(venda.status)) {
    return { erro: "Esta venda não conta como receita, então não há o que receber." };
  }

  const recebendo = venda.dataRecebimento === null;
  const config = await getConfiguracao();

  await prisma.venda.update({
    where: { id },
    data: {
      dataRecebimento: recebendo ? new Date() : null,
      // Desmarcar devolve o pedido à fila do "a receber" — e ele precisa de um
      // vencimento, senão volta como um pendente que nunca atrasa.
      previsaoRecebimento: recebendo
        ? venda.previsaoRecebimento
        : (venda.previsaoRecebimento ??
          previsaoDeRecebimento(venda.data, config.prazoRecebimentoDias)),
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Ajusta os dois prazos do pedido depois de lançado: o cliente pediu para
 * adiar a entrega, o marketplace mudou a data do repasse. Campo vazio limpa o
 * prazo — encomenda que virou pronta-entrega não precisa continuar cobrando.
 */
export async function definirPrazos(
  id: string,
  dados: { prazoEntrega: string; previsaoRecebimento: string },
): Promise<ActionState> {
  const venda = await prisma.venda.findUnique({ where: { id } });
  if (!venda) return { erro: "Venda não encontrada." };

  await prisma.venda.update({
    where: { id },
    data: {
      prazoEntrega: parseDataOpcional(dados.prazoEntrega),
      previsaoRecebimento: parseDataOpcional(dados.previsaoRecebimento),
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Registra a devolução e o que ela custou.
 *
 * O status sozinho só tirava a venda do faturamento — o que some com a receita
 * e, junto, com o gasto que continuou existindo. Estes três campos são o que
 * separa a devolução barata (peça voltou vendável, taxa estornada) da cara
 * (peça perdida, taxa retida, frete de volta no seu bolso). A conta em si está
 * no `prejuizoDevolucao`.
 *
 * Reabrir a venda depois não apaga nada disto: se ela for devolvida de novo, o
 * que já foi apurado continua valendo, e em qualquer outro status o prejuízo
 * é zero por definição.
 */
export async function registrarDevolucao(
  id: string,
  dados: {
    pecaVoltouEstoque: boolean;
    taxaEstornada: boolean;
    custoDevolucao: string;
  },
): Promise<ActionState> {
  const venda = await prisma.venda.findUnique({ where: { id } });
  if (!venda) return { erro: "Venda não encontrada." };

  await prisma.venda.update({
    where: { id },
    data: {
      status: "devolvido",
      pecaVoltouEstoque: dados.pecaVoltouEstoque,
      taxaEstornada: dados.taxaEstornada,
      custoDevolucaoCents: Math.max(0, parseCents(dados.custoDevolucao)),
      // Devolvido não fatura, então não há mais o que receber — nem o que
      // vencer. O dinheiro que porventura tenha caído foi estornado junto.
      dataRecebimento: null,
      previsaoRecebimento: null,
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Apaga a venda. As linhas caem por Cascade e as unidades voltam ao estoque
 * junto, porque o estoque de acabados é derivado das vendas.
 *
 * Cancelar é quase sempre melhor que apagar: mantém o histórico de que houve
 * uma tentativa de venda. Excluir serve para lançamento errado.
 */
export async function excluirVenda(id: string): Promise<ActionState> {
  try {
    await prisma.venda.delete({ where: { id } });
  } catch {
    return { erro: "Não foi possível excluir a venda." };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
