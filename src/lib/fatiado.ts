/**
 * Leitura de arquivo fatiado (G-code e 3MF).
 *
 * PrusaSlicer, OrcaSlicer, Bambu Studio, Cura e Simplify3D já calculam tempo e
 * gramas na hora de fatiar e deixam o resultado em comentários dentro do próprio
 * arquivo. Ler esses comentários é mais confiável do que o usuário copiar os
 * números do slicer na mão — e é de onde vinham os dois campos que mais dão
 * trabalho no formulário.
 *
 * Sem Prisma e sem `node:` de propósito: isso roda NO NAVEGADOR. Assim o arquivo
 * nem sobe para o servidor (um .gcode de 40 MB não passaria no `bodySizeLimit`
 * das server actions) e o custo da leitura é só as duas pontas do arquivo.
 */

export type ConsumoFatia = {
  /** Posição do filamento/extrusora no arquivo — 0 é a primeira. */
  indice: number;
  gramas: number | null;
  metros: number | null;
  cm3: number | null;
  /** "PLA", "PETG"... quando o arquivo informa. */
  material: string | null;
};

export type DadosFatia = {
  /** "PrusaSlicer 2.8.1", "OrcaSlicer"... null quando não dá para saber. */
  fatiador: string | null;
  tempoHoras: number | null;
  consumos: ConsumoFatia[];
  /** Nomes dos objetos na placa; só o 3MF do Bambu/Orca traz. */
  objetos: string[];
  avisos: string[];
};

const VAZIO: DadosFatia = {
  fatiador: null,
  tempoHoras: null,
  consumos: [],
  objetos: [],
  avisos: [],
};

/** Extensões aceitas no input de arquivo. */
export const EXTENSOES_FATIA = ".gcode,.gco,.g,.3mf";

/* ------------------------------------------------------------------ *
 * Tempo
 * ------------------------------------------------------------------ */

const UNIDADES: [RegExp, number][] = [
  [/(\d+(?:[.,]\d+)?)\s*(?:d|dias?|days?)\b/g, 86400],
  [/(\d+(?:[.,]\d+)?)\s*(?:h|hs|horas?|hours?)\b/g, 3600],
  [/(\d+(?:[.,]\d+)?)\s*(?:m|min|mins|minutos?|minutes?)\b/g, 60],
  [/(\d+(?:[.,]\d+)?)\s*(?:s|seg|segundos?|seconds?)\b/g, 1],
];

/**
 * Tempo estimado do fatiador em horas decimais. Cada um escreve do seu jeito:
 * "1h 6m 39s" (Prusa/Orca), "1 hours 14 minutes" (Simplify3D) e "5063"
 * segundos crus (Cura).
 */
export function parseTempoFatiador(bruto: string): number | null {
  const texto = bruto.trim().toLowerCase();
  if (!texto) return null;

  let segundos = 0;
  for (const [padrao, fator] of UNIDADES) {
    for (const m of texto.matchAll(padrao)) {
      segundos += Number(m[1].replace(",", ".")) * fator;
    }
  }

  // Sem nenhuma unidade, um número solto é sempre em segundos.
  if (segundos === 0) {
    const solto = texto.match(/^\d+(?:\.\d+)?$/);
    if (solto) segundos = Number(solto[0]);
  }

  return segundos > 0 ? segundos / 3600 : null;
}

/* ------------------------------------------------------------------ *
 * G-code
 * ------------------------------------------------------------------ */

