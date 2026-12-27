"use server";

import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { levaDoArquivo, nomeLegivel } from "@/lib/nomes";
import { dentroDaPasta, imagensDaPasta } from "@/lib/pasta";
import type { ActionState } from "@/lib/actionState";

/** Valor do seletor que cria um modelo com o nome do arquivo. */
const NOVO = "novo";

/**
 * Liga um arquivo a um modelo. Os irmãos da mesma leva ("fila_1_...",
 * "fila_2_...") que ainda estão soltos vão junto, e o que já foi impresso deles
 * entra no histórico do modelo.
 */
export async function ligarModelo(
  arquivoId: string,
  alvo: string,
  soEste = false,
): Promise<ActionState> {
  const arquivo = await prisma.arquivo.findUnique({ where: { id: arquivoId } });
  if (!arquivo) return { erro: "Arquivo não encontrado." };

  const leva = levaDoArquivo(arquivo.nome);
  const irmaos = soEste
    ? []
    : (await prisma.arquivo.findMany({ where: { produtoId: null } })).filter(
        (a) => levaDoArquivo(a.nome) === leva,
      );
  const ids = [...new Set([arquivoId, ...irmaos.map((a) => a.id)])];

  if (alvo !== NOVO && !(await prisma.produto.findUnique({ where: { id: alvo } }))) {
    return { erro: "Modelo não encontrado." };
  }

  await prisma.$transaction(async (tx) => {
    const produtoId =
      alvo === NOVO
        ? (await tx.produto.create({ data: { nome: nomeLegivel(leva), origem: "arquivo" } }))
            .id
        : alvo;
    await tx.arquivo.updateMany({ where: { id: { in: ids } }, data: { produtoId } });
    await tx.impressao.updateMany({
      where: { arquivoId: { in: ids } },
      data: { produtoId },
    });
  });

  revalidatePath("/", "layout");
  return {
    ok: true,
    aviso: ids.length > 1 ? `${ids.length} arquivos ligados.` : undefined,
  };
}

export async function salvarModelo(
  id: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) return { erro: "Dê um nome para o modelo." };

  await prisma.produto.update({
    where: { id },
    data: {
      nome,
      categoria: String(formData.get("categoria") ?? "").trim() || null,
      descricao: String(formData.get("descricao") ?? "").trim() || null,
    },
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Esconde do catálogo (ou traz de volta). O histórico fica onde está. */
export async function alternarModelo(id: string): Promise<ActionState> {
  const p = await prisma.produto.findUnique({ where: { id }, select: { ativo: true } });
  if (!p) return { erro: "Modelo não encontrado." };
  await prisma.produto.update({ where: { id }, data: { ativo: !p.ativo } });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function escolherCapa(id: string, imagem: string): Promise<ActionState> {
  if (!imagensDaPasta().some((i) => i.nome === imagem)) {
    return { erro: "Essa imagem não está mais na pasta." };
  }
  await prisma.produto.update({ where: { id }, data: { capa: imagem } });
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Abre o arquivo no Bambu Studio, na mesma máquina em que o Calc3D roda. O
 * caminho sai do banco e é conferido contra a pasta: da tela só vem o id.
 */
export async function abrirNoBambu(arquivoId: string): Promise<ActionState> {
  const arquivo = await prisma.arquivo.findUnique({ where: { id: arquivoId } });
  if (!arquivo?.caminho) return { erro: "Este arquivo não está na pasta dos modelos." };

  const caminho = await dentroDaPasta(arquivo.caminho);
  if (!caminho || !(await stat(caminho).catch(() => null))) {
    return { erro: "O arquivo não está mais na pasta." };
  }

  const bambu = path.join(
    process.env.ProgramFiles ?? "C:\\Program Files",
    "Bambu Studio",
    "bambu-studio.exe",
  );
  const temBambu = await stat(/* turbopackIgnore: true */ bambu).catch(() => null);
  // Sem o Bambu no lugar de sempre, o Windows decide com o que abrir.
  const programa = temBambu ? bambu : "explorer.exe";

  return new Promise((resolve) => {
    const processo = spawn(programa, [caminho], { detached: true, stdio: "ignore" });
    processo.once("error", () => resolve({ erro: "Não consegui abrir o Bambu Studio." }));
    processo.once("spawn", () => {
      processo.unref();
      resolve({ ok: true });
    });
  });
}
