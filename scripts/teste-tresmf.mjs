/**
 * A leitura do 3MF, o casamento de cor e as regras de nome.
 *
 *   npm run test:tresmf
 *
 * São as três decisões que a confirmação em um clique toma sozinha: quantas
 * gramas de cada cor, qual rolo e de qual modelo. Errar aqui é gravar custo no
 * rolo errado sem ninguém ver.
 */

import {
  bateBusca,
  categoriasDasFontes,
  descricaoDoFonte,
  fonteDoArquivo,
  levaDoArquivo,
  nomeBase,
  nomeLegivel,
  sugerirNome,
  tituloDaDescricao,
} from "../src/lib/nomes.ts";
import { acharRolo, familiaDoHex, hexDoRolo, hexValido } from "../src/lib/rolos.ts";
import {
  gastoAte,
  gramasEntrePausas,
  lerPartes,
  lerTresMf,
} from "../src/lib/tresmf.ts";
import { zip } from "./zip-minimo.mjs";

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

const info = (cor, pausas, extra = "") => `<config><plate>
<metadata key="prediction" value="3600"/><metadata key="weight" value="42.00"/>
<metadata key="pause_count" value="${pausas}"/>
<object identify_id="1" name="C:/Users/x/tmp/3_tampas.stl"/>
<filament id="1" type="PLA" color="${cor}" used_m="14" used_g="42.00"/>${extra}
</plate></config>`;
const GCODE = "M83\nG1 X1 E30\nG1 X2 E-0.8 ; retrai\nG1 X2 E0.8\nM400 U1\nG1 X3 E10 ; E99\n";

/* ---------------- 3MF ---------------- */
const duasCores = await lerTresMf(
  zip({
    "Metadata/slice_info.config": info("#DCC7A1", 1),
    "Metadata/plate_1.gcode": GCODE,
    "Metadata/plate_1.gcode.md5": "ABCDEF\n",
    "Metadata/plate_1.png": "png",
  }),
);
ok("fatiado", duasCores.fatiado, true);
ok("tempo em horas", duasCores.dados.tempoHoras, 1);
ok("hash é o md5 do Bambu", duasCores.hash, "abcdef");
ok("miniatura", Buffer.from(duasCores.miniatura).toString(), "png");
ok("pausa divide as gramas na proporção da extrusão", duasCores.partes, [
  { gramas: 31.5, corHex: "#dcc7a1", aposPausa: false, filamentoId: null },
  { gramas: 10.5, corHex: null, aposPausa: true, filamentoId: null },
]);

const umaCor = await lerTresMf(
  zip({ "Metadata/slice_info.config": info("#00AE42", 0), "Metadata/plate_1.gcode": GCODE }),
);
ok("sem pausa não divide", umaCor.partes.length, 1);
ok("verde padrão do Bambu não é cor informada", umaCor.partes[0].corHex, null);

const soProjeto = await lerTresMf(zip({ "3D/3dmodel.model": "<model/>" }));
ok("projeto sem fatiar", [soProjeto.fatiado, soProjeto.partes, soProjeto.hash], [false, [], null]);

ok("extrusão absoluta não se divide", gramasEntrePausas(`M82\n${GCODE}`, 42), [42]);
ok("pausa sem extrusão antes não cria parte", gramasEntrePausas("M400 U1\nG1 X1 E10", 5), [5]);
const tres = gramasEntrePausas("G1 E1\nM400 U1\nG1 E1\nM400 U1\nG1 E1", 10);
ok("a soma das partes fecha com o total", Math.round(tres.reduce((s, x) => s + x, 0) * 100), 1000);

/* ---------------- quanto gastou quando falhou ---------------- */
const gramas = (ps) => ps.map((p) => p.gramas);
ok("falha em 50% não gasta a cor do topo", gramas(gastoAte(duasCores.partes, 0.5)), [21, 0]);
ok("falha depois da pausa", gramas(gastoAte(duasCores.partes, 0.9)), [31.5, 6.3]);
ok("com AMS todas gastam juntas", gramas(gastoAte([{ gramas: 10 }, { gramas: 20 }], 0.5)), [5, 10]);
ok("JSON estranho vira vazio", [lerPartes("{"), lerPartes('{"a":1}'), lerPartes("[null,3]")], [[], [], []]);

/* ---------------- cores ---------------- */
ok("hex com alfa", hexValido("#DCC7A1FF"), "#dcc7a1");
ok("hex inválido", hexValido("verde"), null);
const familias = {
  "#dcc7a1": "bege", "#2b2b2d": "preto", "#ffffff": "branco", "#4b5a2a": "verde",
  "#5b6340": "verde", "#35c95f": "verde", "#2e9e4f": "verde", "#19b5c9": "ciano",
  "#8b8f94": "cinza", "#c8372d": "vermelho", "#f2c531": "amarelo", "#2d62c4": "azul",
};
ok("famílias das cores usadas", Object.keys(familias).map(familiaDoHex), Object.values(familias));
ok("cor do rolo pelo nome", hexDoRolo({ cor: "Verde militar" }), "#5b6340");
ok("cor escolhida vale mais que o nome", hexDoRolo({ cor: "Verde", corHex: "#111111" }), "#111111");
ok("nome desconhecido", hexDoRolo({ cor: "Arco-íris" }), null);

