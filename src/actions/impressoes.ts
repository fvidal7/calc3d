"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { STATUS_IMPRESSAO } from "@/lib/custo";
import { parseCents, parseDataLocal, parseDecimal, parseHoras } from "@/lib/money";
import {
  corrigirImpressao,
  desfazerImpressao,
  registrarImpressao,
  type DadosImpressao,
} from "@/lib/registro";
import { apagarFoto, salvarFoto } from "@/lib/upload";
import type { ActionState } from "@/lib/actionState";

/** Os campos do formulário, iguais para registrar e para corrigir. */
function lerFormulario(formData: FormData): DadosImpressao | { erro: string } {
  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) return { erro: "Dê um nome para a impressão." };

  const impressoraId = String(formData.get("impressoraId") ?? "");
  if (!impressoraId) return { erro: "Selecione a impressora usada." };

  const tempoHoras = parseHoras(formData.get("tempoHoras"));
  if (tempoHoras <= 0) {
    return { erro: "Informe o tempo de impressão (ex.: 3,5 ou 3:30)." };
  }

  const status = String(formData.get("status") ?? "sucesso");

  // Os consumos chegam como arrays paralelos (uma linha por rolo no formulário).
  const gramas = formData.getAll("consumoGramas").map((g) => parseDecimal(g));
  const consumos = formData
    .getAll("consumoFilamentoId")
    .map((id, i) => ({ filamentoId: String(id), gramas: gramas[i] ?? 0 }));

  if (consumos.some((c) => c.gramas > 0 && !c.filamentoId)) {
    return { erro: "Escolha o rolo de cada linha com gramas." };
  }
  if (!consumos.some((c) => c.gramas > 0)) {
    return { erro: "Adicione ao menos um filamento com gramas maior que zero." };
  }

  return {
    nome,
    data: parseDataLocal(formData.get("data")),
    impressoraId,
    // Vazio = impressão avulsa, fora de qualquer projeto.
    projetoId: String(formData.get("projetoId") ?? "") || null,
    listaId: String(formData.get("listaId") ?? "") || null,
    tempoHoras,
    qtdPecas: Math.max(1, Math.floor(parseDecimal(formData.get("qtdPecas")) || 1)),
    status: (STATUS_IMPRESSAO as readonly string[]).includes(status)
      ? status
      : "sucesso",
    custoExtraCents: parseCents(formData.get("custoExtra")),
    observacoes: String(formData.get("observacoes") ?? "").trim() || null,
    consumos,
  };
}

export async function criarImpressao(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const dados = lerFormulario(formData);
  if ("erro" in dados) return dados;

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

  // Repetindo uma impressão que veio do catálogo: a nova é do mesmo modelo.
  const repetida = await prisma.impressao.findUnique({
    where: { id: String(formData.get("repetirDe") ?? "") },
    select: { produtoId: true, arquivoId: true, miniatura: true },
  });

  let avisos: string[];
  try {
    ({ avisos } = await prisma.$transaction((tx) =>
      registrarImpressao(tx, dados, { foto, ...repetida }),
    ));
  } catch (e) {
    await apagarFoto(foto);
    return {
      erro: e instanceof Error ? e.message : "Não foi possível salvar a impressão.",
    };
  }

  revalidatePath("/", "layout");
  return { ok: true, aviso: avisos.join(" ") || undefined };
}

/** Corrige um registro. Os preços do dia da impressão continuam valendo. */
export async function editarImpressao(
  id: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const dados = lerFormulario(formData);
  if ("erro" in dados) return dados;

  let avisos: string[];
  try {
    ({ avisos } = await prisma.$transaction((tx) => corrigirImpressao(tx, id, dados)));
  } catch (e) {
    return {
      erro: e instanceof Error ? e.message : "Não foi possível salvar a correção.",
    };
  }

  revalidatePath("/", "layout");
  // Sem aviso não há o que ler nesta tela: volta para a lista já corrigida.
  if (avisos.length === 0) redirect("/impressoes");
  return { ok: true, aviso: avisos.join(" ") };
}

/** Excluir uma impressão DEVOLVE o filamento ao estoque — senão o saldo fica errado. */
export async function excluirImpressao(id: string): Promise<ActionState> {
  let foto: string | null;
  try {
    ({ foto } = await prisma.$transaction((tx) => desfazerImpressao(tx, id)));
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
