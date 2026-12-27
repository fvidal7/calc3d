"use server";

import { revalidatePath } from "next/cache";
import { confirmarTrabalho, enfileirar, type Resposta } from "@/lib/confirmar";
import { prisma } from "@/lib/db";
import { fonteDoArquivo, nomeLegivel } from "@/lib/nomes";
import { sha1 } from "@/lib/pasta";
import { desfazerImpressao } from "@/lib/registro";
import { lerPartes } from "@/lib/tresmf";
import { apagarFoto } from "@/lib/upload";
import type { ActionState } from "@/lib/actionState";

/** O que o cartão precisa para dizer o que aconteceu e oferecer "Desfazer". */
export type RespostaDaFila = {
  erro?: string;
  aviso?: string;
  impressaoId?: string;
  custoCents?: number;
};

function mensagem(e: unknown, padrao: string): string {
  return e instanceof Error ? e.message : padrao;
}

/** "Deu certo" e "Falhou". */
export async function responder(id: string, r: Resposta): Promise<RespostaDaFila> {
  try {
    const { impressao, avisos } = await prisma.$transaction((tx) =>
      confirmarTrabalho(tx, id, r),
    );
    revalidatePath("/", "layout");
    return {
      impressaoId: impressao.id,
      custoCents: impressao.custoTotalCents,
      aviso: avisos.join(" ") || undefined,
    };
  } catch (e) {
    return { erro: mensagem(e, "Não foi possível registrar.") };
  }
}

/** "Não imprimi" e "Tirar da fila": a resposta é não, e a pergunta acaba. */
export async function dispensar(id: string): Promise<RespostaDaFila> {
  const t = await prisma.trabalho.findUnique({ where: { id } });
  if (!t) return { erro: "Este item não existe mais." };
  if (t.estado !== "novo" && t.estado !== "fila") {
    return { erro: "Este item já foi respondido." };
  }
  await prisma.trabalho.update({
    where: { id },
    data: { estado: "dispensado", estadoAnterior: t.estado, resolvidoEm: new Date() },
  });
  revalidatePath("/", "layout");
  return {};
}

/** Desfaz qualquer uma das três respostas. */
export async function desfazer(alvo: {
  trabalhoId?: string;
  impressaoId?: string;
}): Promise<RespostaDaFila> {
  try {
    if (alvo.impressaoId) {
      const id = alvo.impressaoId;
      const { foto } = await prisma.$transaction((tx) => desfazerImpressao(tx, id));
      await apagarFoto(foto);
    } else if (alvo.trabalhoId) {
      const t = await prisma.trabalho.findUnique({ where: { id: alvo.trabalhoId } });
      if (t?.estado !== "dispensado") return { erro: "Não há o que desfazer aqui." };
      await prisma.trabalho.update({
        where: { id: t.id },
        data: {
          estado: t.estadoAnterior ?? "novo",
          estadoAnterior: null,
          resolvidoEm: null,
        },
      });
    }
  } catch (e) {
    return { erro: mensagem(e, "Não foi possível desfazer.") };
  }
  revalidatePath("/", "layout");
  return {};
}

export async function porNaFila(
  arquivoIds: string[],
  listaId: string | null = null,
): Promise<ActionState> {
  if (arquivoIds.length === 0) return { erro: "Nenhum arquivo pronto para imprimir." };
  try {
    const agora = new Date();
    await prisma.$transaction(async (tx) => {
      for (const id of arquivoIds) await enfileirar(tx, id, listaId, agora);
    });
  } catch (e) {
    return { erro: mensagem(e, "Não foi possível pôr na fila.") };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export type ItemDoLote =
  | { id: string; resposta: "sim"; rolos: string[] }
  | { id: string; resposta: "nao" };

/**
 * A recuperação do que foi impresso sem registrar. Vai tudo ou nada: um lote pela
 * metade deixaria a pessoa sem saber o que já entrou.
 */
export async function recuperar(
  itens: ItemDoLote[],
  baixarEstoque: boolean,
): Promise<ActionState> {
  if (itens.length === 0) return { erro: "Marque ao menos um arquivo." };
  try {
    const avisos = await prisma.$transaction(
      async (tx) => {
        const todos: string[] = [];
        for (const item of itens) {
          if (item.resposta === "nao") {
            await tx.trabalho.update({
              where: { id: item.id },
              data: {
                estado: "dispensado",
                estadoAnterior: "novo",
                resolvidoEm: new Date(),
              },
            });
            continue;
          }
          const { avisos } = await confirmarTrabalho(tx, item.id, {
            resultado: "sucesso",
            rolos: item.rolos,
            baixarEstoque,
          });
          todos.push(...avisos);
        }
        return todos;
      },
      { timeout: 30_000 },
    );
    revalidatePath("/", "layout");
    return { ok: true, aviso: avisos.join(" ") || undefined };
  } catch (e) {
    return { erro: `${mensagem(e, "Não foi possível registrar.")} Nada foi gravado.` };
  }
}

/**
 * Um arquivo solto na tela: modelo baixado da internet, ou qualquer coisa fora da
 * pasta. Foi lido no navegador; aqui chega só o resultado e a miniatura.
 */
export async function receberArquivo(formData: FormData): Promise<ActionState> {
  const texto = (campo: string) => String(formData.get(campo) ?? "").trim();
  const nome = texto("nome").slice(0, 200);
  const hash = texto("hash");
  const tempoHoras = Number(texto("tempoHoras"));
  const partes = lerPartes(texto("partes"));
  if (!nome || !/^[0-9a-f]{32,64}$/.test(hash) || !(tempoHoras > 0) || !partes.length) {
    return { erro: "Não encontrei tempo e gramas neste arquivo." };
  }

  const imagem = formData.get("miniatura");
  const png =
    imagem instanceof Blob && imagem.size > 0 && imagem.size < 2_000_000
      ? new Uint8Array(await imagem.arrayBuffer())
      : null;

  try {
    await prisma.$transaction(async (tx) => {
      // Já conhecido (é da pasta, ou foi solto antes): só volta para a fila.
      const conhecido = await tx.arquivo.findFirst({ where: { hash } });
      if (conhecido) {
        await enfileirar(tx, conhecido.id, null);
        return;
      }

      const miniatura = png ? sha1(png) : null;
      if (png && miniatura) {
        await tx.miniatura.upsert({
          where: { hash: miniatura },
          update: {},
          create: { hash: miniatura, png },
        });
      }

      const fontes = await tx.produto.findMany({
        where: { fonte: { not: null } },
        select: { id: true, fonte: true },
      });
      const fonte = fonteDoArquivo(nome, fontes.map((f) => f.fonte!));
      const titulo = nomeLegivel(nome);
      const modelo =
        fontes.find((f) => f.fonte === fonte) ??
        (await tx.produto.findFirst({ where: { nome: titulo, origem: "arquivo" } })) ??
        (await tx.produto.create({ data: { nome: titulo, origem: "arquivo" } }));

      const arquivo = await tx.arquivo.create({
        data: {
          nome,
          hash,
          modificadoEm: new Date(),
          fatiado: true,
          tempoHoras,
          gramas: partes.reduce((s, p) => s + p.gramas, 0),
          material: texto("material") || null,
          partes: JSON.stringify(partes),
          miniatura,
          produtoId: modelo.id,
        },
      });
      await tx.trabalho.create({ data: { arquivoId: arquivo.id, estado: "fila" } });
    });
  } catch (e) {
    return { erro: mensagem(e, "Não foi possível guardar o arquivo.") };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
