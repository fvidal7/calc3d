"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import type { ActionState } from "@/lib/actionState";

export async function criarLista(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) return { erro: "Dê um nome para a lista." };
  const lista = await prisma.lista.create({ data: { nome } });
  revalidatePath("/", "layout");
  redirect(`/listas/${lista.id}`);
}

export async function salvarLista(
  id: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) return { erro: "Dê um nome para a lista." };
  await prisma.lista.update({
    where: { id },
    data: { nome, nota: String(formData.get("nota") ?? "").trim() || null },
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function arquivarLista(id: string): Promise<ActionState> {
  const lista = await prisma.lista.findUnique({ where: { id } });
  if (!lista) return { erro: "Lista não encontrada." };
  await prisma.lista.update({ where: { id }, data: { arquivada: !lista.arquivada } });
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Apaga a lista e tira da fila o que ela ainda pedia. O que já foi impresso
 * continua no histórico, que não depende dela.
 */
export async function excluirLista(id: string): Promise<ActionState> {
  await prisma.$transaction([
    prisma.trabalho.updateMany({
      where: { listaId: id, estado: "fila" },
      data: { estado: "dispensado", estadoAnterior: "fila", resolvidoEm: new Date() },
    }),
    prisma.lista.delete({ where: { id } }),
  ]);
  revalidatePath("/", "layout");
  redirect("/listas");
}
