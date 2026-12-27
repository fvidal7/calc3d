import { readFile } from "node:fs/promises";
import { dentroDaPasta, imagensDaPasta, sincronizarPasta } from "@/lib/pasta";

const TIPOS: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

/**
 * Um render da pasta dos modelos. Só serve o que a leitura da pasta listou: o
 * nome que vem na URL nunca vira caminho sem passar por essa lista.
 *
 * A versão no endereço é a data do arquivo: renderizou de novo, muda a URL, e o
 * navegador não fica com a imagem velha.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ versao: string; nome: string }> },
) {
  const { nome } = await params;
  if (imagensDaPasta().length === 0) await sincronizarPasta();

  const imagem = imagensDaPasta().find((i) => i.nome === nome);
  const caminho = imagem ? await dentroDaPasta(`renders/${imagem.nome}`) : null;
  const bytes = caminho ? await readFile(caminho).catch(() => null) : null;
  if (!imagem || !bytes) return new Response("Não encontrada", { status: 404 });

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": TIPOS[imagem.nome.split(".").pop()!.toLowerCase()],
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
