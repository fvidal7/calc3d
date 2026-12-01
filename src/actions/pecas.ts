"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { CATEGORIAS_PECA } from "@/lib/custo";
import { parseCents, parseDataLocal, parseDecimal } from "@/lib/money";
import type { ActionState } from "@/lib/actionState";

const CATEGORIAS = CATEGORIAS_PECA.map((c) => c.valor) as readonly string[];

export async function criarPeca(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) return { erro: "Dê um nome para a peça (ex.: parafuso M3x8)." };

  const categoriaBruta = String(formData.get("categoria") ?? "outro");
  const categoria = CATEGORIAS.includes(categoriaBruta) ? categoriaBruta : "outro";

  const qtdComprada = Math.floor(parseDecimal(formData.get("qtdComprada")));
  if (qtdComprada <= 0) {
    return { erro: "Informe quantas unidades vieram no lote." };
  }

  const precoTotalCents = parseCents(formData.get("precoTotal"));
  if (precoTotalCents <= 0) return { erro: "Informe quanto você pagou no lote." };

  // Vazio = lote intacto.
  const restanteInformado = parseDecimal(formData.get("qtdRestante"));
  const qtdRestante =
    restanteInformado > 0
      ? Math.min(Math.floor(restanteInformado), qtdComprada)
      : qtdComprada;

  await prisma.pecaComprada.create({
    data: {
      nome,
      categoria,
      qtdComprada,
      qtdRestante,
      precoTotalCents,
      freteCents: parseCents(formData.get("frete")),
      dataCompra: parseDataLocal(formData.get("dataCompra")),
      fornecedor: String(formData.get("fornecedor") ?? "").trim() || null,
      url: String(formData.get("url") ?? "").trim() || null,
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Correção manual do saldo (contou a caixinha e não bateu). */
export async function ajustarEstoquePeca(
  id: string,
  novaQtd: number,
): Promise<ActionState> {
  const peca = await prisma.pecaComprada.findUnique({ where: { id } });
  if (!peca) return { erro: "Peça não encontrada." };

  await prisma.pecaComprada.update({
    where: { id },
    data: {
      qtdRestante: Math.max(0, Math.min(Math.floor(novaQtd), peca.qtdComprada)),
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function arquivarPeca(id: string): Promise<ActionState> {
  const peca = await prisma.pecaComprada.findUnique({ where: { id } });
  if (!peca) return { erro: "Peça não encontrada." };

  await prisma.pecaComprada.update({
    where: { id },
    data: { arquivada: !peca.arquivada },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function excluirPeca(id: string): Promise<ActionState> {
  const usos = await prisma.projetoPeca.count({ where: { pecaCompradaId: id } });
  if (usos > 0) {
    return {
      erro: `Esta peça é usada em ${usos} projeto(s). Arquive-a em vez de excluir, para preservar o custo já lançado.`,
    };
  }

  await prisma.pecaComprada.delete({ where: { id } });
  revalidatePath("/", "layout");
  return { ok: true };
}
