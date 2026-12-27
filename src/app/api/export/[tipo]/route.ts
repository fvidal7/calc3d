import { custoPorGrama, custoUnitarioPeca, labelCategoria } from "@/lib/custo";
import {
  csvData,
  csvNumero,
  csvReais,
  csvSimNao,
  paraCSV,
  respostaCSV,
} from "@/lib/csv";
import { prisma } from "@/lib/db";
import {
  lerFiltroFilamentos,
  lerFiltroImpressoes,
  lerFiltroPecas,
  lerFiltroPrecos,
  lerFiltroProdutos,
  lerFiltroProjetos,
  lerFiltroVendas,
  ordemImpressoes,
  whereFilamentos,
  whereImpressoes,
  wherePecas,
  wherePrecos,
  whereProdutos,
  whereProjetos,
} from "@/lib/filtros";
import { SEM_FORNECEDOR, historicoPreco } from "@/lib/historicoPreco";
import { getProdutos, getProjetos, getVendas } from "@/lib/queries";
import {
  labelStatusVenda,
  prejuizoDevolucaoDoItem,
  vendaParaCalculo,
} from "@/lib/venda";

/**
 * Export CSV das listagens. Os filtros vêm na própria URL e passam pelas
 * mesmas funções que as telas usam, então o arquivo baixado é exatamente o
 * que está na tela — inclusive a ordenação.
 */

async function impressoes(params: URLSearchParams): Promise<string> {
  const f = lerFiltroImpressoes(params);

  const linhas = await prisma.impressao.findMany({
    where: whereImpressoes(f),
    orderBy: ordemImpressoes(f),
    include: {
      impressora: { select: { nome: true } },
      lista: { select: { nome: true } },
      projeto: { select: { nome: true } },
      consumos: {
        include: { filamento: { select: { marca: true, material: true, cor: true } } },
      },
    },
  });

  const gramas = (i: (typeof linhas)[number]) =>
    i.consumos.reduce((s, c) => s + c.gramasUsadas, 0);

  return paraCSV(linhas, [
    { titulo: "Data", valor: (i) => csvData(i.data) },
    { titulo: "Impressão", valor: (i) => i.nome },
    { titulo: "Lista", valor: (i) => i.lista?.nome ?? "" },
    { titulo: "Projeto", valor: (i) => i.projeto?.nome ?? "" },
    { titulo: "Impressora", valor: (i) => i.impressora.nome },
    { titulo: "Resultado", valor: (i) => i.status },
    { titulo: "Peças", valor: (i) => i.qtdPecas },
    { titulo: "Tempo (h)", valor: (i) => csvNumero(i.tempoHoras) },
    { titulo: "Filamento (g)", valor: (i) => csvNumero(gramas(i), 1) },
    {
      titulo: "Rolos usados",
      valor: (i) =>
        i.consumos
          .map(
            (c) =>
              `${c.filamento.marca} ${c.filamento.material} ${c.filamento.cor} (${csvNumero(c.gramasUsadas, 1)} g)`,
          )
          .join(" + "),
    },
    { titulo: "Custo filamento", valor: (i) => csvReais(i.custoFilamentoCents) },
    { titulo: "Custo energia", valor: (i) => csvReais(i.custoEnergiaCents) },
    { titulo: "Depreciação", valor: (i) => csvReais(i.custoDepreciacaoCents) },
    { titulo: "Manutenção", valor: (i) => csvReais(i.custoManutencaoCents) },
    { titulo: "Extras", valor: (i) => csvReais(i.custoExtraCents) },
    { titulo: "Custo total", valor: (i) => csvReais(i.custoTotalCents) },
    {
      titulo: "Custo por peça",
      valor: (i) => csvReais(Math.round(i.custoTotalCents / Math.max(1, i.qtdPecas))),
    },
    // Os snapshots vão junto: sem eles não dá para auditar o custo na planilha.
    { titulo: "Tarifa (R$/kWh)", valor: (i) => csvNumero(i.custoKwhSnap, 4) },
    { titulo: "Potência (W)", valor: (i) => csvNumero(i.potenciaWSnap, 0) },
    { titulo: "Observações", valor: (i) => i.observacoes ?? "" },
  ]);
}

