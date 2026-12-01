"use server";

import { revalidatePath } from "next/cache";
import { excluirBackup as apagarArquivo, fazerBackup } from "@/lib/backup";
import type { ActionState } from "@/lib/actionState";

export async function criarBackup(): Promise<ActionState> {
  try {
    await fazerBackup();
  } catch (e) {
    return {
      erro: e instanceof Error ? e.message : "Não foi possível gerar o backup.",
    };
  }

  // A cópia nova aparecendo na lista já é o aviso de que deu certo.
  revalidatePath("/configuracoes");
  return { ok: true };
}

export async function excluirBackup(arquivo: string): Promise<ActionState> {
  try {
    await apagarArquivo(arquivo);
  } catch (e) {
    return {
      erro: e instanceof Error ? e.message : "Não foi possível apagar o backup.",
    };
  }

  revalidatePath("/configuracoes");
  return { ok: true };
}
