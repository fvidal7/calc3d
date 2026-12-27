/**
 * Da pasta ao registro, com banco e pasta de mentira.
 *
 *   npm run test:fila
 *
 * Monta tudo numa pasta temporária: o banco nasce das migrações de verdade (nunca
 * encosta no dev.db) e os 3MF são ZIPs mínimos. O que se confere é o que não dá
 * para ver na tela: se o estoque volta exatamente ao que era e se o histórico
 * acompanha o arquivo quando ele muda de lugar.
 */

import Database from "better-sqlite3";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { zip } from "./zip-minimo.mjs";

const raiz = path.join(import.meta.dirname, "..");
const temp = mkdtempSync(path.join(tmpdir(), "calc3d-teste-"));
const banco = path.join(temp, "teste.db");
const pasta = path.join(temp, "modelos");

const sqlite = new Database(banco);
const migracoes = path.join(raiz, "prisma", "migrations");
for (const m of readdirSync(migracoes).filter((n) => /^\d/.test(n)).sort()) {
  sqlite.exec(readFileSync(path.join(migracoes, m, "migration.sql"), "utf8"));
}
sqlite.close();
process.env.DATABASE_URL = `file:${banco.replaceAll("\\", "/")}`;
// Fora da pasta dos modelos, como no uso: a das variações é do Calc3D.
const variacoes = path.join(temp, "variacoes");
process.env.CALC3D_VARIACOES = variacoes;

const { prisma } = await import("../src/lib/db.ts");
const { dentroDaPasta, sincronizarPasta } = await import("../src/lib/pasta.ts");
const { criarVariacao, getVariacoes } = await import("../src/lib/variacoes.ts");
const { acharOpenScad } = await import("../src/lib/openscad.ts");
const { confirmarTrabalho, enfileirar } = await import("../src/lib/confirmar.ts");
const { getLista, getListas } = await import("../src/lib/catalogo.ts");
const { corrigirImpressao, desfazerImpressao } = await import("../src/lib/registro.ts");

let falhas = 0;
function ok(rotulo, real, esperado) {
  const a = JSON.stringify(real);
  const b = JSON.stringify(esperado);
  if (a !== b) {
    falhas++;
    console.log(`FALHOU ${rotulo}\n  esperado ${b}\n  veio     ${a}`);
  } else {
    console.log(`ok  ${rotulo}`);
  }
}
async function recusa(rotulo, promessa, trecho) {
  const erro = await promessa.then(() => null, (e) => e.message);
  ok(rotulo, erro?.includes(trecho) ?? false, true);
}

const DIA = 86_400_000;
function fatiar(nome, { cor = "#DCC7A1", gramas = 40, md5 = nome, pausa = false, dias = 0 } = {}) {
  const destino = path.join(pasta, "stl", nome);
  mkdirSync(path.dirname(destino), { recursive: true });
  writeFileSync(
    destino,
    zip({
      "Metadata/slice_info.config": `<plate><metadata key="prediction" value="7200"/><metadata key="weight" value="${gramas}"/><metadata key="pause_count" value="${pausa ? 1 : 0}"/><filament id="1" type="PLA" color="${cor}" used_m="1" used_g="${gramas}"/></plate>`,
      "Metadata/plate_1.gcode": "G1 X1 E30\nM400 U1\nG1 X1 E10\n",
      "Metadata/plate_1.gcode.md5": md5,
      "Metadata/plate_1.png": `png de ${md5}`,
    }),
  );
  const quando = new Date(Date.now() - dias * DIA);
  utimesSync(destino, quando, quando);
}
const ler = () => sincronizarPasta(true);
const arquivo = (nome) => prisma.arquivo.findFirst({ where: { nome }, include: { produto: true, trabalhos: true } });
const peso = async (id) => (await prisma.filamento.findUnique({ where: { id } })).pesoRestanteG;
const tx = (f) => prisma.$transaction(f);

