/**
 * Conferência da matemática de venda: o preço sugerido (`preco.ts`) e o
 * resultado apurado (`venda.ts`).
 *
 *   npm run test:venda
 *
 * O que este arquivo existe para proteger é o RATEIO. Um pedido leva itens de
 * projetos diferentes com um frete e uma taxa só, e a fatia de cada linha sai
 * de uma divisão — ou seja, de um arredondamento. Se a soma das linhas não
 * fechar exatamente com o total do pedido, o lucro por projeto passa a
 * discordar do lucro por venda em centavos, e não existe jeito bom de
 * descobrir isso olhando a tela.
 *
 * O segundo alvo é o par markup/margem/imposto do `preco.ts`, onde é fácil
 * trocar "sobre o custo" por "sobre o preço" numa mexida futura.
 *
 * Roda no Node puro (type stripping), sem framework e sem dependência nova.
 */

import {
  calcularPreco,
  margemDeMarkup,
  markupDeMargem,
} from "../src/lib/preco.ts";
import {
  calcularVenda,
  custoItemCents,
  diasAte,
  estoqueAcabado,
  ocupaEstoqueDaVenda,
  prejuizoDevolucao,
  prejuizoDevolucaoDoItem,
  previsaoDeRecebimento,
  proximoStatusVenda,
  rankingPorCanal,
  ratear,
  resumoVendasDoProjeto,
  situacaoEntrega,
  situacaoRecebimento,
  totaisVendas,
} from "../src/lib/venda.ts";

let falhas = 0;
function ok(rotulo, real, esperado) {
  const a = JSON.stringify(real);
  const b = JSON.stringify(esperado);
  if (a !== b) {
    falhas++;
    console.log(`FALHOU ${rotulo}\n  esperado ${b}\n  veio     ${a}`);
  } else {
    console.log(`ok  ${rotulo} = ${a}`);
  }
}
const perto = (n, alvo, tol = 0.01) => Math.abs(n - alvo) < tol;

/* ---------------- ratear ---------------- */

ok("ratear divisível", ratear(300, [100, 100, 100]), [100, 100, 100]);
ok("ratear com resto", ratear(100, [1000, 1000, 1000]), [34, 33, 33]);
ok("ratear proporcional", ratear(100, [500, 300, 200]), [50, 30, 20]);
ok("ratear resto na maior fração", ratear(100, [333, 333, 334]), [33, 33, 34]);
ok("ratear peso zero não leva nada", ratear(90, [100, 0, 200]), [30, 0, 60]);
ok("ratear tudo zerado divide igual", ratear(90, [0, 0, 0]), [30, 30, 30]);
ok("ratear total zero", ratear(0, [10, 20]), [0, 0]);
ok("ratear lista vazia", ratear(500, []), []);
ok("ratear um item leva tudo", ratear(777, [1]), [777]);

// A propriedade que importa: o rateio nunca perde nem inventa centavo.
let somaExata = true;
for (let caso = 0; caso < 5000; caso++) {
  const n = 1 + Math.floor(Math.random() * 6);
  const pesos = Array.from({ length: n }, () =>
    Math.floor(Math.random() * 90000),
  );
  const total = Math.floor(Math.random() * 50000);
  const partes = ratear(total, pesos);
  const soma = partes.reduce((s, p) => s + p, 0);
  if (soma !== total || partes.some((p) => p < 0)) {
    somaExata = false;
    console.log("  contraexemplo:", { total, pesos, partes, soma });
    break;
  }
}
ok("ratear fecha o total em 5000 sorteios", somaExata, true);

/* ---------------- custo da linha ---------------- */

ok("custo da linha", custoItemCents(3, 12.3456), 3704);
ok("custo com quantidade zero", custoItemCents(0, 50), 0);
ok("custo negativo vira zero", custoItemCents(-2, 50), 0);

/* ---------------- calcularVenda ---------------- */

