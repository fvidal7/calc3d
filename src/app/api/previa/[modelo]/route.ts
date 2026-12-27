import { Cancelado, desenharPrevia, ErroOpenScad } from "@/lib/openscad";
import { prepararVariacao } from "@/lib/variacoes";

/**
 * Desenha a peça com os valores da tela. Quando a pessoa continua digitando, a
 * tela larga este pedido e o OpenSCAD é encerrado junto (`req.signal`).
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ modelo: string }> },
) {
  const { modelo } = await params;
  const corpo = await req.json().catch(() => null);
  const p = await prepararVariacao(modelo, corpo?.valores);
  if (!("caminho" in p)) return Response.json({ erro: p.erro }, { status: 422 });

  const giro = Number(corpo?.giro);
  try {
    const png = await desenharPrevia(
      p.caminho,
      p.valores,
      { giro: Number.isFinite(giro) ? giro % 360 : 25, deCima: corpo?.deCima === true },
      req.signal,
    );
    return new Response(png, {
      headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
    });
  } catch (e) {
    if (e instanceof Cancelado) return new Response(null, { status: 499 });
    if (e instanceof ErroOpenScad) return Response.json({ erro: e.message }, { status: 422 });
    throw e;
  }
}
