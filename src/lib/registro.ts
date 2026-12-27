/**
 * Gravar, corrigir e desfazer uma impressão.
 *
 * Um lugar só para as três coisas porque elas mexem no mesmo par (snapshot de
 * custo + saldo do rolo) e precisam se anular exatamente. O formulário manual, a
 * confirmação em um clique e a recuperação em lote passam todos por aqui.
 *
 * Tudo recebe a transação de quem chama: quem confirma um trabalho precisa que
 * ele e a impressão mudem juntos ou não mudem.
 */

import type { Prisma } from "@/generated/prisma/client";
import { calcularCusto, custoPorGrama } from "./custo";

type Tx = Prisma.TransactionClient;

export type DadosImpressao = {
  nome: string;
  data: Date;
  impressoraId: string;
  projetoId: string | null;
  listaId: string | null;
  tempoHoras: number;
  qtdPecas: number;
  status: string;
  custoExtraCents: number;
  observacoes: string | null;
  consumos: { filamentoId: string; gramas: number }[];
};

export type OrigemImpressao = {
  foto?: string | null;
  produtoId?: string | null;
  arquivoId?: string | null;
  miniatura?: string | null;
  /** Falso na recuperação do que já foi impresso: os rolos vão ser pesados. */
  baixarEstoque?: boolean;
};

const centesimos = (n: number) => Math.round(n * 100) / 100;

/** Duas linhas apontando para o mesmo rolo viram uma só. */
function somarPorRolo(consumos: DadosImpressao["consumos"]): Map<string, number> {
  const porRolo = new Map<string, number>();
  for (const c of consumos) {
    if (c.filamentoId && c.gramas > 0) {
      porRolo.set(
        c.filamentoId,
        centesimos((porRolo.get(c.filamentoId) ?? 0) + c.gramas),
      );
    }
  }
  if (porRolo.size === 0) {
    throw new Error("Adicione ao menos um filamento com gramas maior que zero.");
  }
  return porRolo;
}

async function lerRolos(tx: Tx, ids: string[]) {
  const rolos = await tx.filamento.findMany({ where: { id: { in: ids } } });
  if (rolos.length !== new Set(ids).size) {
    throw new Error("Algum filamento selecionado não existe mais.");
  }
  return new Map(rolos.map((r) => [r.id, r]));
}

type Rolo = Prisma.FilamentoGetPayload<object>;

/**
 * Tira do rolo e diz quanto saiu de fato. O rolo nunca fica negativo — o estado
 * físico possível é "vazio". Se foi usado mais do que havia registrado, grava
 * assim mesmo (o material foi gasto) e avisa para a pessoa conferir.
 */
async function baixar(
  tx: Tx,
  rolo: Rolo,
  gramas: number,
  avisos: string[],
): Promise<number> {
  if (gramas > rolo.pesoRestanteG) {
    avisos.push(
      `${rolo.marca} ${rolo.material} ${rolo.cor}: a impressão gastou ${String(gramas).replace(".", ",")} g, mas o estoque tinha ${String(centesimos(rolo.pesoRestanteG)).replace(".", ",")} g. O rolo foi zerado, confira o peso na balança.`,
    );
  }
  const novo = centesimos(Math.max(0, rolo.pesoRestanteG - gramas));
  await tx.filamento.update({
    where: { id: rolo.id },
    data: { pesoRestanteG: novo, status: novo <= 0 ? "acabado" : rolo.status },
  });
  return centesimos(rolo.pesoRestanteG - novo);
}

async function devolver(
  tx: Tx,
  consumos: { filamentoId: string; gramasUsadas: number; gramasBaixadas: number | null }[],
) {
  for (const c of consumos) {
    const gramas = c.gramasBaixadas ?? c.gramasUsadas;
    if (gramas <= 0) continue;
    const rolo = await tx.filamento.findUniqueOrThrow({ where: { id: c.filamentoId } });
    const novo = centesimos(Math.min(rolo.pesoLiquidoG, rolo.pesoRestanteG + gramas));
    await tx.filamento.update({
      where: { id: rolo.id },
      data: {
        pesoRestanteG: novo,
        status: rolo.status === "acabado" && novo > 0 ? "ativo" : rolo.status,
      },
    });
  }
}