const simples = calcularVenda({
  itens: [{ projetoId: "a", quantidade: 2, precoUnitarioCents: 5000, custoCents: 3000 }],
  freteCobradoCents: 2000,
  freteEmbalagemCents: 1500,
  taxaPlataformaPct: 10,
  taxaFixaCents: 200,
  impostoPct: 6,
});

ok("produtos", simples.produtosCents, 10000);
ok("receita = produtos + frete cobrado", simples.receitaCents, 12000);
ok("taxas = 10% + fixa", simples.taxasCents, 1400);
ok("imposto = 6% da receita", simples.impostoCents, 720);
ok("recebe", simples.recebeCents, 9880);
ok("custo = produtos + embalagem", simples.custoTotalCents, 4500);
ok("lucro", simples.lucroCents, 5380);
ok("margem", perto(simples.margemPct, 44.83), true);
ok("unidades", simples.unidades, 2);

// Frete cobrado é receita, frete de embalagem é custo. Trocar um pelo outro é
// o erro clássico: aqui os dois entram, cada um do seu lado.
const semFrete = calcularVenda({
  itens: [{ quantidade: 1, precoUnitarioCents: 10000, custoCents: 4000 }],
});
ok("sem taxas o lucro é preço − custo", semFrete.lucroCents, 6000);

const soFreteCusto = calcularVenda({
  itens: [{ quantidade: 1, precoUnitarioCents: 10000, custoCents: 4000 }],
  freteEmbalagemCents: 2500,
});
ok("frete grátis sai do lucro", soFreteCusto.lucroCents, 3500);

const comDesconto = calcularVenda({
  itens: [{ quantidade: 1, precoUnitarioCents: 10000, custoCents: 4000 }],
  descontoCents: 1500,
});
ok("desconto reduz a receita", comDesconto.receitaCents, 8500);
ok("desconto reduz o lucro", comDesconto.lucroCents, 4500);

const descontoAbsurdo = calcularVenda({
  itens: [{ quantidade: 1, precoUnitarioCents: 10000, custoCents: 4000 }],
  descontoCents: 99999,
});
ok("desconto não passa dos produtos", descontoAbsurdo.receitaCents, 0);
ok("receita zero não cobra taxa", descontoAbsurdo.taxasCents, 0);

const vazia = calcularVenda({ itens: [] });
ok("venda sem itens", [vazia.receitaCents, vazia.lucroCents], [0, 0]);

/* ---------------- o rateio fecha com o pedido ---------------- */

const tresItens = calcularVenda({
  itens: [
    { projetoId: "a", quantidade: 1, precoUnitarioCents: 3333, custoCents: 1000 },
    { projetoId: "b", quantidade: 1, precoUnitarioCents: 3333, custoCents: 1000 },
    { projetoId: "c", quantidade: 1, precoUnitarioCents: 3334, custoCents: 1000 },
  ],
  descontoCents: 777,
  freteCobradoCents: 1999,
  freteEmbalagemCents: 2001,
  taxaPlataformaPct: 13.7,
  taxaFixaCents: 149,
  impostoPct: 6.5,
});

const soma = (f) => tresItens.itens.reduce((s, i) => s + f(i), 0);
ok("Σ receita das linhas = receita do pedido", soma((i) => i.receitaCents), tresItens.receitaCents);
ok("Σ recebe das linhas = recebe do pedido", soma((i) => i.recebeCents), tresItens.recebeCents);
ok("Σ lucro das linhas = lucro do pedido", soma((i) => i.lucroCents), tresItens.lucroCents);
ok("Σ taxas das linhas = taxas do pedido", soma((i) => i.taxasCents), tresItens.taxasCents);
ok("Σ frete das linhas = frete do pedido", soma((i) => i.freteEmbalagemCents), tresItens.freteEmbalagemCents);