const PADROES = {
  gramas: [
    /^;\s*filament used\s*\[g\]\s*[:=]\s*(.+)$/im, // PrusaSlicer / Orca / Super
    /^;\s*total filament used\s*\[g\]\s*[:=]\s*(.+)$/im,
    /^;\s*total filament weight\s*\[g\]\s*[:=]\s*(.+)$/im, // Bambu Studio
    /^;\s*plastic weight:\s*(.+?)\s*g\s*$/im, // Simplify3D
  ],
  milimetros: [
    /^;\s*filament used\s*\[mm\]\s*[:=]\s*(.+)$/im,
    /^;\s*total filament length\s*\[mm\]\s*[:=]\s*(.+)$/im,
    /^;\s*filament length:\s*(.+?)\s*mm/im, // Simplify3D
  ],
  // Cura é o único que dá o comprimento em metros — e não dá gramas nenhuma.
  metros: [/^;\s*filament used\s*:\s*(.+)$/im],
  cm3: [/^;\s*(?:total )?filament used\s*\[cm3\]\s*[:=]\s*(.+)$/im],
  tempo: [
    /^;\s*estimated printing time \(normal mode\)\s*[:=]\s*(.+)$/im, // Prusa / Orca
    /total estimated time\s*[:=]\s*([^\n;]+)/i, // Bambu / Orca
    /^;\s*build time:\s*(.+)$/im, // Simplify3D
    /^;TIME:\s*(\d+(?:\.\d+)?)\s*$/im, // Cura, em segundos
    /^;\s*estimated printing time\s*[:=]\s*(.+)$/im, // último recurso
  ],
  materiais: [/^;\s*filament_type\s*[:=]\s*(.+)$/im],
  fatiador: [/^;\s*(?:g-code )?generated (?:by|with)\s*(.+)$/im],
} as const;

/** Primeiro padrão que casar; o resto é ignorado. */
function primeiroTexto(texto: string, padroes: readonly RegExp[]): string | null {
  for (const p of padroes) {
    const m = texto.match(p);
    if (m?.[1]) return m[1].trim();
  }
  return null;
}

/**
 * Lista de números de um valor de comentário. Multimaterial vem separado por
 * vírgula ("11.75, 3.2") e o G-code sempre usa ponto decimal.
 */
function numeros(bruto: string | null): number[] {
  if (!bruto) return [];
  const lista: number[] = [];
  for (const parte of bruto.split(/[,;]/)) {
    const m = parte.match(/-?\d+(?:\.\d+)?/);
    if (m) lista.push(Number(m[0]));
  }
  return lista;
}

function limparFatiador(bruto: string | null): string | null {
  if (!bruto) return null;
  // O Prusa assina "PrusaSlicer 2.8.1+win64 on 2024-08-01 at 20:14:02" — a data
  // do fatiamento não interessa.
  return (
    bruto
      .replace(/\s+(?:on|at)\s+\d{4}-\d{2}-\d{2}.*$/i, "")
      .replace(/\(r\)/gi, "")
      .trim()
      .slice(0, 60) || null
  );
}

