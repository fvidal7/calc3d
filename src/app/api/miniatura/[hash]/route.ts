import { prisma } from "@/lib/db";

/** A imagem da placa. O endereço é o hash do conteúdo, então nunca muda. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ hash: string }> },
) {
  const { hash } = await params;
  const miniatura = await prisma.miniatura.findUnique({ where: { hash } });
  if (!miniatura) return new Response("Não encontrada", { status: 404 });

  return new Response(miniatura.png, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