// A mesma identidade sob sorteio, que é onde o arredondamento morde.
let fecha = true;
for (let caso = 0; caso < 3000; caso++) {
  const n = 1 + Math.floor(Math.random() * 5);
  const venda = {
    itens: Array.from({ length: n }, (_, k) => ({
      projetoId: `p${k}`,
      quantidade: 1 + Math.floor(Math.random() * 4),
      precoUnitarioCents: Math.floor(Math.random() * 30000),
      custoCents: Math.floor(Math.random() * 9000),
    })),
    descontoCents: Math.floor(Math.random() * 3000),
    freteCobradoCents: Math.floor(Math.random() * 4000),
    freteEmbalagemCents: Math.floor(Math.random() * 4000),
    taxaPlataformaPct: Math.random() * 25,
    taxaFixaCents: Math.floor(Math.random() * 500),
    impostoPct: Math.random() * 12,
  };
  const r = calcularVenda(venda);
  const somaLucro = r.itens.reduce((s, i) => s + i.lucroCents, 0);
  if (somaLucro !== r.lucroCents) {
    fecha = false;
    console.log("  contraexemplo:", { venda, somaLucro, lucro: r.lucroCents });
    break;
  }
}
ok("lucro das linhas fecha em 3000 sorteios", fecha, true);

/* ---------------- resumo por projeto ---------------- */

// Um pedido com dois projetos: cada um leva a sua fatia do frete e da taxa.
const pedidoMisto = {
  status: "pago",
  itens: [
    { projetoId: "vaso", quantidade: 1, precoUnitarioCents: 8000, custoCents: 2000 },
    { projetoId: "chaveiro", quantidade: 4, precoUnitarioCents: 500, custoCents: 400 },
  ],
  freteCobradoCents: 2000,
  freteEmbalagemCents: 1000,
  taxaPlataformaPct: 10,
};

const vaso = resumoVendasDoProjeto([pedidoMisto], "vaso");
const chaveiro = resumoVendasDoProjeto([pedidoMisto], "chaveiro");
const pedido = calcularVenda(pedidoMisto);

ok("projeto vê só as unidades dele", [vaso.unidadesFaturadas, chaveiro.unidadesFaturadas], [1, 4]);
ok("receita dos dois = receita do pedido", vaso.receitaCents + chaveiro.receitaCents, pedido.receitaCents);
ok("lucro dos dois = lucro do pedido", vaso.lucroCents + chaveiro.lucroCents, pedido.lucroCents);

// Vendas que não têm linha do projeto não somam nada: por isso a tela de lista
// pode passar todas as vendas para todos os projetos numa consulta só.
ok("projeto de fora não soma", resumoVendasDoProjeto([pedidoMisto], "outro"), resumoVendasDoProjeto([], "outro"));

const reservado = resumoVendasDoProjeto(
  [{ status: "reservado", itens: [{ projetoId: "x", quantidade: 2, precoUnitarioCents: 5000, custoCents: 1000 }] }],
  "x",
);
ok("reservado ocupa estoque", reservado.unidadesOcupadas, 2);
ok("reservado não fatura", [reservado.unidadesFaturadas, reservado.receitaCents], [0, 0]);

const cancelado = resumoVendasDoProjeto(
  [{ status: "cancelado", itens: [{ projetoId: "x", quantidade: 2, precoUnitarioCents: 5000, custoCents: 1000 }] }],
  "x",
);
ok("cancelado devolve a peça e não fatura", [cancelado.unidadesOcupadas, cancelado.receitaCents], [0, 0]);

const devolvido = resumoVendasDoProjeto(
  [{ status: "devolvido", itens: [{ projetoId: "x", quantidade: 1, precoUnitarioCents: 5000, custoCents: 1000 }] }],
  "x",
);
ok("devolvido também sai da conta", [devolvido.unidadesOcupadas, devolvido.receitaCents], [0, 0]);

/* ---------------- totais do recorte ---------------- */

