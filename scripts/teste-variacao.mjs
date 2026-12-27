/**
 * Do .scad à peça: parâmetros, linha de comando e o próprio OpenSCAD.
 *
 *   npm run test:variacao
 *
 * A primeira parte é pura. A segunda chama o OpenSCAD com um cubo de mentira,
 * numa pasta temporária, e só é pulada se ele não estiver instalado.
 */

import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const { argumentos, conferirValores, ehVista, lerParametros, nomeDeArquivo, nomeSugerido, valorScad } =
  await import("../src/lib/scad.ts");
const { cabeNaMesa, medirStl } = await import("../src/lib/stl.ts");
const { acharOpenScad, desenharPrevia, exportarStl, problemaNoLog } = await import(
  "../src/lib/openscad.ts"
);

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

/* ---------------- leitura do .scad ---------------- */

const SCAD = `// Tubo; com "nome" = 1
include <../lib/x.scad>
use <y.scad>

/* [Peça] */
estilo = "relevo"; // [plaquinha, relevo]
parte  = "montado";   // [montado, corpo, tampa]
quem   = 1;          // [1:mãe, 2:irmã] de quem é
nome   = "a; b // c";
fonte  = "Segoe UI Black";

/* [Medidas — conferir] */
plq   = [70, 12];   // comprimento, largura
colunas = ["UM", "2"];
folga = -0.25;  altura_x = 1e2; // as duas
n     = 5;      // [1:1:9]
liso  = true;   // sem textura
cor_a = "#5b6340";
mapa  = "img/a.png";
D     = estilo == "relevo" ? 110 : 70;
cartaz = [
    ["D", -2.16], // primeira
];
R = folga / 2;
$fn = 96;
/* [Hidden] */
segredo = 1;

module corpo(h = 3) { dentro = 4; cube(h); }
depois = 9;
`;
const ps = lerParametros(SCAD);
const p = Object.fromEntries(ps.map((x) => [x.nome, x]));
ok("só o que dá para mudar, na ordem", ps.map((x) => x.nome),
  ["estilo", "parte", "quem", "nome", "fonte", "plq", "colunas", "folga", "altura_x", "n", "liso", "cor_a", "mapa"]);
ok("tipos", ps.map((x) => x.tipo),
  ["opcao", "opcao", "opcao", "texto", "texto", "numeros", "textos", "numero", "numero", "numero", "simnao", "cor", "texto"]);
ok("texto com ponto e vírgula e barras", p.nome.valor, "a; b // c");
ok("papéis", [p.parte.papel, p.estilo.papel, p.nome.papel, p.colunas.papel, p.fonte.papel, p.plq.papel, p.mapa.papel],
  ["peca", "principal", "principal", "principal", "detalhe", "detalhe", "detalhe"]);
ok("opção com rótulo e dica", [p.quem.opcoes, p.quem.dica],
  [[{ valor: 1, rotulo: "mãe" }, { valor: 2, rotulo: "irmã" }], "de quem é"]);
ok("faixa não é opção", p.n.opcoes, []);
ok("seção e comentário da linha", [p.plq.secao, p.plq.dica, p.folga.dica, p.altura_x.valor],
  ["Medidas — conferir", "comprimento, largura", "as duas", 100]);
const semLista = lerParametros('peca = "a";\nmodule x() {}\nif (peca == "b") x();\nif (peca == "c_d") x();');
ok("peças achadas no próprio desenho", semLista[0].opcoes.map((o) => o.valor), ["a", "b", "c_d"]);
ok("vista ou peça", ["montado", "choque_tampa", "aberta", "corpo", "tampa", "teste", "todas"].map(ehVista),
  [true, true, true, false, false, false, false]);

/* ---------------- da tela para o OpenSCAD ---------------- */

ok("só o que mudou", conferirValores(ps, { nome: "Zé", folga: -0.25, liso: false }), { valores: { nome: "Zé", liso: false } });
ok("parâmetro inventado", "erro" in conferirValores(ps, { "x=1;import": 1 }), true);
ok("tipo errado", ["folga", "plq", "estilo", "liso"].map((n) => "erro" in conferirValores(ps, { [n]: "x" })), [true, true, true, true]);
ok("lista com tamanho errado", "erro" in conferirValores(ps, { plq: [1] }), true);
ok("acento, aspas e barra", valorScad('Zé "Ç" \\ 😀\n'), '"Z\\u00e9 \\"\\u00c7\\" \\\\ \\U01f600\\n"');
ok("argumentos", argumentos({ plq: [70, 12.5], colunas: ["A", "É"], liso: false }),
  ["-D", "plq=[70, 12.5]", "-D", 'colunas=["A", "\\u00c9"]', "-D", "liso=false"]);