try {
  mkdirSync(path.join(pasta, "src"), { recursive: true });
  for (const [f, t] of [["caixa_presente", '// Caixinha de presente — com tampa'], ["triskle_trio", "// Triskle em 3 partes: um para cada"]]) {
    writeFileSync(path.join(pasta, "src", `${f}.scad`), t);
  }
  await prisma.configuracao.create({ data: { id: 1, custoKwh: 1, pastaModelos: pasta, usarDepreciacao: false } });
  await prisma.impressora.create({ data: { id: "mini", nome: "Mini", potenciaMediaW: 100, custoManutencaoHoraCents: 10 } });
  const rolo = (id, cor, pesoRestanteG) =>
    prisma.filamento.create({ data: { id, marca: "X", material: "PLA", cor, pesoLiquidoG: 1000, pesoRestanteG, precoPagoCents: 10000 } });
  await rolo("bege", "Bege", 500);
  await rolo("verde", "Verde", 5);

  /* ---------------- leitura ---------------- */
  fatiar("caixa_presente_1.3mf", { dias: 10 });
  fatiar("caixa_presente_2_tampa.3mf", { pausa: true });
  fatiar("fila_1_pote.3mf");
  fatiar("triskle_antigos/triskle_v1.3mf");
  writeFileSync(path.join(pasta, "stl", "quebrado.3mf"), "isto não é um zip");
  const r1 = await ler();
  ok("primeira leitura", [r1.novos, r1.ilegiveis], [4, ["stl/quebrado.3mf"]]);
  ok("modelos criados com o nome da descrição", (await prisma.produto.findMany({ orderBy: { nome: "asc" } })).map((p) => p.nome), ["Caixinha de presente", "Triskle em 3 partes"]);
  const tampa = await arquivo("caixa_presente_2_tampa.3mf");
  ok("ligado ao modelo e perguntando", [tampa.produto.fonte, tampa.trabalhos[0].estado], ["caixa_presente", "novo"]);
  const antigo = await arquivo("triskle_v1.3mf");
  ok("versão antiga entra sem perguntar", [antigo.antigo, antigo.trabalhos.length], [true, 0]);
  const r2 = await ler();
  ok("segunda leitura não mexe em nada", [r2.novos, r2.alterados, await prisma.trabalho.count()], [0, 0, 3]);

  /* ---------------- confirmar e desfazer ---------------- */
  const t = tampa.trabalhos[0].id;
  await recusa("sem rolo não registra", tx((x) => confirmarTrabalho(x, t, { resultado: "sucesso", rolos: ["bege", ""] })), "Escolha o rolo");
  const c1 = await tx((x) => confirmarTrabalho(x, t, { resultado: "sucesso", rolos: ["bege", "verde"] }));
  ok("custo: 40 g a R$ 0,10 + 0,2 kWh + 2 h de manutenção", c1.impressao.custoTotalCents, 400 + 20 + 20);
  ok("estoque: o verde tinha 5 g e zerou", [await peso("bege"), await peso("verde")], [470, 0]);
  ok("avisou do rolo zerado", c1.avisos.length, 1);
  ok("ligada ao modelo", c1.impressao.produtoId, tampa.produtoId);
  await recusa("segundo clique não duplica", tx((x) => confirmarTrabalho(x, t, { resultado: "sucesso", rolos: ["bege", "verde"] })), "já foi respondido");
  await tx((x) => desfazerImpressao(x, c1.impressao.id));
  ok("desfazer devolve só o que saiu", [await peso("bege"), await peso("verde")], [500, 5]);
  ok("e a pergunta volta", (await prisma.trabalho.findUnique({ where: { id: t } })).estado, "novo");
  ok("com os rolos lembrados", JSON.parse((await arquivo(tampa.nome)).partes).map((p) => p.filamentoId), ["bege", "verde"]);
  ok("rolo zerado voltou a ficar ativo", (await prisma.filamento.findUnique({ where: { id: "verde" } })).status, "ativo");

  /* ---------------- falha ---------------- */
  const f1 = await tx((x) => confirmarTrabalho(x, t, { resultado: "falha", rolos: ["bege", "verde"], fracao: 0.5, refazer: true }));
  ok("falha na metade não gasta a segunda cor", [await peso("bege"), await peso("verde")], [480, 5]);
  ok("metade do tempo", f1.impressao.tempoHoras, 1);
  ok("continua na fila", (await prisma.trabalho.findUnique({ where: { id: t } })).estado, "fila");
  await tx((x) => desfazerImpressao(x, f1.impressao.id));
  ok("desfazer a falha volta ao estado de antes", [(await prisma.trabalho.findUnique({ where: { id: t } })).estado, await peso("bege")], ["novo", 500]);

  /* ---------------- recuperar sem mexer no rolo ---------------- */
  const caixa = await arquivo("caixa_presente_1.3mf");
  const c2 = await tx((x) => confirmarTrabalho(x, caixa.trabalhos[0].id, { resultado: "sucesso", rolos: ["bege"], baixarEstoque: false }));
  ok("recuperada com a data do arquivo", c2.impressao.data.getTime(), caixa.modificadoEm.getTime());
  ok("sem baixar estoque", await peso("bege"), 500);

  /* ---------------- corrigir ---------------- */
  await prisma.configuracao.update({ where: { id: 1 }, data: { custoKwh: 9 } });
  await prisma.filamento.update({ where: { id: "bege" }, data: { precoPagoCents: 90000 } });
  const base = { nome: "Caixa", data: new Date(), impressoraId: "mini", projetoId: null, tempoHoras: 4, qtdPecas: 2, status: "sucesso", custoExtraCents: 100, observacoes: null };
  await tx((x) => corrigirImpressao(x, c2.impressao.id, { ...base, consumos: [{ filamentoId: "bege", gramas: 50 }] }));
  const corrigida = await prisma.impressao.findUnique({ where: { id: c2.impressao.id } });
  ok("corrigir usa os preços do dia, não os de hoje", [corrigida.custoFilamentoCents, corrigida.custoEnergiaCents, corrigida.custoManutencaoCents, corrigida.custoTotalCents], [500, 40, 40, 680]);
  ok("corrigir uma recuperada segue sem mexer no estoque", await peso("bege"), 500);
  const c3 = await tx((x) => confirmarTrabalho(x, t, { resultado: "sucesso", rolos: ["bege", "bege"] }));
  ok("duas partes no mesmo rolo somam", [await peso("bege"), await prisma.impressaoFilamento.count({ where: { impressaoId: c3.impressao.id } })], [460, 1]);
  await tx((x) => corrigirImpressao(x, c3.impressao.id, { ...base, consumos: [{ filamentoId: "bege", gramas: 100 }] }));
  ok("corrigir acerta o estoque pela diferença", await peso("bege"), 400);
  await tx((x) => desfazerImpressao(x, c3.impressao.id));
  ok("e excluir depois devolve o corrigido", await peso("bege"), 500);

  /* ---------------- a pasta muda ---------------- */
  await tx((x) => confirmarTrabalho(x, t, { resultado: "sucesso", rolos: ["bege", "verde"] }));
  mkdirSync(path.join(pasta, "stl", "caixa_antigos"), { recursive: true });
  renameSync(path.join(pasta, "stl", tampa.nome), path.join(pasta, "stl", "caixa_antigos", "tampa_v1.3mf"));
  fatiar(tampa.nome, { pausa: true, md5: "nova", gramas: 44 });
  await ler();
  const [v1, v2] = [await arquivo("tampa_v1.3mf"), await arquivo(tampa.nome)];
  ok("a versão guardada leva o histórico junto", [v1.id === tampa.id, v1.antigo, await prisma.impressao.count({ where: { arquivoId: v1.id } })], [true, true, 1]);
  ok("a nova pergunta de novo, já com os rolos", [v2.trabalhos.map((x) => x.estado), JSON.parse(v2.partes).map((p) => p.filamentoId)], [["novo"], ["bege", "verde"]]);

  fatiar("fila_1_pote.3mf", { md5: "refatiado" });
  await ler();
  ok("refatiar sem ter respondido não pergunta duas vezes", (await arquivo("fila_1_pote.3mf")).trabalhos.length, 1);

  const triskle = await prisma.produto.findFirst({ where: { fonte: "triskle_trio" } });
  await prisma.arquivo.updateMany({ where: { nome: "fila_1_pote.3mf" }, data: { produtoId: triskle.id } });
  fatiar("fila_2_tampa.3mf");
  await ler();
  ok("irmão da mesma leva herda a ligação", (await arquivo("fila_2_tampa.3mf")).produtoId, triskle.id);

  rmSync(path.join(pasta, "stl", "fila_2_tampa.3mf"));
  await ler();
  ok("arquivo apagado fica marcado, não some", (await arquivo("fila_2_tampa.3mf")).sumiu, true);
  renameSync(pasta, `${pasta}_fora`);
  ok("pasta fora do ar não marca nada", [(await ler()).pasta, await prisma.arquivo.count({ where: { sumiu: true } })], [null, 1]);
  renameSync(`${pasta}_fora`, pasta);

  /* ---------------- fila e listas ---------------- */
  const pote = await arquivo("fila_1_pote.3mf");
  const lista = await prisma.lista.create({ data: { nome: "Natal" } });
  await tx((x) => enfileirar(x, pote.id, null));
  await tx((x) => enfileirar(x, pote.id, null));
  await tx((x) => enfileirar(x, pote.id, lista.id));
  const itens = await prisma.trabalho.findMany({ where: { arquivoId: pote.id } });
  ok("fila e lista usam o mesmo item", itens.map((i) => [i.estado, i.listaId === lista.id]), [["fila", true]]);

  /* ---------------- impressão na lista ---------------- */
  const resumo = async () => {
    const l = await getLista(lista.id);
    const r = (await getListas()).listas.find((x) => x.id === lista.id);
    return [l.faltam.length, l.feitos.length, `${r.feitos} de ${r.total}`];
  };
  ok("lista começa com o que falta", await resumo(), [1, 0, "0 de 1"]);
  ok("o que já falta não é oferecido de novo", (await getLista(lista.id)).arquivos.some((a) => a.id === pote.id), false);
  const q = itens[0].id;
  const l1 = await tx((x) => confirmarTrabalho(x, q, { resultado: "falha", rolos: ["bege"], fracao: 0.5, refazer: true }));
  ok("falha conta no custo e não risca o item", [await resumo(), l1.impressao.listaId === lista.id], [[1, 1, "0 de 1"], true]);
  const l2 = await tx((x) => confirmarTrabalho(x, q, { resultado: "sucesso", rolos: ["bege"] }));
  ok("deu certo: risca", await resumo(), [0, 2, "1 de 1"]);
  await tx((x) => desfazerImpressao(x, l2.impressao.id));
  ok("desfazer: volta a faltar", await resumo(), [1, 1, "0 de 1"]);

  const solta = c2.impressao.id;
  ok("impressão antiga aparece para escolher", (await getLista(lista.id)).impressas.some((i) => i.id === solta), true);
  await prisma.impressao.update({ where: { id: solta }, data: { listaId: lista.id } });
  ok("entra como feita, sem ir para a fila", await resumo(), [1, 2, "1 de 2"]);
  ok("e sai das opções", (await getLista(lista.id)).impressas.some((i) => i.id === solta), false);
  await tx((x) => corrigirImpressao(x, solta, { ...base, listaId: null, consumos: [{ filamentoId: "bege", gramas: 50 }] }));
  ok("a edição também tira da lista", await resumo(), [1, 1, "0 de 1"]);
  const antes = await prisma.impressao.count();
  await prisma.lista.delete({ where: { id: lista.id } });
  ok("excluir a lista não apaga impressão", [await prisma.impressao.count(), await prisma.impressao.count({ where: { listaId: { not: null } } })], [antes, 0]);

  /* ---------------- variações ---------------- */
  writeFileSync(path.join(pasta, "src", "chaveiro_nome.scad"), '// Chaveiro com nome\nnome = "x";\nparte = "peca"; // [peca, aro]\ncube([10, 20, len(nome)]);\n');
  await ler();
  const chaveiro = await prisma.produto.findUnique({ where: { fonte: "chaveiro_nome" } });
  mkdirSync(path.join(variacoes, "chaveiro_nome"), { recursive: true });
  renameSync(
    (fatiar("tmp.3mf", { md5: "variacao" }), path.join(pasta, "stl", "tmp.3mf")),
    path.join(variacoes, "chaveiro_nome", "qualquer nome.3mf"),
  );
  await ler();
  const daVariacao = await arquivo("qualquer nome.3mf");
  ok("3MF salvo na pasta das variações entra ligado ao modelo",
    [daVariacao.caminho, daVariacao.produtoId === chaveiro.id, daVariacao.trabalhos.map((t) => t.estado)],
    ["variacoes/chaveiro_nome/qualquer nome.3mf", true, ["novo"]]);
  ok("cada caminho na sua pasta", [
    path.relative(temp, await dentroDaPasta("variacoes/a/b.stl")),
    path.relative(temp, await dentroDaPasta("stl/b.3mf")),
    await dentroDaPasta("variacoes/../../fora.stl"),
    await dentroDaPasta("../fora.stl"),
  ], [path.join("variacoes", "a", "b.stl"), path.join("modelos", "stl", "b.3mf"), null, null]);

  const antesDaPasta = readdirSync(pasta, { recursive: true }).length;
  ok("valor inválido não gera nada", ["erro" in (await criarVariacao(chaveiro.id, { nome: 3 }, "", false)), await prisma.variacao.count()], [true, 0]);
  if (await acharOpenScad()) {
    for (let i = 0; i < 2; i++) await criarVariacao(chaveiro.id, { nome: "Zoé" }, "", false);
    let vs;
    for (let i = 0; i < 100; i++) {
      vs = await getVariacoes(chaveiro.id);
      if (vs.every((v) => v.estado === "pronta" || v.estado === "erro")) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    ok("gera, mede e não grava por cima", vs.map((v) => [v.arquivo, v.estado, v.nome, v.peca, v.medidas]).sort(), [
      ["variacoes/chaveiro_nome/chaveiro_nome_zoe_peca.stl", "pronta", "Zoé", "peca", { x: 10, y: 20, z: 3 }],
      ["variacoes/chaveiro_nome/chaveiro_nome_zoe_peca_2.stl", "pronta", "Zoé", "peca", { x: 10, y: 20, z: 3 }],
    ]);
  }
  ok("nada gravado na pasta dos modelos", readdirSync(pasta, { recursive: true }).length, antesDaPasta);
  const orfa = await prisma.variacao.create({ data: { produtoId: chaveiro.id, nome: "o", arquivo: "variacoes/x/o.stl", valores: "{}" } });
  ok("interrompida não fica gerando para sempre", (await getVariacoes(chaveiro.id)).find((v) => v.id === orfa.id).estado, "erro");
} finally {
  await prisma.$disconnect();
  rmSync(temp, { recursive: true, force: true });
}

console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