// O rodapé da tela de vendas. A regra é a mesma do resumo por projeto: só o
// que conta como receita entra na soma, mas TODO pedido do filtro é contado
// em `pedidos`, porque está ali na lista.
const recorte = [
  {
    status: "pago",
    itens: [{ projetoId: "a", quantidade: 2, precoUnitarioCents: 5000, custoCents: 3000 }],
    freteCobradoCents: 2000,
    freteEmbalagemCents: 1500,
    taxaPlataformaPct: 10,
    taxaFixaCents: 200,
    impostoPct: 6,
    recebido: true,
  },
  {
    status: "enviado",
    itens: [{ projetoId: "b", quantidade: 1, precoUnitarioCents: 10000, custoCents: 4000 }],
  },
  { status: "reservado", itens: [{ projetoId: "c", quantidade: 3, precoUnitarioCents: 9900, custoCents: 1000 }] },
  { status: "cancelado", itens: [{ projetoId: "d", quantidade: 9, precoUnitarioCents: 90000, custoCents: 1 }] },
];

const t = totaisVendas(recorte);
ok("totais contam todos os pedidos do filtro", t.pedidos, 4);
ok("só os que faturam entram na soma", t.pedidosFaturados, 2);
ok("unidades faturadas", t.unidades, 3);
ok("receita = soma das que contam", t.receitaCents, 12000 + 10000);
ok("lucro = soma das que contam", t.lucroCents, 5380 + 6000);
ok("margem sobre a receita do recorte", perto(t.margemPct, 51.73), true);

// Vendido ≠ recebido: o segundo pedido conta no faturamento mas o dinheiro
// ainda não caiu, então só ele aparece em "a receber".
ok("a receber ignora o que já caiu", [t.pedidosAReceber, t.aReceberCents], [1, 10000]);

ok("recorte vazio", totaisVendas([]), {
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
});

// Ticket e preço médio saem do que FATURA: os dois pedidos que contam somam
// R$ 220 de receita em 3 unidades. Se o reservado e o cancelado entrassem no
// divisor, o ticket cairia para R$ 55 sem nunca ter entrado um centavo.
ok("ticket médio por pedido faturado", t.ticketMedioCents, 11000);
ok("preço médio por unidade", t.precoMedioCents, Math.round(22000 / 3));

// O total do recorte é a soma dos pedidos, um a um: se divergisse, o rodapé
// da lista discordaria dos cartões logo acima dele.
const somaUmAUm = recorte
  .filter((v) => v.status === "pago" || v.status === "enviado")
  .reduce((s, v) => s + calcularVenda(v).lucroCents, 0);
ok("total = soma pedido a pedido", t.lucroCents, somaUmAUm);

// O gráfico do painel empilha custo + taxas + imposto e compara com a barra da
// receita, contando que as parcelas FECHEM a receita. Se um dia alguém tirar o
// frete de embalagem do custo, a barra passa a mentir sem nenhum erro visível.
ok(
  "receita = custo + taxas + imposto + lucro",
  t.custoCents + t.taxasCents + t.impostoCents + t.lucroCents,
  t.receitaCents,
);

/* ---------------- devolução (fase 5.4) ---------------- */

// Uma devolução em que nada foi recuperado: a peça voltou inservível, a
// plataforma ficou com a taxa, a postagem de ida já tinha sido paga e ainda
// houve frete de volta. É a conta que o status `devolvido` sozinho não fazia.
const devolucaoCara = {
  status: "devolvido",
  itens: [{ projetoId: "x", quantidade: 1, precoUnitarioCents: 10000, custoCents: 4000 }],
  freteCobradoCents: 2000,
  freteEmbalagemCents: 1800,
  taxaPlataformaPct: 14,
  taxaFixaCents: 100,
  impostoPct: 6,
  pecaVoltouEstoque: false,
  taxaEstornada: false,
  custoDevolucaoCents: 2200,
};

const pd = prejuizoDevolucao(devolucaoCara);
// Receita de R$ 120 -> taxa 14% + R$ 1 fixo = R$ 17,80.
ok("devolução: peça perdida vira custo", pd.custoPecasCents, 4000);
ok("devolução: embalagem não volta", pd.freteEmbalagemCents, 1800);
ok("devolução: taxa retida da plataforma", pd.taxasRetidasCents, 1780);
ok("devolução: frete de volta", pd.custoDevolucaoCents, 2200);
ok("prejuízo total da devolução", pd.totalCents, 4000 + 1800 + 1780 + 2200);

