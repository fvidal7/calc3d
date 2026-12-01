"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { parseCents, parseDecimal } from "@/lib/money";
import type { ActionState } from "@/lib/actionState";

export async function criarImpressora(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) return { erro: "Dê um nome para a impressora." };

  const potenciaMediaW = parseDecimal(formData.get("potenciaMediaW"));
  if (potenciaMediaW <= 0) {
    return { erro: "Informe o consumo médio em watts (o medido na tomada)." };
  }

  const valorCompraCents = parseCents(formData.get("valorCompra"));
  const vidaUtilHoras = parseDecimal(formData.get("vidaUtilHoras"));

  await prisma.impressora.create({
    data: {
      nome,
      modelo: String(formData.get("modelo") ?? "").trim() || null,
      potenciaMediaW,
      valorCompraCents: valorCompraCents > 0 ? valorCompraCents : null,
      vidaUtilHoras: vidaUtilHoras > 0 ? vidaUtilHoras : null,
      custoManutencaoHoraCents: parseCents(formData.get("custoManutencaoHora")),
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function alternarImpressora(id: string): Promise<ActionState> {
  const atual = await prisma.impressora.findUnique({ where: { id } });
  if (!atual) return { erro: "Impressora não encontrada." };

  await prisma.impressora.update({
    where: { id },
    data: { ativa: !atual.ativa },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function excluirImpressora(id: string): Promise<ActionState> {
  const usos = await prisma.impressao.count({ where: { impressoraId: id } });
  if (usos > 0) {
    return {
      erro: `Esta impressora tem ${usos} impressão(ões) no histórico. Desative-a em vez de excluir, para não apagar o histórico de custos.`,
    };
  }

  await prisma.impressora.delete({ where: { id } });
  revalidatePath("/", "layout");
  return { ok: true };
}
