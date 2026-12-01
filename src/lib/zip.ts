/**
 * Leitor mínimo de ZIP, porque o 3MF é um ZIP com XML dentro.
 *
 * São cem linhas para não arrastar uma dependência de unzip só por causa de um
 * arquivo de metadados. Lê o diretório central, encontra a entrada pelo nome e
 * descomprime com `DecompressionStream("deflate-raw")`, que existe no navegador
 * e no Node — o mesmo código serve nos dois lados.
 *
 * Não faz Zip64, não valida CRC e não lê ZIP cifrado: nenhum fatiador gera isso.
 */

/**
 * O TypeScript separa `Uint8Array` sobre ArrayBuffer comum do que está sobre
 * SharedArrayBuffer, e as APIs de stream só aceitam o primeiro. O apelido evita
 * repetir o genérico em cada assinatura.
 */
export type Bytes = Uint8Array<ArrayBuffer>;

export type EntradaZip = {
  nome: string;
  /** 0 = armazenado sem compressão, 8 = deflate. */
  metodo: number;
  tamanhoComprimido: number;
  tamanho: number;
  offsetLocal: number;
};

const FIM_CENTRAL = 0x06054b50; // "End of central directory"
const ENTRADA_CENTRAL = 0x02014b50;
const CABECALHO_LOCAL = 0x04034b50;

/** O comentário do ZIP fica depois do EOCD e tem no máximo 64 KB. */
const MAX_COMENTARIO = 0xffff;
const TAMANHO_EOCD = 22;

function visao(bytes: Bytes): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/**
 * O EOCD é o último registro do arquivo, mas pode ter um comentário depois
 * dele, então a busca é de trás para frente pela assinatura.
 */
function acharFimCentral(v: DataView, tamanho: number): number {
  const limite = Math.max(0, tamanho - TAMANHO_EOCD - MAX_COMENTARIO);
  for (let i = tamanho - TAMANHO_EOCD; i >= limite; i--) {
    if (v.getUint32(i, true) === FIM_CENTRAL) return i;
  }
  return -1;
}

export function lerEntradasZip(bytes: Bytes): EntradaZip[] {
  if (bytes.byteLength < TAMANHO_EOCD) {
    throw new Error("Arquivo vazio ou truncado.");
  }

  const v = visao(bytes);
  const fim = acharFimCentral(v, bytes.byteLength);
  if (fim < 0) {
    throw new Error(
      "Este arquivo não é um ZIP válido — um 3MF de verdade é um ZIP por dentro.",
    );
  }

  const total = v.getUint16(fim + 10, true);
  const inicioCentral = v.getUint32(fim + 16, true);
  if (total === 0xffff || inicioCentral === 0xffffffff) {
    throw new Error("O arquivo está em Zip64, que este leitor simples não abre.");
  }

  const nomes = new TextDecoder();
  const entradas: EntradaZip[] = [];
  let p = inicioCentral;

  for (let i = 0; i < total; i++) {
    if (p + 46 > bytes.byteLength || v.getUint32(p, true) !== ENTRADA_CENTRAL) {
      throw new Error("O diretório central do ZIP está corrompido.");
    }

    const metodo = v.getUint16(p + 10, true);
    const tamanhoComprimido = v.getUint32(p + 20, true);
    const tamanho = v.getUint32(p + 24, true);
    const tamNome = v.getUint16(p + 28, true);
    const tamExtra = v.getUint16(p + 30, true);
    const tamComentario = v.getUint16(p + 32, true);
    const offsetLocal = v.getUint32(p + 42, true);

    entradas.push({
      nome: nomes.decode(bytes.subarray(p + 46, p + 46 + tamNome)),
      metodo,
      tamanhoComprimido,
      tamanho,
      offsetLocal,
    });

    p += 46 + tamNome + tamExtra + tamComentario;
  }

  return entradas;
}

/** Primeira entrada cujo nome termina com o sufixo (ignorando maiúsculas). */
export function acharEntradaZip(
  entradas: EntradaZip[],
  sufixo: string,
): EntradaZip | undefined {
  const alvo = sufixo.toLowerCase();
  return entradas.find((e) => e.nome.toLowerCase().endsWith(alvo));
}

export async function extrairEntradaZip(
  bytes: Bytes,
  entrada: EntradaZip,
): Promise<Bytes> {
  const v = visao(bytes);
  if (
    entrada.offsetLocal + 30 > bytes.byteLength ||
    v.getUint32(entrada.offsetLocal, true) !== CABECALHO_LOCAL
  ) {
    throw new Error(`Entrada "${entrada.nome}" não encontrada no ZIP.`);
  }

  // O tamanho do nome e do extra só existem no cabeçalho local; os tamanhos de
  // dados vêm do diretório central, que é confiável mesmo em ZIP gravado em
  // streaming (onde o cabeçalho local traz zeros).
  const tamNome = v.getUint16(entrada.offsetLocal + 26, true);
  const tamExtra = v.getUint16(entrada.offsetLocal + 28, true);
  const inicio = entrada.offsetLocal + 30 + tamNome + tamExtra;
  const dados = bytes.subarray(inicio, inicio + entrada.tamanhoComprimido);

  if (entrada.metodo === 0) return dados;
  if (entrada.metodo !== 8) {
    throw new Error(
      `A entrada "${entrada.nome}" usa uma compressão que este leitor não abre.`,
    );
  }

  return inflarBruto(dados);
}

export async function textoDaEntradaZip(
  bytes: Bytes,
  entrada: EntradaZip,
): Promise<string> {
  return new TextDecoder().decode(await extrairEntradaZip(bytes, entrada));
}

async function inflarBruto(dados: Bytes): Promise<Bytes> {
  const fluxo = new DecompressionStream("deflate-raw");

  // Escreve e lê ao mesmo tempo: esperar a escrita terminar antes de consumir a
  // saída travaria no buffer do stream. O erro real, se houver, vem da leitura.
  const escritor = fluxo.writable.getWriter();
  void escritor
    .write(dados)
    .then(() => escritor.close())
    .catch(() => {});

  return new Uint8Array(await new Response(fluxo.readable).arrayBuffer());
}
