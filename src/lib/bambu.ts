import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import path from "node:path";
import type { ActionState } from "./actionState";

/** Abre um arquivo no Bambu Studio, na mesma máquina em que o Calc3D roda. */
export async function abrirNoBambuStudio(caminho: string): Promise<ActionState> {
  const bambu =
    process.env.BAMBU_STUDIO ??
    path.join(
      process.env.ProgramFiles ?? "C:\\Program Files",
      "Bambu Studio",
      "bambu-studio.exe",
    );
  const temBambu = await stat(/* turbopackIgnore: true */ bambu).catch(() => null);
  // Sem o Bambu no lugar de sempre, o Windows decide com o que abrir.
  const programa = temBambu ? bambu : "explorer.exe";

  return new Promise((resolve) => {
    const processo = spawn(/* turbopackIgnore: true */ programa, [caminho], {
      detached: true,
      stdio: "ignore",
    });
    processo.once("error", () => resolve({ erro: "Não consegui abrir o Bambu Studio." }));
    processo.once("spawn", () => {
      processo.unref();
      resolve({ ok: true });
    });
  });
}
