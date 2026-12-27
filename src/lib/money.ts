/**
 * Dinheiro no Calc3D:
 *   - VALORES trafegam e são gravados como Int em centavos.
 *   - TAXAS por unidade (R$/kWh, R$/g) são Float em reais.
 * Nada de somar float de dinheiro: `0.1 + 0.2 !== 0.3` acumula erro visível
 * depois de algumas centenas de registros.
 */

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function formatNumero(n: number, casas = 0): string {
  return n.toLocaleString("pt-BR", {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  });
}

/** Taxa em R$/g: 4 casas porque o valor é da ordem de centésimos de centavo. */
export function formatRsGrama(reaisPorGrama: number): string {
  return `R$ ${reaisPorGrama.toFixed(4).replace(".", ",")}`;
}

/** Preço por quilo — é como o filamento é anunciado nas lojas. */
export function formatRsKg(cents: number): string {
  return `${formatBRL(cents)}/kg`;
}

/** Percentual com sinal: "+8,3%" / "−4,0%". */
export function formatVariacao(pct: number, casas = 1): string {
  const sinal = pct > 0 ? "+" : pct < 0 ? "−" : "";
  return `${sinal}${formatNumero(Math.abs(pct), casas)}%`;
}

/**
 * Custo unitário de uma peça. Abaixo de R$1 mostra 4 casas — um lote de 500
 * parafusos por R$12 dá R$0,024/un, que arredondado para centavos viraria zero.
 */
export function formatRsUnidade(reaisPorUnidade: number): string {
  const casas = reaisPorUnidade < 1 ? 4 : 2;
  return `R$ ${reaisPorUnidade.toFixed(casas).replace(".", ",")}`;
}

export function formatData(d: Date): string {
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** "hoje", "ontem" ou "24/12": o bastante para uma lista curta. */
export function formatDia(d: Date, agora = new Date()): string {
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((dia(agora) - dia(d)) / 86_400_000);
  if (dias === 0) return "hoje";
  if (dias === 1) return "ontem";
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    ...(d.getFullYear() === agora.getFullYear() ? {} : { year: "2-digit" }),
  });
}

/**
 * Lê um decimal digitado por humano. Aceita "12,50", "12.50", "R$ 1.234,56".
 * Quando há vírgula e ponto, o ÚLTIMO a aparecer é o separador decimal.
 */
export function parseDecimal(raw: unknown): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  if (typeof raw !== "string") return 0;

  let s = raw.trim().replace(/[^\d,.-]/g, "");
  if (!s || s === "-") return 0;

  const virgula = s.lastIndexOf(",");
  const ponto = s.lastIndexOf(".");
  const sep = virgula > ponto ? "," : ponto > -1 ? "." : "";

  if (sep) {
    const milhar = sep === "," ? "." : ",";
    s = s.split(milhar).join("").replace(sep, ".");
  }

  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

/** Converte um valor digitado em reais para centavos inteiros. */
export function parseCents(raw: unknown): number {
  return Math.round(parseDecimal(raw) * 100);
}

/**
 * Tempo de impressão em horas decimais. O slicer mostra "3h 30m", então
 * aceitamos "3:30" e "3h30" além de "3,5".
 */
export function parseHoras(raw: unknown): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  if (typeof raw !== "string") return 0;

  const m = raw.trim().toLowerCase().match(/^(\d+)\s*[:h]\s*(\d{1,2})?\s*m?$/);
  if (m) return Number(m[1]) + Number(m[2] ?? 0) / 60;

  return parseDecimal(raw);
}

/** Horas decimais -> "1:06", o mesmo formato que `parseHoras` lê de volta. */
export function horasParaInput(horas: number): string {
  const minutos = Math.max(0, Math.round(horas * 60));
  return `${Math.floor(minutos / 60)}:${String(minutos % 60).padStart(2, "0")}`;
}

/** Horas decimais -> "1 h 06 min", para ler na tela. */
export function formatHoras(horas: number): string {
  const minutos = Math.max(0, Math.round(horas * 60));
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return h === 0 ? `${m} min` : `${h} h ${String(m).padStart(2, "0")} min`;
}

/** Preenche um <input> de reais a partir de centavos. */
export function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return (cents / 100).toFixed(2);
}

/**
 * "2026-07-25" (input type=date) -> Date local ao MEIO-DIA.
 * Usar meia-noite faria o fuso de Brasília jogar a data para o dia anterior.
 */
export function parseDataLocal(s: unknown): Date {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date();
  const [ano, mes, dia] = s.split("-").map(Number);
  return new Date(ano, mes - 1, dia, 12, 0, 0);
}

/**
 * Como `parseDataLocal`, mas campo vazio continua vazio.
 *
 * Prazo e previsão de recebimento são opcionais: cair no `new Date()` do
 * parser obrigatório inventaria uma encomenda para hoje em toda venda comum.
 */
export function parseDataOpcional(s: unknown): Date | null {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  return parseDataLocal(s);
}

/** Date -> "yyyy-mm-dd" para preencher <input type="date">. */
export function dataParaInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
