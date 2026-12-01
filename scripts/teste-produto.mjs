/**
 * Conferência do catálogo (`produto.ts`).
 *
 *   npm run test:produto
 *
 * Dois alvos, e os dois são de errar sem que a tela denuncie:
 *
 * 1. A MÉDIA PONDERADA. Custo total ÷ peças totais não é a média das médias dos
 *    lotes, e as duas contas dão o mesmo número justamente nos exemplos fáceis
 *    (lotes do mesmo tamanho) — o erro só aparece quando um lote é maior que o
 *    outro, que é o caso real.
 *
 * 2. QUAL LINHA DE VENDA É DE QUAL PRODUTO. A fase 6 não reescreveu venda
 *    nenhuma: pedido antigo aponta só para o projeto, pedido novo aponta para
 *    os dois. Contar as duas pontas em dobro inflaria o "vendidas" e zeraria um
 *    estoque cheio; contar só uma perderia metade do histórico.
 *
 * Roda no Node puro (type stripping), sem framework e sem dependência nova.
 */

import {
  custoMedioProduto,
  estoqueProduto,
  itemDoProduto,
  lerAlvoDaLinha,
  precoDeTabela,
  resumoVendasDoProduto,
  valorDoAlvo,
} from "../src/lib/produto.ts";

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

/* ---------------- custo médio ponderado ---------------- */

const lote = (id, custoTotalCents, pecasProduzidas) => ({
  id,
  custoTotalCents,
  pecasProduzidas,
});

ok("sem ordem: custo zero", custoMedioProduto([]).custoPorPecaCents, 0);
ok("sem ordem: nada produzido", custoMedioProduto([]).pecasProduzidas, 0);

// Um lote de 10 peças por R$100 e um de 1 peça por R$20.
// Ponderada: 12000 ÷ 11 = 1090,9 -> 1091. Média das médias seria 1500, errado.
const doisLotes = [lote("a", 10000, 10), lote("b", 2000, 1)];
ok("média ponderada", custoMedioProduto(doisLotes).custoPorPecaCents, 1091);
ok(
  "não é a média das médias",
  custoMedioProduto(doisLotes).custoPorPecaCents !== 1500,
  true,
);
ok("soma as peças", custoMedioProduto(doisLotes).pecasProduzidas, 11);
ok("soma o investido", custoMedioProduto(doisLotes).custoTotalCents, 12000);
ok("faixa dos lotes", [
  custoMedioProduto(doisLotes).custoPorPecaMinCents,
  custoMedioProduto(doisLotes).custoPorPecaMaxCents,
], [1000, 2000]);

// O snapshot da venda é Float em reais; o divisor é o mesmo número.
ok("custo em reais", custoMedioProduto(doisLotes).custoPorPecaReais, 10.91);

// Lote que falhou inteiro: custou e não produziu. O custo dele fica na conta —
// mesma régua que o `calcularProjeto` já aplica dentro de um projeto.
const comFalha = [lote("a", 10000, 10), lote("perdido", 5000, 0)];
ok("lote perdido encarece a peça", custoMedioProduto(comFalha).custoPorPecaCents, 1500);
ok("lote perdido não vira peça", custoMedioProduto(comFalha).pecasProduzidas, 10);
ok("ordens contadas", custoMedioProduto(comFalha).ordens, 2);
ok("ordens que produziram", custoMedioProduto(comFalha).ordensComPeca, 1);
// A faixa ignora o lote perdido: "R$ 0,00 por peça" seria o oposto do ocorrido.
ok("faixa ignora o lote sem peça", custoMedioProduto(comFalha).custoPorPecaMinCents, 1000);

// Produto que só tem lote perdido: custo por peça zero, sem dividir por zero.
ok("só falha não divide por zero", custoMedioProduto([lote("x", 900, 0)]).custoPorPecaCents, 0);

/* ---------------- de quem é a linha do pedido ---------------- */

const escopo = { produtoId: "vaso", projetoIds: ["lote1", "lote2"] };

ok(
  "linha carimbada com o produto",
  itemDoProduto({ produtoId: "vaso", projetoId: null }, escopo),
  true,
);
ok(
  "linha antiga, só com o projeto",
  itemDoProduto({ produtoId: null, projetoId: "lote2" }, escopo),
  true,
);
ok(
  "projeto de outro produto",
  itemDoProduto({ produtoId: null, projetoId: "outro" }, escopo),
  false,
);
ok(
  "item avulso não é de produto nenhum",
  itemDoProduto({ produtoId: null, projetoId: null }, escopo),
  false,
);
// O carimbo manda: se o projeto saiu do produto depois, a venda continua sendo
// do produto pelo qual ela foi feita.
ok(
  "carimbo de outro produto vence o projeto",
  itemDoProduto({ produtoId: "chaveiro", projetoId: "lote1" }, escopo),
  false,
);

/* ---------------- resumo das vendas do produto ---------------- */