export async function registrarImpressao(
  tx: Tx,
  dados: DadosImpressao,
  origem: OrigemImpressao = {},
) {
  const { baixarEstoque = true, ...vinculos } = origem;
  const porRolo = somarPorRolo(dados.consumos);

  const config = await tx.configuracao.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
  const impressora = await tx.impressora.findUnique({
    where: { id: dados.impressoraId },
  });
  if (!impressora) throw new Error("Impressora não encontrada.");

  const rolos = await lerRolos(tx, [...porRolo.keys()]);
  const consumos = [...porRolo].map(([id, gramasUsadas]) => {
    const f = rolos.get(id)!;
    return {
      filamento: f,
      gramasUsadas,
      custoPorGrama: custoPorGrama(f.precoPagoCents, f.freteCents, f.pesoLiquidoG),
    };
  });

  const custo = calcularCusto({
    consumos,
    tempoHoras: dados.tempoHoras,
    potenciaW: impressora.potenciaMediaW,
    custoKwh: config.custoKwh,
    qtdPecas: dados.qtdPecas,
    custoExtraCents: dados.custoExtraCents,
    usarDepreciacao: config.usarDepreciacao,
    valorCompraCents: impressora.valorCompraCents,
    vidaUtilHoras: impressora.vidaUtilHoras,
    custoManutencaoHoraCents: impressora.custoManutencaoHoraCents,
  });

  const avisos: string[] = [];
  const baixadas: number[] = [];
  for (const c of consumos) {
    baixadas.push(
      baixarEstoque ? await baixar(tx, c.filamento, c.gramasUsadas, avisos) : 0,
    );
  }

  const { consumos: _linhas, ...campos } = dados;
  const impressao = await tx.impressao.create({
    data: {
      ...campos,
      ...vinculos,
      // Snapshots: o histórico não pode mudar se o preço do rolo ou a tarifa de
      // energia forem editados depois.
      custoKwhSnap: config.custoKwh,
      potenciaWSnap: impressora.potenciaMediaW,
      custoFilamentoCents: custo.custoFilamentoCents,
      custoEnergiaCents: custo.custoEnergiaCents,
      custoDepreciacaoCents: custo.custoDepreciacaoCents,
      custoManutencaoCents: custo.custoManutencaoCents,
      custoTotalCents: custo.custoTotalCents,
      consumos: {
        create: consumos.map((c, i) => ({
          filamentoId: c.filamento.id,
          gramasUsadas: c.gramasUsadas,
          gramasBaixadas: baixadas[i],
          custoPorGramaSnap: c.custoPorGrama,
          custoCents: custo.consumos[i].custoCents,
        })),
      },
    },
  });

  return { impressao, avisos };
}

/**
 * Corrige uma impressão sem reescrever o passado: tarifa, potência e preço dos
 * rolos continuam os do dia. Só entra valor de hoje no que é novo — um rolo que
 * não estava ali, ou outra impressora.
 */