export function parseGcode(texto: string): DadosFatia {
  const gramas = numeros(primeiroTexto(texto, PADROES.gramas));
  const cm3 = numeros(primeiroTexto(texto, PADROES.cm3));

  const emMetros = numeros(primeiroTexto(texto, PADROES.metros));
  const metros = emMetros.length
    ? emMetros
    : numeros(primeiroTexto(texto, PADROES.milimetros)).map((mm) => mm / 1000);

  const materiais = (primeiroTexto(texto, PADROES.materiais) ?? "")
    .split(/[;,]/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  // O `filament_type` lista TODAS as extrusoras configuradas, inclusive as que
  // não foram usadas nessa peça. Quem manda é o consumo: linha sem grama, sem
  // metro e sem volume não entrou na impressão.
  const quantidade = Math.max(gramas.length, metros.length, cm3.length);
  const consumos: ConsumoFatia[] = [];
  for (let i = 0; i < quantidade; i++) {
    const consumo: ConsumoFatia = {
      indice: i,
      gramas: gramas[i] ?? null,
      metros: metros[i] ?? null,
      cm3: cm3[i] ?? null,
      material: materiais[i] ?? null,
    };
    if ((consumo.gramas ?? 0) > 0 || (consumo.metros ?? 0) > 0 || (consumo.cm3 ?? 0) > 0) {
      consumos.push(consumo);
    }
  }

  const tempoBruto = primeiroTexto(texto, PADROES.tempo);

  return {
    ...VAZIO,
    fatiador: limparFatiador(primeiroTexto(texto, PADROES.fatiador)),
    tempoHoras: tempoBruto ? parseTempoFatiador(tempoBruto) : null,
    consumos,
  };
}

/* ------------------------------------------------------------------ *
 * 3MF (Bambu Studio / OrcaSlicer)
 * ------------------------------------------------------------------ */

function atributo(tag: string, nome: string): string | null {
  const m = tag.match(new RegExp(`\\b${nome}\\s*=\\s*"([^"]*)"`, "i"));
  return m?.[1] ?? null;
}

function metadado(bloco: string, chave: string): string | null {
  const m = bloco.match(
    new RegExp(`<metadata[^>]*\\bkey="${chave}"[^>]*\\bvalue="([^"]*)"`, "i"),
  );
  return m?.[1] ?? null;
}

function numero(bruto: string | null): number | null {
  if (!bruto) return null;
  const n = Number(bruto);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * `Metadata/slice_info.config` do 3MF já fatiado: `prediction` é o tempo em
 * segundos, `weight` as gramas da placa, e cada `<filament>` traz tipo, metros
 * e gramas do seu bico.
 */
export function parseSliceInfo(xml: string): DadosFatia {
  const placas = [...xml.matchAll(/<plate\b[^>]*>([\s\S]*?)<\/plate>/gi)].map(
    (m) => m[1],
  );
  const blocos = placas.length > 0 ? placas : [xml];

  let segundos = 0;
  let pesoSolto = 0;
  const consumos: ConsumoFatia[] = [];
  const objetos: string[] = [];
  const avisos: string[] = [];
  let comDados = 0;

  for (const bloco of blocos) {
    const prediction = numero(metadado(bloco, "prediction"));
    const weight = numero(metadado(bloco, "weight"));
    if (!prediction && !weight) continue;
    comDados++;

    if (prediction) segundos += prediction;

    const filamentos = [...bloco.matchAll(/<filament\b[^>]*>/gi)].map((m) => m[0]);
    let gramasDaPlaca = 0;

    for (const tag of filamentos) {
      const g = numero(atributo(tag, "used_g"));
      const m = numero(atributo(tag, "used_m"));
      if (!g && !m) continue;

      gramasDaPlaca += g ?? 0;
      consumos.push({
        indice: consumos.length,
        gramas: g,
        metros: m,
        cm3: null,
        material: atributo(tag, "type")?.toUpperCase() ?? null,
      });
    }

    // Placa sem detalhe por filamento: sobra o peso total dela.
    if (gramasDaPlaca === 0 && weight) pesoSolto += weight;

    for (const tag of bloco.matchAll(/<object\b[^>]*>/gi)) {
      const nome = atributo(tag[0], "name");
      if (nome) objetos.push(nome.replace(/\.(stl|3mf|obj|step)$/i, ""));
    }
  }

  if (pesoSolto > 0) {
    consumos.push({
      indice: consumos.length,
      gramas: pesoSolto,
      metros: null,
      cm3: null,
      material: null,
    });
  }

  if (comDados > 1) {
    avisos.push(
      `O arquivo tem ${comDados} placas e somei todas. Se você imprimiu só uma, ajuste os valores.`,
    );
  }

  return {
    ...VAZIO,
    fatiador: null,
    tempoHoras: segundos > 0 ? segundos / 3600 : null,
    consumos,
    objetos,
    avisos,
  };
}

/* ------------------------------------------------------------------ *
 * Volume e comprimento -> gramas
 * ------------------------------------------------------------------ */

/** Densidades típicas em g/cm³, para quando o rolo não tem a dele cadastrada. */
export const DENSIDADE_TIPICA: Record<string, number> = {
  PLA: 1.24,
  "PLA+": 1.24,
  "PLA-CF": 1.3,
  PETG: 1.27,
  "PETG-CF": 1.3,
  ABS: 1.04,
  ASA: 1.07,
  TPU: 1.21,
  NYLON: 1.14,
  RESINA: 1.1,
};

export const DENSIDADE_PADRAO = 1.24;

export function densidadeDoMaterial(material: string | null | undefined): number {
  if (!material) return DENSIDADE_PADRAO;
  return DENSIDADE_TIPICA[material.trim().toUpperCase()] ?? DENSIDADE_PADRAO;
}

/** Diâmetro do filamento em mm. Quase todo mundo usa 1,75. */
export const DIAMETRO_PADRAO_MM = 1.75;

export function gramasDeMetros(
  metros: number,
  densidade: number,
  diametroMm = DIAMETRO_PADRAO_MM,
): number {
  const raioCm = diametroMm / 2 / 10;
  const cm3 = Math.PI * raioCm * raioCm * metros * 100;
  return cm3 * densidade;
}

export function gramasDeCm3(cm3: number, densidade: number): number {
  return cm3 * densidade;
}

/**
 * Gramas de um consumo. O arquivo do Cura só dá comprimento, então a conversão
 * usa a densidade do rolo (ou a típica do material) — o resultado é estimado e o
 * chamador avisa isso na tela.
 */
export function gramasDoConsumo(
  consumo: ConsumoFatia,
  densidade: number,
): { gramas: number; estimado: boolean } | null {
  if (consumo.gramas && consumo.gramas > 0) {
    return { gramas: consumo.gramas, estimado: false };
  }
  if (consumo.cm3 && consumo.cm3 > 0) {
    return { gramas: gramasDeCm3(consumo.cm3, densidade), estimado: true };
  }
  if (consumo.metros && consumo.metros > 0) {
    return { gramas: gramasDeMetros(consumo.metros, densidade), estimado: true };
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * Entrada: o arquivo escolhido pelo usuário
 * ------------------------------------------------------------------ */

/**
 * Quanto se lê de cada ponta do G-code. Cura escreve o resumo no começo do
 * arquivo e os outros no fim, então lemos os dois lados em vez do arquivo
 * inteiro — que pode ter centenas de MB de coordenadas no meio.
 */
const PEDACO_BYTES = 96 * 1024;

async function textoDasPontas(arquivo: Blob): Promise<string> {
  if (arquivo.size <= PEDACO_BYTES * 2) return arquivo.text();

  const [inicio, fim] = await Promise.all([
    arquivo.slice(0, PEDACO_BYTES).text(),
    arquivo.slice(arquivo.size - PEDACO_BYTES).text(),
  ]);
  return `${inicio}\n${fim}`;
}

async function lerTresMf(arquivo: Blob): Promise<DadosFatia> {
  const { acharEntradaZip, lerEntradasZip, textoDaEntradaZip } = await import("./zip");

  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const entradas = lerEntradasZip(bytes);

  const info = acharEntradaZip(entradas, "slice_info.config");
  if (info) return parseSliceInfo(await textoDaEntradaZip(bytes, info));

  // Alguns 3MF (o "gcode.3mf" do Bambu) carregam o próprio G-code dentro.
  const gcode = entradas.find((e) => /\.gcode$/i.test(e.nome));
  if (gcode) {
    const dados = parseGcode(await textoDaEntradaZip(bytes, gcode));
    return { ...dados, avisos: [...dados.avisos, `Li o ${gcode.nome} de dentro do 3MF.`] };
  }

  throw new Error(
    "Este 3MF não tem resultado de fatiamento — é só o projeto (é o que o PrusaSlicer salva em 3MF). Exporte o G-code, ou use o 3MF fatiado do Bambu/Orca.",
  );
}

export async function lerArquivoFatiado(arquivo: File): Promise<DadosFatia> {
  const nome = arquivo.name.toLowerCase();

  if (nome.endsWith(".bgcode")) {
    throw new Error(
      "G-code binário (.bgcode) não dá para ler aqui. No PrusaSlicer, desmarque “Supports binary G-code” ou exporte como .gcode.",
    );
  }

  const dados = nome.endsWith(".3mf")
    ? await lerTresMf(arquivo)
    : parseGcode(await textoDasPontas(arquivo));

  if (dados.tempoHoras === null && dados.consumos.length === 0) {
    throw new Error(
      "Não encontrei tempo nem gramas nos comentários deste arquivo. Ele foi fatiado mesmo? (arquivo só com o modelo não tem esses dados)",
    );
  }

  return dados;
}