ok("nome de arquivo", [nomeDeArquivo("Zé & Ção!"), nomeDeArquivo("../../x"), nomeDeArquivo("★")], ["ze_cao", "x", ""]);
ok("nome sugerido", [nomeSugerido(ps, { nome: "Ana", folga: 1 }), nomeSugerido(ps, { estilo: "plaquinha" }), nomeSugerido(ps, { liso: false }), nomeSugerido(ps, { parte: "corpo" })],
  ["Ana", "Plaquinha", "sem liso", ""]);
ok("recusa do modelo, em palavras", problemaNoLog("ERROR: Assertion '(a <= b)' failed: \"nome comprido demais\" in file x.scad, line 6\nTRACE: x"),
  "O modelo não aceita esses valores: nome comprido demais.");

/* ---------------- com o OpenSCAD de verdade ---------------- */

const temp = mkdtempSync(path.join(tmpdir(), "calc3d-variacao-"));
try {
  if (!(await acharOpenScad())) {
    console.log("--  OpenSCAD não instalado: parte prática pulada");
  } else {
    const scad = path.join(temp, "caixa com espaço.scad");
    writeFileSync(scad, `lado = 10;
nome = "x";
parte = "cubo"; // [cubo, nada, plano, lento]
assert(lado < 500, "lado grande demais");
if (parte == "cubo") cube([lado, 20, len(nome) == 2 && ord(nome[1]) == 233 ? 30 : 1]);
if (parte == "plano") square(5);
if (parte == "lento") minkowski() { sphere(20, $fn = 150); sphere(9, $fn = 150); }
`);
    const falha = (promessa) => promessa.then(() => null, (e) => e.message);
    const vista = { giro: 25, deCima: false };
    const saida = (n) => path.join(temp, `${n}.stl`);

    await Promise.all([
      (async () => {
        await exportarStl(scad, { lado: 190.5, nome: "Zé" }, saida("cubo"));
        const m = medirStl(new Uint8Array(readFileSync(saida("cubo"))));
        ok("medida, e o acento chegou inteiro", m, { x: 190.5, y: 20, z: 30 });
        ok("não cabe na mesa", cabeNaMesa(m), false);
      })(),
      (async () => {
        const png = await desenharPrevia(scad, { nome: "Zé" }, vista);
        ok("prévia é PNG", [...png.slice(1, 4)].map((c) => String.fromCharCode(c)).join(""), "PNG");
      })(),
      (async () => {
        ok("recusa na prévia", await falha(desenharPrevia(scad, { lado: 900 }, vista)), "O modelo não aceita esses valores: lado grande demais.");
        ok("vazio na prévia", await falha(desenharPrevia(scad, { parte: "nada" }, vista)), "Com esses valores não sobra nenhuma peça.");
      })(),
      (async () => {
        ok("recusa no STL", await falha(exportarStl(scad, { lado: 900 }, saida("a"))), "O modelo não aceita esses valores: lado grande demais.");
        ok("vazio no STL", await falha(exportarStl(scad, { parte: "nada" }, saida("b"))), "Com esses valores não sobra nenhuma peça.");
        ok("plano no STL", await falha(exportarStl(scad, { parte: "plano" }, saida("c"))), "Isto é um desenho plano, não uma peça.");
      })(),
    ]);

    const controle = new AbortController();
    const inicio = Date.now();
    const lento = exportarStl(scad, { parte: "lento" }, saida("lento"), controle.signal);
    setTimeout(() => controle.abort(), 1200);
    const nome = await lento.then(() => "terminou", (e) => e.constructor.name);
    ok("cancelar encerra a conta", [nome, Date.now() - inicio < 6000], ["Cancelado", true]);
    ok("e não deixa arquivo", readdirSync(temp).includes("lento.stl"), false);
  }
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

console.log(falhas ? `\n${falhas} falha(s).` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