export async function corrigirImpressao(tx: Tx, id: string, dados: DadosImpressao) {
  const antes = await tx.impressao.findUnique({
    where: { id },
    include: { consumos: true },
  });
  if (!antes) throw new Error("Impressão não encontrada.");
  const porRolo = somarPorRolo(dados.consumos);

  const trocouImpressora = antes.impressoraId !== dados.impressoraId;
  const [config, impressora] = await Promise.all([
    tx.configuracao.findUnique({ where: { id: 1 } }),
    tx.impressora.findUnique({ where: { id: dados.impressoraId } }),
  ]);
  if (!impressora) throw new Error("Impressora não encontrada.");

  // Recuperada sem mexer no estoque continua sem mexer depois de corrigida.
  const mexeNoEstoque =
    antes.consumos.length === 0 || antes.consumos.some((c) => c.gramasBaixadas !== 0);
  await devolver(tx, antes.consumos);

  // Só depois da devolução: é o saldo já corrigido que vale para a nova baixa.
  const rolos = await lerRolos(tx, [...porRolo.keys()]);
  const precoAntigo = new Map(
    antes.consumos.map((c) => [c.filamentoId, c.custoPorGramaSnap]),
  );
  const consumos = [...porRolo].map(([rolo, gramasUsadas]) => {
    const f = rolos.get(rolo)!;
    return {
      filamento: f,
      gramasUsadas,
      custoPorGrama:
        precoAntigo.get(rolo) ??
        custoPorGrama(f.precoPagoCents, f.freteCents, f.pesoLiquidoG),
    };
  });

  const potenciaW = trocouImpressora ? impressora.potenciaMediaW : antes.potenciaWSnap;
  const custo = calcularCusto({
    consumos,
    tempoHoras: dados.tempoHoras,
    potenciaW,
    custoKwh: antes.custoKwhSnap,
    qtdPecas: dados.qtdPecas,
    custoExtraCents: dados.custoExtraCents,
    usarDepreciacao: config?.usarDepreciacao ?? false,
    valorCompraCents: impressora.valorCompraCents,
    vidaUtilHoras: impressora.vidaUtilHoras,
    custoManutencaoHoraCents: impressora.custoManutencaoHoraCents,
  });

  // Depreciação e manutenção só guardam o total em centavos. Na mesma máquina, a
  // taxa por hora do dia sai deles: mudou o tempo, muda na proporção.
  const proporcao =
    !trocouImpressora && antes.tempoHoras > 0
      ? dados.tempoHoras / antes.tempoHoras
      : null;
  const depreciacao =
    proporcao === null
      ? custo.custoDepreciacaoCents
      : Math.round(antes.custoDepreciacaoCents * proporcao);
  const manutencao =
    proporcao === null
      ? custo.custoManutencaoCents
      : Math.round(antes.custoManutencaoCents * proporcao);

  const avisos: string[] = [];
  const baixadas: number[] = [];
  for (const c of consumos) {
    baixadas.push(
      mexeNoEstoque ? await baixar(tx, c.filamento, c.gramasUsadas, avisos) : 0,
    );
  }

  const { consumos: _linhas, ...campos } = dados;
  await tx.impressaoFilamento.deleteMany({ where: { impressaoId: id } });
  await tx.impressao.update({
    where: { id },
    data: {
      ...campos,
      potenciaWSnap: potenciaW,
      custoFilamentoCents: custo.custoFilamentoCents,
      custoEnergiaCents: custo.custoEnergiaCents,
      custoDepreciacaoCents: depreciacao,
      custoManutencaoCents: manutencao,
      custoTotalCents:
        custo.custoFilamentoCents +
        custo.custoEnergiaCents +
        depreciacao +
        manutencao +
        custo.custoExtraCents,
      consumos: {
        create: consumos.map((c, i) => ({
          filamentoId: c.filamento.id,
          gramasUsadas: c.gramasUsadas,
          gramasBaixadas: baixadas[i],
          custoPorGramaSnap: c.custoPorGrama,
          custoCents: custo.consumos[i].custoCents,
        })),
      },
    },
  });

  return { avisos };
}

/**
 * Apaga o registro, devolve aos rolos o que saiu deles e, se ele veio de uma
 * confirmação, faz a pergunta voltar para a tela Início.
 */
export async function desfazerImpressao(tx: Tx, id: string) {
  const impressao = await tx.impressao.findUnique({
    where: { id },
    include: { consumos: true, trabalho: true },
  });
  if (!impressao) throw new Error("Impressão não encontrada.");

  await devolver(tx, impressao.consumos);
  if (impressao.trabalho) {
    await tx.trabalho.update({
      where: { id: impressao.trabalho.id },
      data: {
        estado: impressao.trabalho.estadoAnterior ?? "novo",
        estadoAnterior: null,
        impressaoId: null,
        resolvidoEm: null,
      },
    });
  }
  // Os consumos caem junto por onDelete: Cascade.
  await tx.impressao.delete({ where: { id } });

  return { foto: impressao.foto };
}
