"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { parseCents, parseDataLocal, parseDecimal } from "@/lib/money";
import { hexValido } from "@/lib/rolos";
import type { ActionState } from "@/lib/actionState";

export async function criarFilamento(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const marca = String(formData.get("marca") ?? "").trim();
  const material = String(formData.get("material") ?? "").trim();
  const cor = String(formData.get("cor") ?? "").trim();

  if (!marca || !material || !cor) {
    return { erro: "Marca, material e cor são obrigatórios." };
  }

  const pesoLiquidoG = parseDecimal(formData.get("pesoLiquidoG"));
  if (pesoLiquidoG <= 0) {
    return { erro: "Informe o peso líquido do rolo (sem o carretel), em gramas." };
  }

  const precoPagoCents = parseCents(formData.get("precoPago"));
  if (precoPagoCents <= 0) return { erro: "Informe quanto você pagou no rolo." };

  // Se o usuário não disser quanto sobrou, assume rolo cheio.
  const restanteInformado = parseDecimal(formData.get("pesoRestanteG"));
  const pesoRestanteG =
    restanteInformado > 0 ? Math.min(restanteInformado, pesoLiquidoG) : pesoLiquidoG;

  const densidade = parseDecimal(formData.get("densidade"));

  await prisma.filamento.create({
    data: {
      marca,
      material,
      cor,
      corHex: hexValido(formData.get("corHex")),
      densidade: densidade > 0 ? densidade : null,
      pesoLiquidoG,
      pesoRestanteG,
      precoPagoCents,
      freteCents: parseCents(formData.get("frete")),
      dataCompra: parseDataLocal(formData.get("dataCompra")),
      fornecedor: String(formData.get("fornecedor") ?? "").trim() || null,
      url: String(formData.get("url") ?? "").trim() || null,
      status: pesoRestanteG > 0 ? "ativo" : "acabado",
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Correção manual do estoque (ex.: pesou o rolo na balança e não bateu). */
export async function ajustarEstoque(
  id: string,
  novoPesoG: number,
): Promise<ActionState> {
  const filamento = await prisma.filamento.findUnique({ where: { id } });
  if (!filamento) return { erro: "Filamento não encontrado." };

  const peso = Math.max(0, Math.min(novoPesoG, filamento.pesoLiquidoG));
  await prisma.filamento.update({
    where: { id },
    data: { pesoRestanteG: peso, status: peso > 0 ? "ativo" : "acabado" },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/** A cor de verdade do rolo: é por ela que ele casa com a cor do fatiador. */
export async function definirCor(id: string, hex: string): Promise<ActionState> {
  const corHex = hexValido(hex);
  if (!corHex) return { erro: "Cor inválida." };
  await prisma.filamento.update({ where: { id }, data: { corHex } });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function arquivarFilamento(id: string): Promise<ActionState> {
  const filamento = await prisma.filamento.findUnique({ where: { id } });
  if (!filamento) return { erro: "Filamento não encontrado." };

  await prisma.filamento.update({
    where: { id },
    data: {
      status:
        filamento.status === "arquivado"
          ? filamento.pesoRestanteG > 0
            ? "ativo"
            : "acabado"
          : "arquivado",
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function excluirFilamento(id: string): Promise<ActionState> {
  const usos = await prisma.impressaoFilamento.count({ where: { filamentoId: id } });
  if (usos > 0) {
    return {
      erro: `Este rolo aparece em ${usos} impressão(ões). Arquive-o em vez de excluir, para preservar o histórico de custos.`,
    };
  }

  await prisma.filamento.delete({ where: { id } });
  revalidatePath("/", "layout");
  return { ok: true };
}
