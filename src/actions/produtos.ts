"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { parseCents } from "@/lib/money";
import { apagarFoto } from "@/lib/upload";
import type { ActionState } from "@/lib/actionState";

export async function criarProduto(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) return { erro: "Dê um nome para o produto." };

  const precoCents = parseCents(formData.get("precoTabela"));

  await prisma.produto.create({
    data: {
      nome,
      descricao: String(formData.get("descricao") ?? "").trim() || null,
      // Preço em branco é o normal: quem ainda não decidiu quanto cobra usa o
      // painel de preço depois, que faz a conta com custo e taxas.
      precoTabelaCents: precoCents > 0 ? precoCents : null,
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Edita o cabeçalho do produto. O preço NÃO passa por aqui — ele é do painel de
 * precificação, mesma separação que o projeto já fazia: dois formulários
 * gravando o mesmo campo com regras diferentes acabam discordando.
 */
export async function salvarProduto(
  id: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) return { erro: "Dê um nome para o produto." };

  const atual = await prisma.produto.findUnique({ where: { id } });
  if (!atual) return { erro: "Produto não encontrado." };

  await prisma.produto.update({
    where: { id },
    data: {
      nome,
      descricao: String(formData.get("descricao") ?? "").trim() || null,
      ativo: formData.get("ativo") === "on",
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Grava (ou apaga) o preço de tabela do PRODUTO — o preço de catálogo, que a
 * partir da fase 6 vale para todas as ordens de produção dele.
 *
 * Não confundir com o preço da venda: este é a intenção, o que de fato saiu
 * está em `VendaItem.precoUnitarioCents`, com sua data e seu canal.
 */
export async function definirPrecoTabelaProduto(
  id: string,
  precoCents: number | null,
): Promise<ActionState> {
  if (precoCents !== null && (!Number.isFinite(precoCents) || precoCents <= 0)) {
    return { erro: "Informe um preço maior que zero." };
  }

  const produto = await prisma.produto.findUnique({ where: { id } });
  if (!produto) return { erro: "Produto não encontrado." };

  await prisma.produto.update({
    where: { id },
    data: {
      precoTabelaCents: precoCents === null ? null : Math.round(precoCents),
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Apagar o produto não apaga nada do que aconteceu: as ordens de produção
 * voltam a ser projetos soltos (com o custo intacto) e as linhas de venda
 * perdem o vínculo (`onDelete: SetNull`), seguindo no histórico com o nome e o
 * custo que congelaram.
 */
export async function excluirProduto(id: string): Promise<ActionState> {
  const produto = await prisma.produto.findUnique({
    where: { id },
    select: { foto: true, origem: true },
  });
  if (!produto) return { erro: "Produto não encontrado." };
  if (produto.origem === "pasta") {
    return {
      erro: "Este modelo vem da pasta, então voltaria na próxima leitura. Desmarque \"À venda\" na ficha para tirá-lo da frente.",
    };
  }

  await prisma.produto.delete({ where: { id } });
  await apagarFoto(produto.foto);

  revalidatePath("/", "layout");
  // A tela de detalhe do produto acabou de deixar de existir.
  redirect("/produtos");
}

/* ------------------------------------------------------------------ *
 * Ordens de produção: ligar e desligar projetos do produto
 * ------------------------------------------------------------------ */

/** Puxa um projeto solto para dentro do produto: ele vira ordem de produção. */
export async function vincularProjetoAoProduto(
  produtoId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const projetoId = String(formData.get("projetoId") ?? "");
  if (!projetoId) return { erro: "Selecione o projeto." };

  await prisma.projeto.update({
    where: { id: projetoId },
    data: { produtoId },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Tira o projeto do produto — ele volta a ser um projeto solto, com o custo e
 * as vendas intactos. As linhas de venda já carimbadas com o produto continuam
 * apontando para ele: elas registram o que foi vendido, não o que o projeto é
 * hoje.
 */
export async function desvincularProjeto(
  projetoId: string,
): Promise<ActionState> {
  await prisma.projeto.update({
    where: { id: projetoId },
    data: { produtoId: null },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * O botão "virar produto" da tela do projeto: cria o item de catálogo com o
 * nome, a descrição e o preço de tabela que o projeto já tinha, e liga o
 * projeto nele como primeira ordem de produção.
 *
 * É este atalho que faz a migração da fase 6 não precisar mexer em nada: o
 * catálogo nasce vazio e vai sendo montado a partir do que já existe, um clique
 * por produto, em vez de a migration inventar um produto por lote e deixar três
 * "vaso espiral" para juntar à mão depois.
 *
 * A foto não é copiada de propósito: o projeto fotografa o lote que saiu da
 * mesa, o produto fotografa o que se anuncia. Copiar deixaria a foto de um lote
 * específico posando de foto de catálogo.
 */
export async function criarProdutoDoProjeto(
  projetoId: string,
): Promise<ActionState> {
  const projeto = await prisma.projeto.findUnique({ where: { id: projetoId } });
  if (!projeto) return { erro: "Projeto não encontrado." };
  if (projeto.produtoId) {
    return { erro: "Este projeto já é ordem de produção de um produto." };
  }

  const produto = await prisma.produto.create({
    data: {
      nome: projeto.nome,
      descricao: projeto.descricao,
      precoTabelaCents: projeto.precoTabelaCents,
      projetos: { connect: { id: projetoId } },
    },
  });

  revalidatePath("/", "layout");
  redirect(`/produtos/${produto.id}`);
}

/**
 * Junta num produto só todos os projetos soltos que têm exatamente este nome —
 * o caso dos três lotes do mesmo vaso, impressos em meses diferentes.
 *
 * É a sugestão que a tela de catálogo faz: sem ela, montar o catálogo de quem
 * já usa o sistema há meses seria abrir projeto por projeto. O preço de tabela
 * herdado é o do lote mais recente que tinha um, porque é a última decisão de
 * preço que a pessoa tomou.
 */
export async function agruparProjetosEmProduto(
  nome: string,
): Promise<ActionState> {
  const projetos = await prisma.projeto.findMany({
    where: { nome, produtoId: null },
    orderBy: { criadoEm: "desc" },
  });

  if (projetos.length === 0) {
    return { erro: "Nenhum projeto solto com este nome." };
  }

  const comPreco = projetos.find((p) => p.precoTabelaCents !== null);

  const produto = await prisma.produto.create({
    data: {
      nome,
      descricao: projetos.find((p) => p.descricao)?.descricao ?? null,
      precoTabelaCents: comPreco?.precoTabelaCents ?? null,
      projetos: { connect: projetos.map((p) => ({ id: p.id })) },
    },
  });

  revalidatePath("/", "layout");
  redirect(`/produtos/${produto.id}`);
}
