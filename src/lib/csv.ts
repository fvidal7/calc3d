/**
 * Geração de CSV pensada para abrir no Excel/LibreOffice em pt-BR:
 *
 *   - separador `;` — com vírgula, o Excel em português joga a linha inteira
 *     numa coluna só, porque a vírgula ali é o separador decimal;
 *   - números com vírgula decimal e sem "R$", para a planilha somar a coluna;
 *   - BOM UTF-8 no início, senão "impressão" vira "impressÃ£o" no Excel.
 */

export type Coluna<T> = {
  titulo: string;
  valor: (linha: T) => string | number;
};

/** Aspas só quando precisa; aspas internas são dobradas, como manda o padrão. */
function escapar(valor: string | number): string {
  const s = String(valor ?? "");
  return /[;"\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function paraCSV<T>(linhas: T[], colunas: Coluna<T>[]): string {
  const cabecalho = colunas.map((c) => escapar(c.titulo)).join(";");
  const corpo = linhas.map((linha) =>
    colunas.map((c) => escapar(c.valor(linha))).join(";"),
  );
  // \r\n é o que o Excel espera em CSV.
  return [cabecalho, ...corpo].join("\r\n");
}

/** Valor monetário como número de planilha: 1234 centavos -> "12,34". */
export function csvReais(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function csvNumero(n: number, casas = 2): string {
  return n.toFixed(casas).replace(".", ",");
}

export function csvData(d: Date | null | undefined): string {
  if (!d) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function csvSimNao(b: boolean): string {
  return b ? "sim" : "não";
}

/** O BOM que faz o Excel entender que o arquivo é UTF-8. */
const BOM = "\uFEFF";

/** Resposta de download já com o BOM e o nome do arquivo datado. */
export function respostaCSV(prefixo: string, conteudo: string): Response {
  const hoje = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  const carimbo = `${hoje.getFullYear()}${p(hoje.getMonth() + 1)}${p(hoje.getDate())}`;

  return new Response(`${BOM}${conteudo}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="calc3d-${prefixo}-${carimbo}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
