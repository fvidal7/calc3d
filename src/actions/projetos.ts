"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { custoUnitarioPeca, STATUS_PROJETO } from "@/lib/custo";
import { parseDataLocal, parseDecimal } from "@/lib/money";
import { apagarFoto } from "@/lib/upload";
import type { ActionState } from "@/lib/actionState";

export async function criarProjeto(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) return { erro: "Dê um nome para o projeto." };

  await prisma.projeto.create({
    data: {
      nome,
      descricao: String(formData.get("descricao") ?? "").trim() || null,
      dataInicio: parseDataLocal(formData.get("dataInicio")),
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Edita os campos do cabeçalho: nome, descrição, mão de obra, status.
 * O preço de venda NÃO passa por aqui — ele é do painel de precificação, para
 * não haver dois formulários gravando o mesmo campo com regras diferentes.
 */
export async function salvarProjeto(
  id: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) return { erro: "Dê um nome para o projeto." };

  const statusBruto = String(formData.get("status") ?? "em_andamento");
  const status = (STATUS_PROJETO as readonly string[]).includes(statusBruto)
    ? statusBruto
    : "em_andamento";

  const atual = await prisma.projeto.findUnique({ where: { id } });
  if (!atual) return { erro: "Projeto não encontrado." };

  await prisma.projeto.update({
    where: { id },
    data: {
      nome,
      descricao: String(formData.get("descricao") ?? "").trim() || null,
      status,
      horasMaoObra: Math.max(0, parseDecimal(formData.get("horasMaoObra"))),
      // Concluir carimba a data de fim; reabrir limpa.
      dataFim:
        status === "concluido" ? (atual.dataFim ?? new Date()) : null,
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Grava (ou apaga) o preço de TABELA do projeto: por quanto uma unidade sai.
 * Vem do painel de precificação, que faz a conta com as taxas antes de chegar
 * num número.
 *
 * Não confundir com o preço da venda. Este campo é a intenção — o preço de
 * catálogo, que serve de sugestão na hora de registrar uma venda. O que de fato
 * saiu, e por quanto, fica em `VendaItem`, que aceita a mesma peça sair por um
 * preço no marketplace e outro na mão.
 */
export async function definirPrecoTabela(
  id: string,
  precoCents: number | null,
): Promise<ActionState> {
  if (precoCents !== null && (!Number.isFinite(precoCents) || precoCents <= 0)) {
    return { erro: "Informe um preço maior que zero." };
  }

  const projeto = await prisma.projeto.findUnique({ where: { id } });
  if (!projeto) return { erro: "Projeto não encontrado." };

  await prisma.projeto.update({
    where: { id },
    data: {
      precoTabelaCents: precoCents === null ? null : Math.round(precoCents),
    },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Apagar o projeto devolve as peças ao estoque e as impressões viram avulsas.
 * As vendas continuam: a linha do pedido perde o vínculo (`onDelete: SetNull`)
 * e segue no histórico com o nome e o custo que congelou.
 */
export async function excluirProjeto(id: string): Promise<ActionState> {
  let foto: string | null = null;

  try {
    await prisma.$transaction(async (tx) => {
      const projeto = await tx.projeto.findUnique({
        where: { id },
        include: { pecas: { include: { peca: true } } },
      });
      if (!projeto) throw new Error("Projeto não encontrado.");
      foto = projeto.foto;

      for (const uso of projeto.pecas) {
        await tx.pecaComprada.update({
          where: { id: uso.pecaCompradaId },
          data: {
            qtdRestante: Math.min(
              uso.peca.qtdComprada,
              uso.peca.qtdRestante + uso.quantidadeUsada,
            ),
          },
        });
      }

      // As linhas de ProjetoPeca caem por Cascade; as impressões perdem só o
      // vínculo (onDelete: SetNull) e mantêm o histórico de custo.
      await tx.projeto.delete({ where: { id } });
    });
  } catch (e) {
    return {
      erro: e instanceof Error ? e.message : "Não foi possível excluir o projeto.",
    };
  }

  await apagarFoto(foto);

  revalidatePath("/", "layout");
  // A tela de detalhe do projeto acabou de deixar de existir.
  redirect("/projetos");
}

/**
 * Lança uma peça comprada no projeto e baixa o estoque.
 * Repetir a mesma peça soma na linha existente, mantendo o custo unitário
 * congelado no primeiro lançamento — é o mesmo lote comprado.
 */
export async function adicionarPecaAoProjeto(
  projetoId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const pecaId = String(formData.get("pecaId") ?? "");
  if (!pecaId) return { erro: "Selecione a peça." };

  const quantidade = Math.floor(parseDecimal(formData.get("quantidade")));
  if (quantidade <= 0) return { erro: "Informe uma quantidade maior que zero." };

  let aviso: string | undefined;

  try {
    await prisma.$transaction(async (tx) => {
      const peca = await tx.pecaComprada.findUnique({ where: { id: pecaId } });
      if (!peca) throw new Error("Peça não encontrada.");

      const existente = await tx.projetoPeca.findUnique({
        where: { projetoId_pecaCompradaId: { projetoId, pecaCompradaId: pecaId } },
      });

      const custoUnitario =
        existente?.custoUnitarioSnap ??
        custoUnitarioPeca(peca.precoTotalCents, peca.freteCents, peca.qtdComprada);

      const novaQtd = (existente?.quantidadeUsada ?? 0) + quantidade;
      const custoCents = Math.round(novaQtd * custoUnitario * 100);

      if (existente) {
        await tx.projetoPeca.update({
          where: { id: existente.id },
          data: { quantidadeUsada: novaQtd, custoCents },
        });
      } else {
        await tx.projetoPeca.create({
          data: {
            projetoId,
            pecaCompradaId: pecaId,
            quantidadeUsada: novaQtd,
            custoUnitarioSnap: custoUnitario,
            custoCents,
          },
        });
      }

      // Mesma regra do filamento: o saldo não fica negativo, mas o gasto é
      // registrado e o usuário é avisado para conferir a contagem.
      if (quantidade > peca.qtdRestante) {
        aviso = `${peca.nome}: usadas ${quantidade} un., mas o estoque tinha ${peca.qtdRestante}. O saldo foi zerado — confira a contagem.`;
      }
      await tx.pecaComprada.update({
        where: { id: pecaId },
        data: { qtdRestante: Math.max(0, peca.qtdRestante - quantidade) },
      });
    });
  } catch (e) {
    return {
      erro: e instanceof Error ? e.message : "Não foi possível lançar a peça.",
    };
  }

  revalidatePath("/", "layout");
  return { ok: true, aviso };
}

/** Remover a peça do projeto devolve a quantidade ao estoque. */
export async function removerPecaDoProjeto(
  projetoPecaId: string,
): Promise<ActionState> {
  try {
    await prisma.$transaction(async (tx) => {
      const uso = await tx.projetoPeca.findUnique({
        where: { id: projetoPecaId },
        include: { peca: true },
      });
      if (!uso) throw new Error("Lançamento não encontrado.");

      await tx.pecaComprada.update({
        where: { id: uso.pecaCompradaId },
        data: {
          qtdRestante: Math.min(
            uso.peca.qtdComprada,
            uso.peca.qtdRestante + uso.quantidadeUsada,
          ),
        },
      });

      await tx.projetoPeca.delete({ where: { id: projetoPecaId } });
    });
  } catch (e) {
    return {
      erro: e instanceof Error ? e.message : "Não foi possível remover a peça.",
    };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Puxa uma impressão já registrada para dentro do projeto. */
export async function vincularImpressao(
  projetoId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const impressaoId = String(formData.get("impressaoId") ?? "");
  if (!impressaoId) return { erro: "Selecione a impressão." };

  await prisma.impressao.update({
    where: { id: impressaoId },
    data: { projetoId },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Atalho para vender uma impressão avulsa: cria o projeto com o nome dela, já
 * vinculado, e leva para o card de venda.
 *
 * Quem vende o que imprime não devia ter de criar um projeto vazio, voltar,
 * puxar a impressão e só então achar o formulário. Mas o projeto continua
 * existindo por baixo, e é de propósito: é ele que sabe somar impressão +
 * peças compradas + mão de obra, é dele que sai o custo por peça congelado na
 * venda e é nele que mora o estoque de acabados. Encurtar o caminho é uma
 * coisa; dar à venda um segundo dono do custo seria outra.
 *
 * Depois disso o projeto é um projeto normal: aceita mais impressões, peças e
 * o painel de preço. A impressão não é copiada nem alterada — ela só ganha o
 * vínculo, e `desvincularImpressao` desfaz.
 */
export async function venderImpressao(id: string): Promise<ActionState> {
  const impressao = await prisma.impressao.findUnique({ where: { id } });
  if (!impressao) return { erro: "Impressão não encontrada." };

  // Já tem projeto: o custo é dele, então o atalho só leva para lá.
  if (impressao.projetoId) {
    redirect(`/projetos/${impressao.projetoId}#vender`);
  }

  // Falha não produz peça: o projeto nasceria com estoque zero e custo por
  // peça zero, e a venda congelaria um custo que não existe.
  if (impressao.status === "falha") {
    return {
      erro: "Esta impressão falhou, então não há peça pronta para vender. Se ela faz parte de um objeto que deu certo, puxe-a para o projeto dele — o custo da falha entra no custo do objeto.",
    };
  }

  const projeto = await prisma.projeto.create({
    data: {
      nome: impressao.nome,
      dataInicio: impressao.data,
      // Veio do catálogo: o projeto nasce como produção daquele modelo, e a venda
      // já conta para ele.
      produtoId: impressao.produtoId,
      impressoes: { connect: { id } },
    },
  });

  revalidatePath("/", "layout");
  redirect(`/projetos/${projeto.id}#vender`);
}

/** Tira a impressão do projeto — ela continua existindo, só fica avulsa. */
export async function desvincularImpressao(id: string): Promise<ActionState> {
  await prisma.impressao.update({ where: { id }, data: { projetoId: null } });

  revalidatePath("/", "layout");
  return { ok: true };
}