// O imposto some junto com a receita estornada — é a diferença entre ele e a
// taxa, que é cobrada pelo serviço já prestado.
ok(
  "imposto não entra no prejuízo",
  pd.totalCents,
  pd.custoPecasCents + pd.freteEmbalagemCents + pd.taxasRetidasCents + pd.custoDevolucaoCents,
);

// A devolução barata: a peça voltou vendável e a plataforma estornou a taxa.
// Sobra o que saiu do bolso e não volta — a postagem.
const devolucaoBarata = prejuizoDevolucao({
  ...devolucaoCara,
  pecaVoltouEstoque: true,
  taxaEstornada: true,
  custoDevolucaoCents: 0,
});
ok("devolução barata: só a postagem", devolucaoBarata.totalCents, 1800);

// Sem nada informado, o padrão é o caso comum: peça voltou, taxa retida.
ok(
  "devolução sem detalhes usa o padrão",
  prejuizoDevolucao({
    status: "devolvido",
    itens: [{ quantidade: 1, precoUnitarioCents: 10000, custoCents: 4000 }],
    taxaPlataformaPct: 14,
  }).totalCents,
  1400,
);

// Prejuízo é assunto de devolução: em qualquer outro status a conta é zero,
// mesmo com os campos preenchidos.
ok("venda paga não tem prejuízo de devolução", prejuizoDevolucao({ ...devolucaoCara, status: "pago" }).totalCents, 0);
ok("cancelado não é devolução", prejuizoDevolucao({ ...devolucaoCara, status: "cancelado" }).totalCents, 0);

// A mesma propriedade do lucro, agora para o prejuízo: a soma das linhas tem
// de fechar com o pedido, senão o relatório por projeto discorda do por venda.
const devolucaoMista = {
  status: "devolvido",
  itens: [
    { projetoId: "vaso", quantidade: 1, precoUnitarioCents: 3333, custoCents: 1111 },
    { projetoId: "chaveiro", quantidade: 3, precoUnitarioCents: 999, custoCents: 333 },
    { projetoId: "suporte", quantidade: 2, precoUnitarioCents: 1777, custoCents: 555 },
  ],
  freteCobradoCents: 1999,
  freteEmbalagemCents: 1001,
  taxaPlataformaPct: 13.7,
  taxaFixaCents: 149,
  pecaVoltouEstoque: false,
  custoDevolucaoCents: 777,
};
const calcDevolucao = calcularVenda(devolucaoMista);
ok(
  "Σ prejuízo das linhas = prejuízo do pedido",
  calcDevolucao.itens.reduce((s, i) => s + prejuizoDevolucaoDoItem(devolucaoMista, i), 0),
  prejuizoDevolucao(devolucaoMista).totalCents,
);
ok(
  "Σ custo de devolução das linhas = do pedido",
  calcDevolucao.itens.reduce((s, i) => s + i.custoDevolucaoCents, 0),
  777,
);

// A peça que não voltou vendável continua fora do estoque: como o saldo é
// derivado, deixar de ocupar a faria reaparecer disponível na prateleira.
ok("devolvido normal devolve a peça", ocupaEstoqueDaVenda({ status: "devolvido" }), false);
ok(
  "devolvido sem retorno continua ocupando",
  ocupaEstoqueDaVenda({ status: "devolvido", pecaVoltouEstoque: false }),
  true,
);
ok("cancelado devolve sempre", ocupaEstoqueDaVenda({ status: "cancelado", pecaVoltouEstoque: false }), false);
ok("reservado ocupa", ocupaEstoqueDaVenda({ status: "reservado" }), true);

