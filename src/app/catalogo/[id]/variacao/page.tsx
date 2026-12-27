import Link from "next/link";
import { notFound } from "next/navigation";
import { Variacoes } from "@/components/Variacoes";
import { VariacaoForm } from "@/components/VariacaoForm";
import { prisma } from "@/lib/db";
import { acharOpenScad } from "@/lib/openscad";
import { conferirValores, type Valores } from "@/lib/scad";
import { getVariacoes, lerFonte } from "@/lib/variacoes";

export const dynamic = "force-dynamic";

export default async function VariacaoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ de?: string }>;
}) {
  const { id } = await params;
  const { de } = await searchParams;
  const modelo = await prisma.produto.findUnique({
    where: { id },
    select: { id: true, nome: true, fonte: true },
  });
  if (!modelo?.fonte) notFound();

  const [fonte, variacoes, openscad] = await Promise.all([
    lerFonte(modelo.fonte),
    getVariacoes(id),
    acharOpenScad(),
  ]);

  const base = variacoes.find((v) => v.id === de);

  return (
    <>
      <Link href={`/catalogo/${id}`} className="text-sm text-zinc-400 hover:text-zinc-100">
        ← {modelo.nome}
      </Link>
      <h1 className="mt-4 text-2xl font-semibold text-zinc-50">Criar variação</h1>

      {!fonte ? (
        <p className="mt-4 text-sm text-amber-400">
          Não achei src/{modelo.fonte}.scad na pasta dos modelos.
        </p>
      ) : !openscad ? (
        <p className="mt-4 text-sm text-amber-400">
          Não achei o OpenSCAD em Arquivos de Programas. É ele que desenha a peça.
        </p>
      ) : (
        <VariacaoForm
          // Outra base é outro formulário, começando dos valores dela.
          key={base?.id ?? "nova"}
          modeloId={id}
          fonte={modelo.fonte}
          parametros={fonte.parametros}
          inicial={base ? soOsValidos(fonte.parametros, base.valores) : {}}
          nomeInicial={base?.nome ?? ""}
        />
      )}

      <Variacoes modeloId={id} variacoes={variacoes} />
    </>
  );
}

/** O modelo pode ter mudado desde então: o que não serve mais volta ao padrão. */
function soOsValidos(
  parametros: Parameters<typeof conferirValores>[0],
  valores: Valores,
): Valores {
  return Object.fromEntries(
    Object.entries(valores).filter(
      ([nome, valor]) => !("erro" in conferirValores(parametros, { [nome]: valor })),
    ),
  );
}
