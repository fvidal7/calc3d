/**
 * Backup do banco.
 *
 * O banco inteiro é um arquivo só, então backup aqui é literalmente uma cópia —
 * mas feita com `VACUUM INTO`, não com `cp`. O SQLite roda em modo WAL: parte
 * das escritas recentes vive no `dev.db-wal`, e copiar só o `dev.db` produziria
 * um arquivo tecnicamente válido e silenciosamente desatualizado. O
 * `VACUUM INTO` grava um snapshot consistente e já compactado, sem precisar
 * parar o servidor.
 */

import { mkdir, readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { prisma } from "./db";

const PASTA = path.join(process.cwd(), "backups");

/** Quantas cópias ficam guardadas; as mais velhas caem fora. */
export const LIMITE_BACKUPS = 10;

/** Intervalo mínimo entre backups automáticos. */
const INTERVALO_HORAS = 24;

/** Só arquivos com este nome são tratados como backup — barra path traversal. */
const NOME_VALIDO = /^calc3d-\d{8}-\d{6}\.db$/;

export type Backup = {
  arquivo: string;
  bytes: number;
  em: Date;
};

function nomeParaAgora(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `calc3d-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}` +
    `-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.db`
  );
}

/**
 * Caminho absoluto de um backup, ou null se o nome não for de um backup nosso.
 * Toda leitura vinda da URL passa por aqui: sem isso, `../../.env` seria um
 * download válido.
 */
export function caminhoDoBackup(arquivo: string): string | null {
  if (!NOME_VALIDO.test(arquivo)) return null;
  return path.join(PASTA, arquivo);
}

export async function listarBackups(): Promise<Backup[]> {
  let nomes: string[];
  try {
    nomes = await readdir(PASTA);
  } catch {
    return []; // pasta ainda não existe
  }

  const backups = await Promise.all(
    nomes.filter((n) => NOME_VALIDO.test(n)).map(async (arquivo) => {
      const info = await stat(path.join(PASTA, arquivo));
      return { arquivo, bytes: info.size, em: info.mtime };
    }),
  );

  return backups.sort((a, b) => b.em.getTime() - a.em.getTime());
}

/** Apaga as cópias que passaram do limite, da mais velha para a mais nova. */
async function rotacionar(): Promise<void> {
  const backups = await listarBackups();
  for (const b of backups.slice(LIMITE_BACKUPS)) {
    await unlink(path.join(PASTA, b.arquivo)).catch(() => {});
  }
}

/**
 * Fila de uma posição: duas cópias nunca rodam ao mesmo tempo.
 *
 * Sem isso o painel se atropela. Ele dispara `backupAutomatico` a cada render,
 * e basta o servidor receber dois requests no mesmo segundo — o que acontece
 * toda vez que ele sobe, porque as conexões que chegaram durante o boot são
 * liberadas todas juntas — para as duas cópias escolherem o mesmo nome (o nome
 * tem resolução de segundo) e o SQLite recusar a segunda com "output file
 * already exists".
 */
let fila: Promise<unknown> = Promise.resolve();

function emFila<T>(tarefa: () => Promise<T>): Promise<T> {
  const resultado = fila.then(tarefa, tarefa);
  fila = resultado.catch(() => {}); // erro de um não trava a fila do próximo
  return resultado;
}

async function existe(caminho: string): Promise<boolean> {
  try {
    await stat(caminho);
    return true;
  } catch {
    return false;
  }
}

/**
 * Primeiro nome livre a partir de agora. Andar de segundo em segundo mantém o
 * formato que `NOME_VALIDO` exige — um sufixo tipo `-2` deixaria o arquivo
 * invisível para a lista, o download e o botão de excluir.
 */
async function nomeLivre(): Promise<{ arquivo: string; destino: string }> {
  const d = new Date();
  for (let i = 0; i < 60; i++) {
    const arquivo = nomeParaAgora(d);
    const destino = path.join(PASTA, arquivo);
    if (!(await existe(destino))) return { arquivo, destino };
    d.setSeconds(d.getSeconds() + 1);
  }
  throw new Error("Nenhum nome de backup livre no próximo minuto.");
}

async function copiar(): Promise<Backup> {
  await mkdir(PASTA, { recursive: true });

  const { arquivo, destino } = await nomeLivre();
  await prisma.$executeRawUnsafe("VACUUM INTO ?", destino);
  await rotacionar();

  const info = await stat(destino);
  return { arquivo, bytes: info.size, em: info.mtime };
}

/** Cópia sob demanda (botão nas Configurações): sempre gera um arquivo novo. */
export function fazerBackup(): Promise<Backup> {
  return emFila(copiar);
}

export async function excluirBackup(arquivo: string): Promise<void> {
  const caminho = caminhoDoBackup(arquivo);
  if (!caminho) throw new Error("Arquivo de backup inválido.");
  await unlink(caminho);
}

/**
 * Verificação disparada quando o painel abre: se o backup mais recente já
 * passou de um dia, tira outro. Falha aqui nunca derruba a tela — no pior caso
 * o usuário fica sem a cópia do dia, e o botão manual continua lá.
 */
async function passouDoIntervalo(): Promise<boolean> {
  const [ultimo] = await listarBackups();
  if (!ultimo) return true;
  return (Date.now() - ultimo.em.getTime()) / 3_600_000 >= INTERVALO_HORAS;
}

export async function backupAutomatico(ligado: boolean): Promise<void> {
  if (!ligado) return;

  try {
    if (!(await passouDoIntervalo())) return;

    await emFila(async () => {
      // Checa de novo já dentro da fila: quem entrou junto e esperou aqui
      // provavelmente está olhando para a cópia que o primeiro acabou de
      // fazer. Sem esta segunda olhada, cinco renders simultâneos do painel
      // renderiam cinco cópias idênticas do banco.
      if (await passouDoIntervalo()) await copiar();
    });
  } catch (e) {
    console.error("[calc3d] backup automático falhou:", e);
  }
}

export function formatTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