const projetoComDevolucao = resumoVendasDoProjeto([devolucaoCara], "x");
ok("unidade perdida some do estoque", projetoComDevolucao.unidadesOcupadas, 1);
ok("unidade perdida é contada como perda", projetoComDevolucao.unidadesPerdidas, 1);
ok("devolução não vira receita do projeto", projetoComDevolucao.receitaCents, 0);
ok("prejuízo chega ao projeto", projetoComDevolucao.prejuizoDevolucaoCents, pd.totalCents);

// No recorte, o prejuízo fica FORA do lucro e aparece no resultado: somá-lo ao
// lucro quebraria a identidade que o gráfico do painel empilha.
const comDevolucao = totaisVendas([
  { status: "pago", itens: [{ quantidade: 1, precoUnitarioCents: 10000, custoCents: 4000 }], recebido: true },
  devolucaoCara,
]);
ok("devolvido não fatura", comDevolucao.pedidosFaturados, 1);
ok("lucro ignora a devolução", comDevolucao.lucroCents, 6000);
ok("prejuízo somado à parte", comDevolucao.prejuizoDevolucaoCents, pd.totalCents);
ok("resultado = lucro − prejuízo", comDevolucao.resultadoCents, 6000 - pd.totalCents);
ok("devoluções contadas", comDevolucao.pedidosDevolvidos, 1);
ok(
  "receita = custo + taxas + imposto + lucro continua valendo",
  comDevolucao.custoCents + comDevolucao.taxasCents + comDevolucao.impostoCents + comDevolucao.lucroCents,
  comDevolucao.receitaCents,
);

/* ---------------- recebimento em D+30 ---------------- */

const hoje = new Date(2026, 6, 26, 10, 0, 0);
const emDias = (n) => {
  const d = new Date(hoje);
  d.setDate(d.getDate() + n);
  return d;
};

ok("dias até amanhã", diasAte(emDias(1), hoje), 1);
ok("dias até ontem", diasAte(emDias(-1), hoje), -1);
ok("hoje é zero", diasAte(new Date(2026, 6, 26, 23, 30), hoje), 0);

ok("previsão D+30", diasAte(previsaoDeRecebimento(hoje, 30), hoje), 30);
ok("prazo zero não gera previsão", previsaoDeRecebimento(hoje, 0), null);

const recebimentos = totaisVendas(
  [
    // Venceu há dois dias e o dinheiro não caiu.
    {
      status: "entregue",
      itens: [{ quantidade: 1, precoUnitarioCents: 10000, custoCents: 3000 }],
      previsaoRecebimento: emDias(-2),
    },
    // Ainda dentro do prazo.
    {
      status: "pago",
      itens: [{ quantidade: 1, precoUnitarioCents: 5000, custoCents: 1000 }],
      previsaoRecebimento: emDias(10),
    },
    // Já caiu: sai das duas contas, mesmo com previsão vencida.
    {
      status: "pago",
      itens: [{ quantidade: 1, precoUnitarioCents: 7000, custoCents: 1000 }],
      previsaoRecebimento: emDias(-30),
      recebido: true,
    },
  ],
  hoje,
);
ok("a receber soma os dois em aberto", recebimentos.aReceberCents, 15000);
ok("vencido é só o que passou da previsão", recebimentos.aReceberVencidoCents, 10000);
ok("pedidos vencidos", recebimentos.pedidosAReceberVencidos, 1);

// Sem previsão o pedido fica em "a receber", mas não em "vencido": não dá para
// atrasar sem uma data combinada.
const semPrevisao = totaisVendas(
  [{ status: "pago", itens: [{ quantidade: 1, precoUnitarioCents: 9000, custoCents: 1000 }] }],
  hoje,
);
ok("sem previsão não vence", [semPrevisao.pedidosAReceber, semPrevisao.pedidosAReceberVencidos], [1, 0]);

