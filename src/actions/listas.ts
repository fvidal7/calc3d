"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { enfileirar } from "@/lib/confirmar";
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

/** Criar sem sair da tela em que se está escolhendo a lista. */
export async function novaLista(nome: string): Promise<{ id?: string; erro?: string }> {
  const limpo = nome.trim();
  if (!limpo) return { erro: "Dê um nome para a lista." };
  const lista = await prisma.lista.create({ data: { nome: limpo } });
  revalidatePath("/", "layout");
  return { id: lista.id };
}

/** Peças que já saíram da impressora entram na lista como feitas. Null tira. */
export async function porNaLista(
  impressaoIds: string[],
  listaId: string | null,
): Promise<ActionState> {
  if (listaId && !(await prisma.lista.findUnique({ where: { id: listaId } }))) {
    return { erro: "Esta lista não existe mais." };
  }
  await prisma.impressao.updateMany({
    where: { id: { in: impressaoIds } },
    data: { listaId },
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** O que foi marcado no seletor da lista: os dois tipos de uma vez, ou nenhum. */
export async function adicionarNaLista(
  listaId: string,
  escolha: { impressoes: string[]; arquivos: string[] },
): Promise<ActionState> {
  try {
    const agora = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.impressao.updateMany({
        where: { id: { in: escolha.impressoes } },
        data: { listaId },
      });
      for (const id of escolha.arquivos) await enfileirar(tx, id, listaId, agora);
    });
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não foi possível pôr na lista." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Para qual lista vai o que ainda espera resposta no Início. */
export async function listaDoTrabalho(
  trabalhoId: string,
  listaId: string,
): Promise<ActionState> {
  await prisma.trabalho.update({ where: { id: trabalhoId }, data: { listaId } });
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Um projeto antigo que era só um agrupamento vira lista. O projeto continua onde
 * está: ele pode ter peças compradas, mão de obra e preço, que a lista não tem.
 */
export async function projetoParaLista(projetoId: string): Promise<ActionState> {
  const projeto = await prisma.projeto.findUnique({ where: { id: projetoId } });
  if (!projeto) return { erro: "Projeto não encontrado." };
  const lista = await prisma.$transaction(async (tx) => {
    const nova = await tx.lista.create({
      data: { nome: projeto.nome, nota: projeto.descricao },
    });
    await tx.impressao.updateMany({
      where: { projetoId, listaId: null },
      data: { listaId: nova.id },
    });
    return nova;
  });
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