// Um pedido antigo (aponta só para o lote 1) e um novo (carimbado no produto).
// Se a regra contasse em dobro, dariam 8 unidades em vez de 5.
const vendas = [
  {
    status: "pago",
    itens: [
      { projetoId: "lote1", produtoId: null, quantidade: 2, precoUnitarioCents: 5000, custoCents: 2000 },
    ],
  },
  {
    status: "pago",
    itens: [
      { projetoId: "lote2", produtoId: "vaso", quantidade: 3, precoUnitarioCents: 5000, custoCents: 3000 },
      // Linha de outro produto no mesmo pedido: não pode entrar na conta.
      { projetoId: "outro", produtoId: "chaveiro", quantidade: 9, precoUnitarioCents: 1000, custoCents: 500 },
    ],
  },
];

const resumo = resumoVendasDoProduto(vendas, escopo);
ok("unidades das duas gerações de venda", resumo.unidadesFaturadas, 5);
ok("pedidos que tocaram o produto", resumo.pedidos, 2);
ok("receita só do produto", resumo.receitaCents, 2 * 5000 + 3 * 5000);
ok("custo só do produto", resumo.custoCents, 2000 + 3000);

// Estoque: 11 produzidas nos dois lotes menos as 5 que saíram.
const estoque = estoqueProduto(custoMedioProduto(doisLotes), resumo);
ok("estoque do produto soma os lotes", estoque.disponivel, 6);
ok("estoque consistente", estoque.inconsistente, false);

// Vender mais do que se produziu avisa e não bloqueia — igual ao projeto.
const poucas = estoqueProduto(custoMedioProduto([lote("a", 1000, 2)]), resumo);
ok("vendeu mais do que produziu", poucas.inconsistente, true);
ok("saldo negativo aparece", poucas.disponivel, -3);

// Pedido cancelado não ocupa prateleira nem fatura.
const cancelado = resumoVendasDoProduto(
  [{ status: "cancelado", itens: [{ projetoId: "lote1", produtoId: null, quantidade: 4, precoUnitarioCents: 5000, custoCents: 2000 }] }],
  escopo,
);
ok("cancelado não ocupa estoque", cancelado.unidadesOcupadas, 0);
ok("cancelado não fatura", cancelado.receitaCents, 0);

/* ---------------- preço de tabela: quem manda ---------------- */

ok(
  "produto manda",
  precoDeTabela({ precoTabelaCents: 3000, produto: { precoTabelaCents: 5000 } }),
  { cents: 5000, dono: "produto" },
);
ok(
  "projeto solto mantém o dele",
  precoDeTabela({ precoTabelaCents: 3000, produto: null }),
  { cents: 3000, dono: "projeto" },
);
ok(
  "produto sem preço cai no do projeto",
  precoDeTabela({ precoTabelaCents: 3000, produto: { precoTabelaCents: null } }),
  { cents: 3000, dono: "projeto" },
);
ok(
  "ninguém precificou",
  precoDeTabela({ precoTabelaCents: null, produto: { precoTabelaCents: null } }),
  { cents: null, dono: null },
);

/* ---------------- para onde a linha do pedido aponta ---------------- */

// As duas pontas do formulário têm de concordar: o servidor escreve o valor do
// <option>, o navegador devolve, a server action lê. Um prefixo trocado de um
// lado só viraria venda de item avulso com custo zero, sem erro nenhum.
ok(
  "ida e volta do produto",
  lerAlvoDaLinha(valorDoAlvo("produto", "abc")),
  { projetoId: "", produtoId: "abc" },
);
ok(
  "ida e volta do projeto",
  lerAlvoDaLinha(valorDoAlvo("projeto", "xyz")),
  { projetoId: "xyz", produtoId: "" },
);
ok("vazio é avulso", lerAlvoDaLinha(""), { projetoId: "", produtoId: "" });
ok("nulo é avulso", lerAlvoDaLinha(null), { projetoId: "", produtoId: "" });
// Sem prefixo (formato antigo, antes da 6.2) não vira id de projeto por
// acidente: melhor cair em avulso, que não encosta em estoque nenhum.
ok("id solto é avulso", lerAlvoDaLinha("abc"), { projetoId: "", produtoId: "" });
ok("tipo desconhecido é avulso", lerAlvoDaLinha("peca:abc"), {
  projetoId: "",
  produtoId: "",
});
ok("prefixo sem id é avulso", lerAlvoDaLinha("produto:"), {
  projetoId: "",
  produtoId: "",
});
// Um cuid não tem ":", mas o parser não pode depender disso: corta no primeiro.
ok("corta no primeiro dois-pontos", lerAlvoDaLinha("produto:a:b"), {
  projetoId: "",
  produtoId: "a:b",
});

console.log(
  falhas === 0
    ? "\nTODOS OS TESTES PASSARAM"
    : `\n${falhas} caso(s) falharam.`,
);
process.exit(falhas === 0 ? 0 : 1);