const rolo = (id, cor, pesoRestanteG, status = "ativo", material = "PLA") => ({
  id, cor, corHex: null, material, pesoRestanteG, status,
});
const rolos = [
  rolo("preto", "Preto", 519), rolo("verde", "Verde", 216), rolo("bege", "Bege", 152),
  rolo("petg", "Bege", 900, "ativo", "PETG"),
];
const achar = (p, rs = rolos) => acharRolo({ gramas: 40, corHex: null, ...p }, "PLA", rs)?.id ?? null;
ok("bege vai para o rolo bege, não para o primeiro PLA", achar({ corHex: "#dcc7a1" }), "bege");
ok("verde-militar vai para o verde", achar({ corHex: "#5b6340" }), "verde");
ok("sem rolo da cor, não chuta", achar({ corHex: "#c8372d" }), null);
ok("sem cor, não chuta", achar({}), null);
ok("escolha lembrada vale mais que a cor", achar({ corHex: "#dcc7a1", filamentoId: "preto" }), "preto");
ok(
  "rolo lembrado acabou: outro da mesma cor",
  achar({ corHex: "#dcc7a1", filamentoId: "p0" }, [...rolos, rolo("p0", "Preto", 0, "acabado")]),
  "preto",
);
ok(
  "entre dois iguais, o que dá conta e está mais perto do fim",
  achar({ corHex: "#2b2b2d" }, [rolo("a", "Preto", 900), rolo("b", "Preto", 10), rolo("c", "Preto", 60)]),
  "c",
);

/* ---------------- nomes ---------------- */
ok("nome base de caminho", nomeBase("C:\\a\\b/3_tampas.gcode.3mf"), "3_tampas");
ok("nome legível", nomeLegivel("caixa_presente_3_tampas.3mf"), "Caixa presente 3 tampas");
ok("perfil do Prusa sai", nomeLegivel("Suporte_0.2mm_PLA_MK3S_1h6m.gcode"), "Suporte");
ok("arquivo manda no nome", sugerirNome("caixa_1.3mf", ["C:/x/3_tampas"]), "Caixa 1");
ok("arquivo genérico usa o objeto", sugerirNome("plate_1.3mf", ["C:/x/3_tampas"]), "3 tampas");

const fontes = ["tubo_nome", "tubo_bolso", "triskle_trio", "bandeja_bolar_b", "marcador_raiz", "marcador_gato", "cacto"];
const fonte = (a) => fonteDoArquivo(a, fontes);
ok("prefixo", fonte("tubo_nome_luva_corpo.3mf"), "tubo_nome");
ok("nome igual", fonte("cacto.3mf"), "cacto");
ok("única fonte com a mesma primeira palavra", fonte("triskle_mae_2_corpo.3mf"), "triskle_trio");
ok("duas possíveis: não chuta", fonte("marcador_novo.3mf"), null);
ok("não é parente", [fonte("marcadores_livros_1_bege.3mf"), fonte("fila_5_caixa.3mf")], [null, null]);
ok("leva", [levaDoArquivo("fila_6_tampa.3mf"), levaDoArquivo("cacto.3mf")], ["fila", "cacto"]);
ok("categorias", [...categoriasDasFontes(fontes)], [
  ["tubo_nome", "Tubo"], ["tubo_bolso", "Tubo"], ["marcador_raiz", "Marcador"], ["marcador_gato", "Marcador"],
]);
ok("descrição", descricaoDoFonte("// Mini cacto no vasinho - uma peca\n$fn=1;"), "Mini cacto no vasinho - uma peca");
ok("sem descrição", descricaoDoFonte("$fn=60;\n// depois"), null);
const titulos = {
  'Marcador "Sete batidas" — Filho (Thallys Braga)': 'Marcador "Sete batidas"',
  "Capa para isqueiro BIC Maxi (J26) — vários": "Capa para isqueiro BIC Maxi",
  '"Nós três": chaveiro para vender': "Nós três",
  "Suporte (presilha) do quebra-sol": null,
  "CONCEITO — Placa de parede": null,
};
ok("título", Object.keys(titulos).map(tituloDaDescricao), Object.values(titulos));
ok("busca sem acento e em qualquer ordem", bateBusca("Tuiuiú de asas tuiuiu_bijus_1_corpo", "corpo TUIUIÚ"), true);
ok("busca exige todas as palavras", bateBusca("Tubo de bolso", "tubo rosca"), false);

console.log(falhas ? `\n${falhas} falha(s)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