async function filamentos(params: URLSearchParams): Promise<string> {
  const f = lerFiltroFilamentos(params);

  const linhas = await prisma.filamento.findMany({
    where: whereFilamentos(f),
    orderBy: { criadoEm: "desc" },
    include: { consumos: { select: { gramasUsadas: true, custoCents: true } } },
  });

  return paraCSV(linhas, [
    { titulo: "Marca", valor: (x) => x.marca },
    { titulo: "Material", valor: (x) => x.material },
    { titulo: "Cor", valor: (x) => x.cor },
    { titulo: "Situação", valor: (x) => x.status },
    { titulo: "Peso líquido (g)", valor: (x) => csvNumero(x.pesoLiquidoG, 0) },
    { titulo: "Restante (g)", valor: (x) => csvNumero(x.pesoRestanteG, 1) },
    {
      titulo: "Consumido (g)",
      valor: (x) => csvNumero(x.consumos.reduce((s, c) => s + c.gramasUsadas, 0), 1),
    },
    { titulo: "Preço pago", valor: (x) => csvReais(x.precoPagoCents) },
    { titulo: "Frete", valor: (x) => csvReais(x.freteCents) },
    {
      titulo: "Custo por grama",
      valor: (x) =>
        csvNumero(custoPorGrama(x.precoPagoCents, x.freteCents, x.pesoLiquidoG), 4),
    },
    {
      titulo: "Já virou custo",
      valor: (x) => csvReais(x.consumos.reduce((s, c) => s + c.custoCents, 0)),
    },
    { titulo: "Densidade (g/cm³)", valor: (x) => (x.densidade ? csvNumero(x.densidade) : "") },
    { titulo: "Compra", valor: (x) => csvData(x.dataCompra) },
    { titulo: "Fornecedor", valor: (x) => x.fornecedor ?? "" },
    { titulo: "Link", valor: (x) => x.url ?? "" },
  ]);
}

/** Histórico de preço: uma linha por compra, em R$/kg, para cruzar na planilha. */
async function precos(params: URLSearchParams): Promise<string> {
  const f = lerFiltroPrecos(params);

  const compras = await prisma.filamento.findMany({
    where: wherePrecos(f, SEM_FORNECEDOR),
    orderBy: { dataCompra: "asc" },
  });

  const { pontos } = historicoPreco(compras);

  return paraCSV(pontos, [
    { titulo: "Compra", valor: (p) => csvData(p.data) },
    { titulo: "Fornecedor", valor: (p) => p.fornecedor },
    { titulo: "Material", valor: (p) => p.material },
    { titulo: "Marca", valor: (p) => p.marca },
    { titulo: "Cor", valor: (p) => p.cor },
    { titulo: "Peso do rolo (g)", valor: (p) => csvNumero(p.pesoLiquidoG, 0) },
    { titulo: "R$/kg anunciado", valor: (p) => csvReais(p.precoKgCents) },
    { titulo: "R$/kg com frete", valor: (p) => csvReais(p.custoKgCents) },
  ]);
}

