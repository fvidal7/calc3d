/**
 * Transformar um arquivo da fila em impressão registrada.
 *
 * Separado das server actions para o teste poder rodar contra um banco de
 * verdade sem o Next no meio.
 */

import type { Prisma } from "@/generated/prisma/client";
import { nomeLegivel } from "./nomes";
import { dataDaImpressao } from "./fila";
import { registrarImpressao } from "./registro";
import { gastoAte, lerPartes } from "./tresmf";

type Tx = Prisma.TransactionClient;

export type Resposta = {
  resultado: "sucesso" | "falha";
  /** Um rolo por parte, na ordem de `Arquivo.partes`. */
  rolos: string[];
  /** Falha: de 0 a 1, em que altura da impressão ela parou. */
  fracao?: number;
  /** Falha: continua na fila para tentar de novo. */
  refazer?: boolean;
  /** Recuperação: não mexe no peso dos rolos. */
  baixarEstoque?: boolean;
};

/** A última usada; com uma impressora só, é sempre ela. */
async function impressoraPadrao(tx: Tx): Promise<string> {
  const ultima = await tx.impressao.findFirst({
    where: { impressora: { ativa: true } },
    orderBy: { data: "desc" },
    select: { impressoraId: true },
  });
  if (ultima) return ultima.impressoraId;
  const primeira = await tx.impressora.findFirst({
    where: { ativa: true },
    orderBy: { nome: "asc" },
  });
  if (!primeira) throw new Error("Cadastre uma impressora antes de registrar.");
  return primeira.id;
}

export async function confirmarTrabalho(tx: Tx, id: string, r: Resposta) {
  const trabalho = await tx.trabalho.findUnique({
    where: { id },
    include: { arquivo: true },
  });
  if (!trabalho) throw new Error("Este item não existe mais.");
  // Dois cliques, ou duas abas abertas: o segundo não registra de novo.
  if (trabalho.estado !== "novo" && trabalho.estado !== "fila") {
    throw new Error("Este item já foi respondido.");
  }

  const { arquivo } = trabalho;
  const partes = lerPartes(arquivo.partes);
  if (!arquivo.fatiado || partes.length === 0) {
    throw new Error("Este arquivo ainda não foi fatiado, então não tem tempo nem gramas.");
  }
  if (r.rolos.length !== partes.length || r.rolos.some((x) => !x)) {
    throw new Error("Escolha o rolo de cada cor.");
  }

  const falhou = r.resultado === "falha";
  const fracao = falhou ? Math.min(1, Math.max(0.01, r.fracao ?? 1)) : 1;
  const gasto = gastoAte(partes, fracao);

  const { impressao, avisos } = await registrarImpressao(
    tx,
    {
      nome: nomeLegivel(arquivo.nome),
      data: dataDaImpressao(trabalho.estado, arquivo.modificadoEm),
      impressoraId: await impressoraPadrao(tx),
      projetoId: null,
      listaId: trabalho.listaId,
      tempoHoras: arquivo.tempoHoras * fracao,
      qtdPecas: 1,
      status: r.resultado,
      custoExtraCents: 0,
      observacoes:
        falhou && fracao < 1 ? `Parou em ${Math.round(fracao * 100)}%` : null,
      consumos: gasto.map((p, i) => ({ filamentoId: r.rolos[i], gramas: p.gramas })),
    },
    {
      produtoId: arquivo.produtoId,
      arquivoId: arquivo.id,
      miniatura: arquivo.miniatura,
      baixarEstoque: r.baixarEstoque,
    },
  );

  // Da próxima vez este arquivo já vem com os rolos certos.
  await tx.arquivo.update({
    where: { id: arquivo.id },
    data: {
      partes: JSON.stringify(partes.map((p, i) => ({ ...p, filamentoId: r.rolos[i] }))),
    },
  });

  const volta = falhou && r.refazer === true;
  await tx.trabalho.update({
    where: { id },
    data: {
      estado: volta ? "fila" : "feito",
      estadoAnterior: trabalho.estado,
      // Mesmo de volta à fila o item aponta para a tentativa, para "Desfazer"
      // saber de onde ele veio.
      impressaoId: impressao.id,
      resolvidoEm: volta ? null : new Date(),
    },
  });

  return { impressao, avisos };
}

/**
 * Põe um arquivo na fila (e numa lista, se pedir). Se ele já está esperando
 * resposta ou já está na fila sem lista, aproveita o mesmo item em vez de criar
 * outro: a peça apareceria duas vezes para uma impressão só.
 */
export async function enfileirar(
  tx: Tx,
  arquivoId: string,
  listaId: string | null,
  /** A mesma para um grupo inteiro, que assim fica na ordem do nome. */
  em = new Date(),
) {
  const arquivo = await tx.arquivo.findUnique({ where: { id: arquivoId } });
  if (!arquivo) throw new Error("Arquivo não encontrado.");
  if (!arquivo.fatiado) {
    throw new Error(`${arquivo.nome} ainda não foi fatiado. Fatie e salve no Bambu Studio antes.`);
  }

  const abertos = await tx.trabalho.findMany({
    where: { arquivoId, estado: { in: ["novo", "fila"] } },
    orderBy: { criadoEm: "asc" },
  });
  if (abertos.some((t) => t.estado === "fila" && (!listaId || t.listaId === listaId))) {
    return;
  }

  const reaproveita = abertos.find((t) => t.listaId === null);
  if (reaproveita) {
    await tx.trabalho.update({
      where: { id: reaproveita.id },
      data: { estado: "fila", listaId, criadoEm: em },
    });
  } else {
    await tx.trabalho.create({ data: { arquivoId, listaId, estado: "fila", criadoEm: em } });
  }
}
