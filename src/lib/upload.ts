/**
 * Fotos das peças impressas.
 *
 * Os arquivos vão para `public/uploads` e o banco guarda só o caminho público
 * (`/uploads/xxx.jpg`). Como todo o resto do sistema, isso é local: nada sobe
 * para lugar nenhum, e o backup da pasta é copiá-la junto com o `dev.db`.
 */

import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { EXTENSAO_POR_TIPO, TAMANHO_MAX_MB } from "./fotos";

const PASTA = path.join(process.cwd(), "public", "uploads");

const NOME_VALIDO = /^\/uploads\/([\w-]+\.(?:jpg|png|webp|gif))$/;

export async function salvarFoto(arquivo: File): Promise<string> {
  const extensao = EXTENSAO_POR_TIPO[arquivo.type];
  if (!extensao) {
    throw new Error("Formato não suportado — envie JPG, PNG, WebP ou GIF.");
  }
  if (arquivo.size > TAMANHO_MAX_MB * 1024 * 1024) {
    throw new Error(
      `A imagem tem ${(arquivo.size / 1024 / 1024).toFixed(1)} MB e o limite é ${TAMANHO_MAX_MB} MB.`,
    );
  }

  await mkdir(PASTA, { recursive: true });
  const nome = `${randomUUID()}.${extensao}`;
  await writeFile(
    path.join(PASTA, nome),
    Buffer.from(await arquivo.arrayBuffer()),
  );

  return `/uploads/${nome}`;
}

/**
 * Apaga o arquivo de uma foto trocada ou de um registro excluído — sem isso a
 * pasta vira um depósito de imagens que nenhuma tela mostra mais.
 * Caminho fora do padrão é ignorado em silêncio, nunca seguido.
 */
export async function apagarFoto(caminho: string | null | undefined) {
  const nome = caminho ? NOME_VALIDO.exec(caminho)?.[1] : null;
  if (!nome) return;
  await unlink(path.join(PASTA, nome)).catch(() => {});
}
