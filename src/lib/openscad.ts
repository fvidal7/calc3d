/**
 * Conversa com o OpenSCAD instalado na máquina: a prévia da tela e o STL final.
 *
 * Chama o `openscad.exe` e não o `openscad.com`. O .com é só uma casca que abre o
 * .exe: encerrar a casca deixaria a conta rodando sozinha até o fim.
 */

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { argumentos, type Valores } from "./scad";

const PREVIA_LIMITE_MS = 40_000;
/** Peça com muita curva passa de dez minutos nesta versão do OpenSCAD. */
const STL_LIMITE_MS = 45 * 60_000;

export type Vista = { giro: number; deCima: boolean };

export class ErroOpenScad extends Error {}
export class Cancelado extends Error {}

export async function acharOpenScad(): Promise<string | null> {
  const lugares = [
    process.env.OPENSCAD,
    path.join(
      /* turbopackIgnore: true */ process.env.ProgramFiles ?? "C:\\Program Files",
      "OpenSCAD",
      "openscad.exe",
    ),
    path.join(
      /* turbopackIgnore: true */ process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)",
      "OpenSCAD",
      "openscad.exe",
    ),
  ];
  for (const l of lugares) {
    if (l && (await stat(/* turbopackIgnore: true */ l).catch(() => null))?.isFile()) return l;
  }
  return null;
}

/**
 * O que deu errado, em palavras. O OpenSCAD sai com código 0 mesmo quando o
 * próprio modelo recusa a medida (assert), então quem manda é o texto.
 */
export function problemaNoLog(log: string): string | null {
  const recusa = log.match(/ERROR: Assertion .*? failed: "(.*?)" in file/s);
  if (recusa) return `O modelo não aceita esses valores: ${recusa[1]}.`;
  if (/ERROR: Assertion/.test(log)) return "O modelo não aceita esses valores.";
  if (/not a 3D object/i.test(log)) return "Isto é um desenho plano, não uma peça.";
  if (/top level object is empty/i.test(log)) return "Com esses valores não sobra nenhuma peça.";
  const erro = log.match(/^ERROR: (.*)$/m);
  return erro ? `O OpenSCAD parou: ${erro[1].slice(0, 200)}` : null;
}

type Limites = { limiteMs: number; sinal?: AbortSignal };

async function rodar(args: string[], limites: Limites): Promise<string> {
  const exe = await acharOpenScad();
  if (!exe) throw new ErroOpenScad("Não achei o OpenSCAD em Arquivos de Programas.");
  if (limites.sinal?.aborted) throw new Cancelado();
  return executar(exe, args, limites);
}

function executar(exe: string, args: string[], { limiteMs, sinal }: Limites): Promise<string> {
  return new Promise((resolve, reject) => {
    // Sem baixar a prioridade: em processador com núcleos rápidos e econômicos, o
    // Windows manda a conta para os econômicos e ela leva o dobro.
    const processo = spawn(/* turbopackIgnore: true */ exe, args, {
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let log = "";
    let estourou = false;
    const parar = () => processo.kill();
    const relogio = setTimeout(() => {
      estourou = true;
      parar();
    }, limiteMs);
    sinal?.addEventListener("abort", parar, { once: true });
    const soltar = () => {
      clearTimeout(relogio);
      sinal?.removeEventListener("abort", parar);
    };

    processo.stderr.setEncoding("utf8").on("data", (t: string) => {
      log = (log + t).slice(-20_000);
    });
    processo.once("error", () => {
      soltar();
      reject(new ErroOpenScad("Não consegui abrir o OpenSCAD."));
    });
    processo.once("close", (codigo) => {
      soltar();
      if (sinal?.aborted) return reject(new Cancelado());
      if (estourou) return reject(new ErroOpenScad("Demorou demais e foi interrompido."));
      const problema = problemaNoLog(log);
      if (problema) return reject(new ErroOpenScad(problema));
      if (codigo !== 0) return reject(new ErroOpenScad("O OpenSCAD parou sem dizer por quê."));
      resolve(log);
    });
  });
}

/** Imagem rápida, com as curvas simplificadas. Só para olhar. */
export async function desenharPrevia(
  scad: string,
  valores: Valores,
  vista: Vista,
  sinal?: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  const saida = path.join(/* turbopackIgnore: true */ tmpdir(), `calc3d-previa-${randomUUID()}.png`);
  try {
    const log = await rodar(
      [
        "-o",
        saida,
        "--imgsize=960,720",
        `--camera=0,0,0,${vista.deCima ? 0 : 60},0,${vista.giro},500`,
        "--autocenter",
        "--viewall",
        "--colorscheme=Tomorrow",
        // Com as curvas finas do modelo, os mais pesados passam de um minuto.
        "-D",
        "$fn=24",
        ...argumentos(valores),
        scad,
      ],
      { limiteMs: PREVIA_LIMITE_MS, sinal },
    );
    // Na imagem, peça vazia não é erro para o OpenSCAD: sai um quadro em branco.
    if (/Geometries in cache: 0\b/.test(log) && /CGAL Polyhedrons in cache: 0\b/.test(log)) {
      throw new ErroOpenScad("Com esses valores não sobra nenhuma peça.");
    }
    return new Uint8Array(await readFile(/* turbopackIgnore: true */ saida));
  } finally {
    await rm(saida, { force: true });
  }
}

export async function exportarStl(
  scad: string,
  valores: Valores,
  saida: string,
  sinal?: AbortSignal,
): Promise<void> {
  await rodar(["-o", saida, "--export-format", "binstl", ...argumentos(valores), scad], {
    limiteMs: STL_LIMITE_MS,
    sinal,
  });
}