async function pecas(params: URLSearchParams): Promise<string> {
  const f = lerFiltroPecas(params);

  const linhas = await prisma.pecaComprada.findMany({
    where: wherePecas(f),
    orderBy: [{ arquivada: "asc" }, { criadoEm: "desc" }],
    include: { usos: { select: { quantidadeUsada: true, custoCents: true } } },
  });

  return paraCSV(linhas, [
    { titulo: "Peça", valor: (x) => x.nome },
    { titulo: "Categoria", valor: (x) => labelCategoria(x.categoria) },
    { titulo: "Compradas", valor: (x) => x.qtdComprada },
    { titulo: "Restantes", valor: (x) => x.qtdRestante },
    {
      titulo: "Usadas",
      valor: (x) => x.usos.reduce((s, u) => s + u.quantidadeUsada, 0),
    },
    { titulo: "Preço do lote", valor: (x) => csvReais(x.precoTotalCents) },
    { titulo: "Frete", valor: (x) => csvReais(x.freteCents) },
    {
      titulo: "Custo unitário",
      valor: (x) =>
        csvNumero(
          custoUnitarioPeca(x.precoTotalCents, x.freteCents, x.qtdComprada),
          4,
        ),
    },
    {
      titulo: "Já virou custo",
      valor: (x) => csvReais(x.usos.reduce((s, u) => s + u.custoCents, 0)),
    },
    { titulo: "Compra", valor: (x) => csvData(x.dataCompra) },
    { titulo: "Fornecedor", valor: (x) => x.fornecedor ?? "" },
    { titulo: "Arquivada", valor: (x) => csvSimNao(x.arquivada) },
    { titulo: "Link", valor: (x) => x.url ?? "" },
  ]);
}

/**
 * O catálogo, uma linha por produto: custo médio dos lotes, estoque somado e o
 * que as vendas de todas as ordens deixaram.
 */
async function produtos(params: URLSearchParams): Promise<string> {
  const f = lerFiltroProdutos(params);
  const linhas = await getProdutos(whereProdutos(f));

  return paraCSV(linhas, [
    { titulo: "Produto", valor: (p) => p.nome },
    { titulo: "À venda", valor: (p) => csvSimNao(p.ativo) },
    { titulo: "Descrição", valor: (p) => p.descricao ?? "" },
    { titulo: "Ordens de produção", valor: (p) => p.custo.ordens },
    { titulo: "Peças produzidas", valor: (p) => p.custo.pecasProduzidas },
    { titulo: "Investido", valor: (p) => csvReais(p.custo.custoTotalCents) },
    {
      titulo: "Custo por peça (média ponderada)",
      valor: (p) => csvReais(p.custo.custoPorPecaCents),
    },
    // A faixa vai junto: é o que mostra se a média está escondendo lotes muito
    // diferentes entre si.
    {
      titulo: "Lote mais barato (R$/un)",
      valor: (p) => csvReais(p.custo.custoPorPecaMinCents),
    },
    {
      titulo: "Lote mais caro (R$/un)",
      valor: (p) => csvReais(p.custo.custoPorPecaMaxCents),
    },
    {
      titulo: "Preço de tabela",
      valor: (p) =>
        p.precoTabelaCents === null ? "" : csvReais(p.precoTabelaCents),
    },
    { titulo: "Em estoque", valor: (p) => p.estoque.disponivel },
    { titulo: "Unidades vendidas", valor: (p) => p.vendas.unidadesFaturadas },
    { titulo: "Receita", valor: (p) => csvReais(p.vendas.receitaCents) },
    { titulo: "Recebido líquido", valor: (p) => csvReais(p.vendas.recebeCents) },
    {
      titulo: "Custo do que foi vendido",
      valor: (p) => csvReais(p.vendas.custoCents),
    },
    { titulo: "Lucro", valor: (p) => csvReais(p.vendas.lucroCents) },
    {
      titulo: "Margem líquida (%)",
      valor: (p) =>
        p.vendas.unidadesFaturadas === 0 ? "" : csvNumero(p.vendas.margemPct, 1),
    },
    {
      titulo: "Prejuízo com devoluções",
      valor: (p) => csvReais(p.vendas.prejuizoDevolucaoCents),
    },
  ]);
}