ok(
  "recebimento atrasado avisa",
  situacaoRecebimento({ status: "pago", previsaoRecebimento: emDias(-3) }, hoje).atrasado,
  true,
);
ok(
  "recebimento no prazo não é atraso",
  situacaoRecebimento({ status: "pago", previsaoRecebimento: emDias(5) }, hoje).tom,
  "warn",
);
ok("quem já recebeu sai do radar", situacaoRecebimento({ status: "pago", recebido: true }, hoje), null);
ok("reservado não tem o que receber", situacaoRecebimento({ status: "reservado" }, hoje), null);

/* ---------------- prazo da encomenda ---------------- */

ok(
  "encomenda atrasada",
  situacaoEntrega({ status: "pago", prazoEntrega: emDias(-2) }, hoje).label,
  "entrega atrasada há 2 dias",
);
ok("encomenda para hoje", situacaoEntrega({ status: "pago", prazoEntrega: hoje }, hoje).label, "entrega hoje");
ok(
  "encomenda com folga é discreta",
  situacaoEntrega({ status: "reservado", prazoEntrega: emDias(20) }, hoje).tom,
  "neutral",
);
ok(
  "encomenda perto acende o amarelo",
  situacaoEntrega({ status: "pago", prazoEntrega: emDias(2) }, hoje).tom,
  "warn",
);
// Entregue, cancelado e devolvido não devem mais nada: prazo de coisa
// entregue só encheria a lista de vermelho.
ok("entregue não tem mais prazo", situacaoEntrega({ status: "entregue", prazoEntrega: emDias(-9) }, hoje), null);
ok("cancelado não tem mais prazo", situacaoEntrega({ status: "cancelado", prazoEntrega: emDias(-9) }, hoje), null);
ok("pedido sem prazo não cobra nada", situacaoEntrega({ status: "pago" }, hoje), null);

/* ---------------- ranking por canal ---------------- */

const porCanal = rankingPorCanal([
  {
    canal: "Mercado Livre",
    status: "pago",
    itens: [{ quantidade: 1, precoUnitarioCents: 10000, custoCents: 3000 }],
    taxaPlataformaPct: 14,
  },
  {
    canal: "Mercado Livre",
    status: "entregue",
    itens: [{ quantidade: 2, precoUnitarioCents: 5000, custoCents: 2000 }],
    taxaPlataformaPct: 14,
  },
  {
    canal: "mão",
    status: "pago",
    itens: [{ quantidade: 1, precoUnitarioCents: 12000, custoCents: 3000 }],
  },
  // Sem canal: cai no rótulo único, o mesmo que o filtro da tela usa.
  { canal: "", status: "pago", itens: [{ quantidade: 1, precoUnitarioCents: 3000, custoCents: 1000 }] },
  // Só cancelado: o canal existe no cadastro das vendas mas não fatura nada.
  { canal: "Shopee", status: "cancelado", itens: [{ quantidade: 5, precoUnitarioCents: 9000, custoCents: 100 }] },
]);

ok("ranking ordena por receita", porCanal.map((c) => c.canal), [
  "Mercado Livre",
  "mão",
  "Não informado",
]);
ok("canal soma os pedidos dele", porCanal[0].receitaCents, 20000);
ok("canal conta os pedidos faturados", porCanal[0].pedidosFaturados, 2);
ok("ticket do canal", porCanal[0].ticketMedioCents, 10000);
ok("canal sem taxa fica com a margem cheia", perto(porCanal[1].margemPct, 75), true);
ok("canal com taxa perde a fatia dela", porCanal[0].lucroCents, 20000 - 2800 - 5000);

// A soma dos canais tem de bater com o total: os dois números aparecem na mesma
// tela, um no cartão de receita e outro no ranking logo ao lado.
const todosOsCanais = porCanal.reduce((s, c) => s + c.receitaCents, 0);
ok("Σ canais = receita do recorte", todosOsCanais, 20000 + 12000 + 3000);

ok("canal só com cancelado fica fora", porCanal.some((c) => c.canal === "Shopee"), false);
ok("sem vendas não há ranking", rankingPorCanal([]), []);

/* ---------------- funil ---------------- */

