/**
 * Tudo que o Calc3D aproveita de um 3MF fatiado: tempo, gramas por cor, a
 * miniatura da placa e a identidade do conteúdo.
 *
 * Como o `fatiado.ts`, roda nos dois lados: no servidor lendo a pasta dos
 * modelos, e no navegador quando se solta um arquivo na tela.
 */

import { parseSliceInfo, type DadosFatia } from "./fatiado";
import { hexValido } from "./rolos";
import {
  acharEntradaZip,
  extrairEntradaZip,
  lerEntradasZip,
  textoDaEntradaZip,
  type Bytes,
} from "./zip";

/** Um trecho da impressão feito com um rolo só. */
export type ParteImpressa = {
  gramas: number;
  /** Cor do fatiador. Null quando ninguém a escolheu, e depois de uma pausa: o
   *  arquivo não diz para qual cor se trocou, nem se a pausa foi para trocar. */
  corHex: string | null;
  /** Começa depois de uma pausa no meio da peça. */
  aposPausa: boolean;
  /** O rolo escolhido da última vez que este arquivo foi confirmado. */
  filamentoId: string | null;
};

export type LeituraTresMf = {
  fatiado: boolean;
  dados: DadosFatia;
  material: string | null;
  partes: ParteImpressa[];
  miniatura: Bytes | null;
  /** md5 do G-code, que o próprio Bambu Studio grava. Null sem fatiamento. */
  hash: string | null;
};

/**
 * O verde com que o Bambu Studio abre todo projeto novo. Quem não mexeu na cor
 * fatia tudo com ela, então ela não diz nada sobre o rolo que estava na máquina.
 */
const COR_PADRAO_BAMBU = "#00ae42";

function corInformada(bruto: unknown): string | null {
  const hex = hexValido(bruto);
  return hex === COR_PADRAO_BAMBU ? null : hex;
}

const arredonda = (n: number) => Math.round(n * 100) / 100;

/**
 * Divide as gramas da placa pelos trechos entre as pausas.
 *
 * Sem AMS, uma peça de duas cores é uma impressão "de um filamento só" com uma
 * pausa no meio, e o fatiador informa tudo na primeira cor. O G-code sabe a
 * verdade: soma-se o quanto a extrusora andou em cada trecho e reparte-se o peso
 * na mesma proporção, então o total continua sendo o do fatiador.
 */
export function gramasEntrePausas(gcode: string, gramasTotais: number): number[] {
  const trechos = [0];
  // M82 = extrusão absoluta: cada E é uma posição, e somar daria um absurdo.
  if (/^M82\b/m.test(gcode)) return [gramasTotais];

  for (const linha of gcode.split("\n")) {
    if (linha.startsWith("M400 U1") || linha.startsWith("M600")) {
      trechos.push(0);
      continue;
    }
    if (!/^G[123] /.test(linha)) continue;
    const fim = linha.indexOf(";");
    const m = (fim >= 0 ? linha.slice(0, fim) : linha).match(/ E(-?\d*\.?\d+)/);
    if (m) trechos[trechos.length - 1] += Number(m[1]);
  }

  // Pausa antes de qualquer extrusão, ou duas seguidas, não cria trecho.
  const uteis = trechos.filter((t) => t > 0.5);
  const soma = uteis.reduce((s, t) => s + t, 0);
  if (uteis.length <= 1 || soma <= 0) return [gramasTotais];

  const partes = uteis.map((t) => arredonda((t / soma) * gramasTotais));
  // A sobra do arredondamento vai para o maior trecho: a soma tem de fechar.
  const maior = partes.indexOf(Math.max(...partes));
  partes[maior] = arredonda(
    partes[maior] + gramasTotais - partes.reduce((s, p) => s + p, 0),
  );
  return partes;
}

export async function lerTresMf(bytes: Bytes): Promise<LeituraTresMf> {
  const entradas = lerEntradasZip(bytes);

  const info = acharEntradaZip(entradas, "slice_info.config");
  const xml = info ? await textoDaEntradaZip(bytes, info) : "";
  const dados = parseSliceInfo(xml);
  const gcode = entradas.find((e) => /\.gcode$/i.test(e.nome));
  const fatiado = dados.tempoHoras !== null && dados.consumos.length > 0;

  const cores = [...xml.matchAll(/<filament\b[^>]*>/gi)]
    .filter((m) => Number(m[0].match(/\bused_g="([^"]*)"/i)?.[1] ?? 0) > 0)
    .map((m) => corInformada(m[0].match(/\bcolor="([^"]*)"/i)?.[1]));

  let partes: ParteImpressa[] = dados.consumos.map((c, i) => ({
    gramas: arredonda(c.gramas ?? 0),
    corHex: cores[i] ?? null,
    aposPausa: false,
    filamentoId: null,
  }));

  // Só abre o G-code (vários MB) quando o próprio fatiador diz que há pausa.
  const pausas = Number(
    xml.match(/key="pause_count"\s+value="(\d+)"/i)?.[1] ??
      (acharEntradaZip(entradas, "custom_gcode_per_layer.xml") ? 1 : 0),
  );
  if (partes.length === 1 && pausas > 0 && gcode) {
    const trechos = gramasEntrePausas(
      await textoDaEntradaZip(bytes, gcode),
      partes[0].gramas,
    );
    partes = trechos.map((gramas, i) => ({
      gramas,
      corHex: i === 0 ? partes[0].corHex : null,
      aposPausa: i > 0,
      filamentoId: null,
    }));
  }

  const png =
    acharEntradaZip(entradas, "metadata/plate_1.png") ??
    entradas.find((e) => /metadata\/(plate_\d+|thumbnail)\.png$/i.test(e.nome));
  const md5 = acharEntradaZip(entradas, ".gcode.md5");

  return {
    fatiado,
    dados,
    material: dados.consumos.find((c) => c.material)?.material ?? null,
    partes,
    miniatura: png ? await extrairEntradaZip(bytes, png) : null,
    hash:
      fatiado && md5
        ? (await textoDaEntradaZip(bytes, md5)).trim().toLowerCase() || null
        : null,
  };
}

/** Lê o JSON gravado em `Arquivo.partes`. Dado estranho vira lista vazia. */
export function lerPartes(json: string): ParteImpressa[] {
  try {
    const lista: unknown = JSON.parse(json);
    if (!Array.isArray(lista)) return [];
    return lista.flatMap((p) =>
      p && typeof p === "object" && Number(p.gramas) > 0
        ? [
            {
              gramas: Number(p.gramas),
              corHex: hexValido(p.corHex),
              aposPausa: p.aposPausa === true,
              filamentoId: typeof p.filamentoId === "string" ? p.filamentoId : null,
            },
          ]
        : [],
    );
  } catch {
    return [];
  }
}

/**
 * O que saiu do rolo quando a impressão parou no meio. As partes são gastas em
 * ORDEM: uma falha em 50% de uma peça bege com relevo verde no topo não gastou
 * verde nenhum.
 */
export function gastoAte(partes: ParteImpressa[], fracao: number): ParteImpressa[] {
  const f = Math.min(1, Math.max(0, fracao));
  // Com AMS as cores se alternam a cada camada, então todas gastam juntas.
  if (!partes.some((p) => p.aposPausa)) {
    return partes.map((p) => ({ ...p, gramas: arredonda(p.gramas * f) }));
  }
  let resta = partes.reduce((s, p) => s + p.gramas, 0) * f;
  return partes.map((p) => {
    const gasto = Math.min(p.gramas, resta);
    resta -= gasto;
    return { ...p, gramas: arredonda(gasto) };
  });
}