async function projetos(params: URLSearchParams): Promise<string> {
  const f = lerFiltroProjetos(params);
  const linhas = await getProjetos(whereProjetos(f));

  return paraCSV(linhas, [
    { titulo: "Projeto", valor: (p) => p.nome },
    // Vazio = projeto solto, que não é ordem de produção de nada.
    { titulo: "Produto", valor: (p) => p.produto?.nome ?? "" },
    { titulo: "Situação", valor: (p) => p.status },
    { titulo: "Início", valor: (p) => csvData(p.dataInicio) },
    { titulo: "Fim", valor: (p) => csvData(p.dataFim) },
    { titulo: "Impressões", valor: (p) => p._count.impressoes },
    { titulo: "Lotes de peças", valor: (p) => p._count.pecas },
    { titulo: "Horas de máquina", valor: (p) => csvNumero(p.resumo.horasImpressao) },
    { titulo: "Horas de mão de obra", valor: (p) => csvNumero(p.horasMaoObra) },
    { titulo: "Custo impressões", valor: (p) => csvReais(p.resumo.custoImpressoesCents) },
    { titulo: "Custo peças", valor: (p) => csvReais(p.resumo.custoPecasCents) },
    { titulo: "Custo mão de obra", valor: (p) => csvReais(p.resumo.custoMaoObraCents) },
    { titulo: "Custo total", valor: (p) => csvReais(p.resumo.custoTotalCents) },
    { titulo: "Perdido em falhas", valor: (p) => csvReais(p.resumo.desperdicioCents) },
    { titulo: "Peças produzidas", valor: (p) => p.resumo.pecasProduzidas },
    { titulo: "Custo por peça", valor: (p) => csvReais(p.resumo.custoPorPecaCents) },
    // O preço que VALE: o do produto quando o projeto é ordem de produção dele.
    {
      titulo: "Preço de tabela",
      valor: (p) => (p.preco.cents === null ? "" : csvReais(p.preco.cents)),
    },
    { titulo: "Preço definido em", valor: (p) => p.preco.dono ?? "" },
    // A partir da fase 5 o lucro vem das vendas, não de um campo do projeto:
    // são valores líquidos, já com taxa, imposto e frete de cada pedido.
    { titulo: "Unidades vendidas", valor: (p) => p.vendas.unidadesFaturadas },
    { titulo: "Em estoque", valor: (p) => p.estoque.disponivel },
    { titulo: "Receita", valor: (p) => csvReais(p.vendas.receitaCents) },
    { titulo: "Recebido líquido", valor: (p) => csvReais(p.vendas.recebeCents) },
    { titulo: "Custo do que foi vendido", valor: (p) => csvReais(p.vendas.custoCents) },
    { titulo: "Lucro", valor: (p) => csvReais(p.vendas.lucroCents) },
    { titulo: "Perdidas em devolução", valor: (p) => p.vendas.unidadesPerdidas },
    {
      titulo: "Prejuízo com devoluções",
      valor: (p) => csvReais(p.vendas.prejuizoDevolucaoCents),
    },
    {
      titulo: "Margem líquida (%)",
      valor: (p) =>
        p.vendas.unidadesFaturadas === 0 ? "" : csvNumero(p.vendas.margemPct, 1),
    },
  ]);
}

/**
 * Uma linha por ITEM de venda, não por pedido: é o grão que a planilha precisa
 * para cruzar venda com projeto.
 *
 * A lista sai da mesma `getVendas` da tela, com o mesmo filtro e a mesma
 * ordem — inclusive o rateio do frete e das taxas entre as linhas, senão a
 * soma da planilha não fecharia com o painel.
 */
