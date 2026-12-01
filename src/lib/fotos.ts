/**
 * Regras das fotos que o formulário (cliente) e a gravação (servidor)
 * precisam conhecer igualmente. Separado do `upload.ts` porque aquele importa
 * `node:fs` e não pode ser puxado para dentro do bundle do navegador.
 */

/** Precisa bater com o `bodySizeLimit` das server actions no next.config.ts. */
export const TAMANHO_MAX_MB = 8;

/**
 * A extensão sai do tipo declarado no envio, não do nome do arquivo: assim um
 * "foto.php" renomeado à mão é recusado em vez de virar um arquivo servido.
 */
export const EXTENSAO_POR_TIPO: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const TIPOS_ACEITOS = Object.keys(EXTENSAO_POR_TIPO).join(",");