ok("reservado vira pago", proximoStatusVenda("reservado").status, "pago");
ok("entregue é o fim do funil", proximoStatusVenda("entregue"), null);
ok("cancelado reabre", proximoStatusVenda("cancelado").status, "pago");
ok("status desconhecido não sugere nada", proximoStatusVenda("xpto"), null);

/* ---------------- estoque de acabados ---------------- */

ok("estoque normal", estoqueAcabado(10, 3), {
  produzidas: 10,
  vendidas: 3,
  disponivel: 7,
  inconsistente: false,
});
ok("vendeu mais do que imprimiu avisa", estoqueAcabado(2, 5).inconsistente, true);
ok("nada produzido, nada vendido", estoqueAcabado(0, 0).disponivel, 0);

/* ---------------- preço sugerido ---------------- */

ok("markup 40% dá margem 28,6%", perto(margemDeMarkup(40), 28.57), true);
ok("margem 40% pede markup 66,7%", perto(markupDeMargem(40), 66.67), true);

// Sem taxa nem imposto, o preço por markup é custo × (1 + markup).
const porMarkup = calcularPreco({ custoCents: 10000, modo: "markup", markupPct: 40 });
ok("markup sobre o custo", porMarkup.precoCents, 14000);
ok("markup: lucro", porMarkup.lucroCents, 4000);

// Margem é sobre o PREÇO: 40% de margem em custo 100 dá preço 166,67.
const porMargem = calcularPreco({ custoCents: 10000, modo: "margem", margemPct: 40 });
ok("margem sobre o preço", porMargem.precoCents, 16667);
ok("margem real confere", perto(porMargem.margemRealPct, 40), true);

// A conta que quase toda planilha caseira erra: a taxa sai do preço, não do
// custo. Com 40% de margem e 10% de taxa o divisor é (1 − 0,40 − 0,10).
const comTaxa = calcularPreco({
  custoCents: 10000,
  modo: "margem",
  margemPct: 40,
  taxaPlataformaPct: 10,
});
ok("taxa entra no divisor, não no custo", comTaxa.precoCents, 20000);
ok("taxa cobrada sobre o preço", comTaxa.taxasCents, 2000);
ok("lucro fecha a margem pedida", comTaxa.lucroCents, 8000);

// Imposto se comporta como a taxa: mais uma fatia do preço.
const comImposto = calcularPreco({
  custoCents: 10000,
  modo: "margem",
  margemPct: 40,
  taxaPlataformaPct: 10,
  impostoPct: 6,
});
// 10000 / (1 − 0,40 − 0,10 − 0,06) = 22727,27
ok("imposto entra no divisor", comImposto.precoCents, 22727);
ok("imposto aparece separado da taxa", [comImposto.taxasCents, comImposto.impostoCents], [2273, 1364]);
ok("margem real com imposto", perto(comImposto.margemRealPct, 40, 0.05), true);

// Sem imposto informado, nada muda em relação ao comportamento anterior.
ok(
  "imposto zero não altera o preço",
  calcularPreco({ custoCents: 10000, modo: "margem", margemPct: 40, taxaPlataformaPct: 10, impostoPct: 0 }).precoCents,
  comTaxa.precoCents,
);

const impossivel = calcularPreco({
  custoCents: 10000,
  modo: "margem",
  margemPct: 60,
  taxaPlataformaPct: 30,
  impostoPct: 15,
});
ok("margem + taxa + imposto acima de 100% não fecha", impossivel.possivel, false);

ok("preço mínimo cobre taxa e imposto", calcularPreco({
  custoCents: 10000,
  modo: "preco",
  precoCents: 10000,
  taxaPlataformaPct: 10,
  impostoPct: 10,
}).precoMinimoCents, 12500);

/* ---------------- resultado ---------------- */

console.log(falhas === 0 ? "\nTodos os casos passaram." : `\n${falhas} falha(s).`);
process.exit(falhas === 0 ? 0 : 1);
