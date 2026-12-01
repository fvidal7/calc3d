"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { apagarFoto, salvarFoto } from "@/lib/upload";
import type { ActionState } from "@/lib/actionState";

/**
 * Quem pode ter foto. Impressão = a peça que saiu da mesa; projeto = o lote
 * pronto; produto = o que se anuncia.
 *
 * São três fotos e não uma herdada da outra de propósito: a do lote registra o
 * que aquele lote virou (inclusive quando saiu torto), a do produto é a do
 * catálogo.
 */
export type AlvoFoto = "impressao" | "projeto" | "produto";

/** Grava o novo caminho e devolve o que estava lá antes, para apagar o arquivo. */
async function trocarFoto(
  alvo: AlvoFoto,
  id: string,
  foto: string | null,
): Promise<string | null> {
  if (alvo === "impressao") {
    const atual = await prisma.impressao.findUnique({
      where: { id },
      select: { foto: true },
    });
    if (!atual) throw new Error("Impressão não encontrada.");
    await prisma.impressao.update({ where: { id }, data: { foto } });
    return atual.foto;
  }

  if (alvo === "produto") {
    const atual = await prisma.produto.findUnique({
      where: { id },
      select: { foto: true },
    });
    if (!atual) throw new Error("Produto não encontrado.");
    await prisma.produto.update({ where: { id }, data: { foto } });
    return atual.foto;
  }

  const atual = await prisma.projeto.findUnique({
    where: { id },
    select: { foto: true },
  });
  if (!atual) throw new Error("Projeto não encontrado.");
  await prisma.projeto.update({ where: { id }, data: { foto } });
  return atual.foto;
}

export async function enviarFoto(
  alvo: AlvoFoto,
  id: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const arquivo = formData.get("foto");
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { erro: "Escolha uma imagem." };
  }

  let caminho: string | null = null;
  try {
    caminho = await salvarFoto(arquivo);
    const anterior = await trocarFoto(alvo, id, caminho);
    await apagarFoto(anterior);
  } catch (e) {
    // Se o banco recusou, o arquivo recém-gravado não pode ficar órfão no disco.
    if (caminho) await apagarFoto(caminho);
    return {
      erro: e instanceof Error ? e.message : "Não foi possível salvar a foto.",
    };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removerFoto(
  alvo: AlvoFoto,
  id: string,
): Promise<ActionState> {
  try {
    const anterior = await trocarFoto(alvo, id, null);
    await apagarFoto(anterior);
  } catch (e) {
    return {
      erro: e instanceof Error ? e.message : "Não foi possível remover a foto.",
    };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
