"use server";

import { rm } from "node:fs/promises";
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/actionState";
import { abrirNoBambuStudio } from "@/lib/bambu";
import { prisma } from "@/lib/db";
import { dentroDaPasta } from "@/lib/pasta";
import type { Valores } from "@/lib/scad";
import { criarVariacao, pararVariacao } from "@/lib/variacoes";

/** Começa a gerar e volta na hora: a conta leva de segundos a minutos. */
export async function gerarVariacao(
  modeloId: string,
  valores: Valores,
  nome: string,
  abrir: boolean,
): Promise<ActionState> {
  const r = await criarVariacao(modeloId, valores, String(nome), abrir === true);
  if ("erro" in r) return r;
  revalidatePath("/catalogo", "layout");
  return { ok: true };
}

export async function cancelarVariacao(id: string): Promise<ActionState> {
  await pararVariacao(id);
  revalidatePath("/catalogo", "layout");
  return { ok: true };
}

export async function abrirVariacao(id: string): Promise<ActionState> {
  const v = await prisma.variacao.findUnique({ where: { id } });
  const caminho = v?.estado === "pronta" ? await dentroDaPasta(v.arquivo) : null;
  return caminho ? abrirNoBambuStudio(caminho) : { erro: "O arquivo não está mais aqui." };
}

/**
 * Apaga só o STL, que dá para gerar de novo com os mesmos valores. O 3MF fatiado
 * ao lado dele é trabalho da pessoa e pode ter impressão no histórico: fica.
 */
export async function excluirVariacao(id: string): Promise<ActionState> {
  await pararVariacao(id);
  const v = await prisma.variacao.findUnique({ where: { id } });
  if (!v) return { ok: true };
  const caminho = await dentroDaPasta(v.arquivo);
  await prisma.variacao.delete({ where: { id } });
  if (caminho) await rm(caminho, { force: true });
  revalidatePath("/catalogo", "layout");
  return { ok: true };
}
