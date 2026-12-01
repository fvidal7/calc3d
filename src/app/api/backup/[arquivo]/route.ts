import { readFile } from "node:fs/promises";
import { caminhoDoBackup } from "@/lib/backup";

/** Baixa uma cópia do banco pelo navegador (para levar para outra máquina). */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ arquivo: string }> },
) {
  const { arquivo } = await params;

  // caminhoDoBackup só aceita o padrão calc3d-<data>-<hora>.db: um nome
  // arbitrário vindo da URL não pode virar leitura de arquivo do disco.
  const caminho = caminhoDoBackup(arquivo);
  if (!caminho) return new Response("Arquivo inválido.", { status: 400 });

  let conteudo: Buffer;
  try {
    conteudo = await readFile(caminho);
  } catch {
    return new Response("Backup não encontrado.", { status: 404 });
  }

  return new Response(new Uint8Array(conteudo), {
    headers: {
      "Content-Type": "application/vnd.sqlite3",
      "Content-Disposition": `attachment; filename="${arquivo}"`,
      "Content-Length": String(conteudo.byteLength),
    },
  });
}
