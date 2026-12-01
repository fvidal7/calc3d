"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { calcularCusto, custoPorGrama, STATUS_IMPRESSAO } from "@/lib/custo";
import { parseCents, parseDataLocal, parseDecimal, parseHoras } from "@/lib/money";
import { apagarFoto, salvarFoto } from "@/lib/upload";
import type { ActionState } from "@/lib/actionState";

export async function criarImpressao(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) return { erro: "Dê um nome para a impressão." };

  const impressoraId = String(formData.get("impressoraId") ?? "");
  if (!impressoraId) return { erro: "Selecione a impressora usada." };

  // Vazio = impressão avulsa, fora de qualquer projeto.
  const projetoId = String(formData.get("projetoId") ?? "") || null;

  const tempoHoras = parseHoras(formData.get("tempoHoras"));
  if (tempoHoras <= 0) {
    return { erro: "Informe o tempo de impressão (ex.: 3,5 ou 3:30)." };
  }

  const statusBruto = String(formData.get("status") ?? "sucesso");
  const status = (STATUS_IMPRESSAO as readonly string[]).includes(statusBruto)
    ? statusBruto
    : "sucesso";

  const qtdPecas = Math.max(
    1,
    Math.floor(parseDecimal(formData.get("qtdPecas")) || 1),
  );

  // Os consumos chegam como arrays paralelos (uma linha por rolo no formulário).
  const ids = formData.getAll("consumoFilamentoId").map(String);
  const gramas = formData.getAll("consumoGramas").map((g) => parseDecimal(g));

  // Duas linhas apontando para o mesmo rolo viram uma só.
  const porRolo = new Map<string, number>();
  ids.forEach((id, i) => {
    const g = gramas[i] ?? 0;
    if (id && g > 0) porRolo.set(id, (porRolo.get(id) ?? 0) + g);
  });

  if (porRolo.size === 0) {
    return { erro: "Adicione ao menos um filamento com gramas maior que zero." };
  }

  const avisos: string[] = [];

  // Grava a imagem antes da transação, mas guarda o caminho: se o banco
  // recusar o registro, o arquivo é apagado no catch e não fica órfão.
  let foto: string | null = null;
  const enviada = formData.get("foto");
  if (enviada instanceof File && enviada.size > 0) {
    try {
      foto = await salvarFoto(enviada);
    } catch (e) {
      return { erro: e instanceof Error ? e.message : "Foto inválida." };
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      const config = await tx.configuracao.upsert({
        where: { id: 1 },
        update: {},
        create: { id: 1 },
      });

      const impressora = await tx.impressora.findUnique({
        where: { id: impressoraId },
      });
      if (!impressora) throw new Error("Impressora não encontrada.");

      const rolos = await tx.filamento.findMany({
        where: { id: { in: [...porRolo.keys()] } },
      });
      if (rolos.length !== porRolo.size) {
        throw new Error("Algum filamento selecionado não existe mais.");
      }

      const consumos = rolos.map((f) => ({
        filamento: f,
        gramasUsadas: porRolo.get(f.id)!,
        custoPorGrama: custoPorGrama(f.precoPagoCents, f.freteCents, f.pesoLiquidoG),
      }));

      const resultado = calcularCusto({
        consumos: consumos.map((c) => ({
          gramasUsadas: c.gramasUsadas,
          custoPorGrama: c.custoPorGrama,
        })),
        tempoHoras,
        potenciaW: impressora.potenciaMediaW,
        custoKwh: config.custoKwh,
        qtdPecas,
        custoExtraCents: parseCents(formData.get("custoExtra")),
        usarDepreciacao: config.usarDepreciacao,
        valorCompraCents: impressora.valorCompraCents,
        vidaUtilHoras: impressora.vidaUtilHoras,
        custoManutencaoHoraCents: impressora.custoManutencaoHoraCents,
      });

      await tx.impressao.create({
        data: {
          nome,
          data: parseDataLocal(formData.get("data")),
          impressoraId,
          projetoId,
          tempoHoras,
          qtdPecas,
          status,
          custoExtraCents: resultado.custoExtraCents,
          observacoes: String(formData.get("observacoes") ?? "").trim() || null,
          foto,

          // Snapshots: o histórico não pode mudar se o preço do rolo ou a
          // tarifa de energia forem editados depois.
          custoKwhSnap: config.custoKwh,
          potenciaWSnap: impressora.potenciaMediaW,
          custoFilamentoCents: resultado.custoFilamentoCents,
          custoEnergiaCents: resultado.custoEnergiaCents,
          custoDepreciacaoCents: resultado.custoDepreciacaoCents,
          custoManutencaoCents: resultado.custoManutencaoCents,
          custoTotalCents: resultado.custoTotalCents,

          consumos: {
            create: consumos.map((c, i) => ({
              filamentoId: c.filamento.id,
              gramasUsadas: c.gramasUsadas,
              custoPorGramaSnap: c.custoPorGrama,
              custoCents: resultado.consumos[i].custoCents,
            })),
          },
        },
      });

      // Baixa de estoque. O rolo nunca fica negativo — o estado físico possível
      // é "vazio". Se o usuário informou mais gramas do que havia registrado,
      // gravamos assim mesmo (o material foi gasto) e avisamos para ele conferir.
      for (const c of consumos) {
        if (c.gramasUsadas > c.filamento.pesoRestanteG) {
          avisos.push(
            `${c.filamento.marca} ${c.filamento.material} ${c.filamento.cor}: registrado ${c.gramasUsadas}g, mas o estoque tinha ${c.filamento.pesoRestanteG}g. O rolo foi zerado — confira o peso na balança.`,
          );
        }
        const novoPeso = Math.max(0, c.filamento.pesoRestanteG - c.gramasUsadas);
        await tx.filamento.update({
          where: { id: c.filamento.id },
          data: {
            pesoRestanteG: novoPeso,
            status: novoPeso <= 0 ? "acabado" : c.filamento.status,
          },
        });
      }
    });
  } catch (e) {
    await apagarFoto(foto);
    return {
      erro: e instanceof Error ? e.message : "Não foi possível salvar a impressão.",
    };
  }

  revalidatePath("/", "layout");
  return { ok: true, aviso: avisos.join(" ") || undefined };
}

/** Excluir uma impressão DEVOLVE o filamento ao estoque — senão o saldo fica errado. */
export async function excluirImpressao(id: string): Promise<ActionState> {
  let foto: string | null = null;

  try {
    await prisma.$transaction(async (tx) => {
      const impressao = await tx.impressao.findUnique({
        where: { id },
        include: { consumos: { include: { filamento: true } } },
      });
      if (!impressao) throw new Error("Impressão não encontrada.");
      foto = impressao.foto;

      for (const c of impressao.consumos) {
        const novoPeso = Math.min(
          c.filamento.pesoLiquidoG,
          c.filamento.pesoRestanteG + c.gramasUsadas,
        );
        await tx.filamento.update({
          where: { id: c.filamentoId },
          data: {
            pesoRestanteG: novoPeso,
            status:
              c.filamento.status === "acabado" && novoPeso > 0
                ? "ativo"
                : c.filamento.status,
          },
        });
      }

      // Os consumos caem junto por onDelete: Cascade.
      await tx.impressao.delete({ where: { id } });
    });
  } catch (e) {
    return {
      erro: e instanceof Error ? e.message : "Não foi possível excluir a impressão.",
    };
  }

  // Só depois que a transação passou: a foto some junto com o registro.
  await apagarFoto(foto);

  revalidatePath("/", "layout");
  return { ok: true };
}