async function vendas(params: URLSearchParams): Promise<string> {
  const { vendas: pedidos } = await getVendas(lerFiltroVendas(params));

  const itens = pedidos.flatMap((v) =>
    v.itens.map((item, k) => ({
      venda: v,
      item,
      fatia: v.calc.itens[k],
      // A fatia do prejuízo desta linha: zero fora de uma devolução.
      prejuizo: prejuizoDevolucaoDoItem(vendaParaCalculo(v), v.calc.itens[k]),
    })),
  );

  return paraCSV(itens, [
    { titulo: "Data", valor: (x) => csvData(x.venda.data) },
    { titulo: "Situação", valor: (x) => labelStatusVenda(x.venda.status) },
    { titulo: "Canal", valor: (x) => x.venda.canal },
    { titulo: "Comprador", valor: (x) => x.venda.comprador ?? "" },
    { titulo: "Item", valor: (x) => x.item.projeto?.nome ?? x.item.descricao },
    // O produto congelado na linha; vazio nas vendas anteriores à fase 6, que
    // apontam só para o projeto.
    { titulo: "Produto", valor: (x) => x.item.produto?.nome ?? "" },
    { titulo: "Item avulso", valor: (x) => csvSimNao(x.item.avulso) },
    // Linha sem projeto que não é avulsa: ou foi vendida direto pelo catálogo
    // (aí tem produto), ou o projeto dela foi apagado.
    {
      titulo: "Projeto apagado",
      valor: (x) =>
        csvSimNao(
          x.item.projetoId === null &&
            !x.item.avulso &&
            x.item.produtoId === null,
        ),
    },
    { titulo: "Unidades", valor: (x) => x.item.quantidade },
    { titulo: "Preço unitário", valor: (x) => csvReais(x.item.precoUnitarioCents) },
    { titulo: "Total do item", valor: (x) => csvReais(x.fatia.totalCents) },
    { titulo: "Desconto (rateado)", valor: (x) => csvReais(x.fatia.descontoCents) },
    { titulo: "Frete cobrado (rateado)", valor: (x) => csvReais(x.fatia.freteCobradoCents) },
    { titulo: "Receita", valor: (x) => csvReais(x.fatia.receitaCents) },
    { titulo: "Taxas (rateadas)", valor: (x) => csvReais(x.fatia.taxasCents) },
    { titulo: "Imposto (rateado)", valor: (x) => csvReais(x.fatia.impostoCents) },
    { titulo: "Recebido líquido", valor: (x) => csvReais(x.fatia.recebeCents) },
    { titulo: "Custo do produto", valor: (x) => csvReais(x.item.custoCents) },
    { titulo: "Embalagem (rateada)", valor: (x) => csvReais(x.fatia.freteEmbalagemCents) },
    { titulo: "Lucro", valor: (x) => csvReais(x.fatia.lucroCents) },
    // Os snapshots vão junto: sem eles não dá para auditar o lucro na planilha.
    { titulo: "Taxa da plataforma (%)", valor: (x) => csvNumero(x.venda.taxaPlataformaPctSnap, 2) },
    { titulo: "Taxa fixa do pedido", valor: (x) => csvReais(x.venda.taxaFixaCents) },
    { titulo: "Imposto (%)", valor: (x) => csvNumero(x.venda.impostoPctSnap, 2) },
    { titulo: "Custo unitário congelado", valor: (x) => csvNumero(x.item.custoUnitarioSnap, 4) },
    // Os prazos e a devolução: é o que separa uma encomenda de uma venda de
    // balcão, e uma devolução barata de uma cara.
    { titulo: "Prazo de entrega", valor: (x) => csvData(x.venda.prazoEntrega) },
    { titulo: "Previsão de recebimento", valor: (x) => csvData(x.venda.previsaoRecebimento) },
    { titulo: "Recebido em", valor: (x) => csvData(x.venda.dataRecebimento) },
    {
      titulo: "Peça voltou ao estoque",
      valor: (x) =>
        x.venda.status === "devolvido" ? csvSimNao(x.venda.pecaVoltouEstoque) : "",
    },
    {
      titulo: "Taxa estornada",
      valor: (x) =>
        x.venda.status === "devolvido" ? csvSimNao(x.venda.taxaEstornada) : "",
    },
    { titulo: "Prejuízo da devolução (rateado)", valor: (x) => csvReais(x.prejuizo) },
    { titulo: "Observações", valor: (x) => x.venda.observacoes ?? "" },
  ]);
}

const GERADORES = {
  impressoes,
  filamentos,
  precos,
  pecas,
  projetos,
  produtos,
  vendas,
} as const;

export async function GET(
  req: Request,
  { params }: { params: Promise<{ tipo: string }> },
) {
  const { tipo } = await params;
  const gerar = GERADORES[tipo as keyof typeof GERADORES];
  if (!gerar) return new Response("Export desconhecido.", { status: 404 });

  const conteudo = await gerar(new URL(req.url).searchParams);
  return respostaCSV(tipo, conteudo);
}
