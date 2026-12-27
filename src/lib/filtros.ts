/**
 * Filtros das listagens.
 *
 * Cada tela lê os filtros da URL (`?status=falha&material=PETG`) e o export CSV
 * lê os MESMOS parâmetros da mesma forma. Por isso o parsing e a montagem do
 * `where` moram aqui, e não dentro das páginas: o CSV que você baixa é
 * exatamente a lista que está na tela, sem uma segunda implementação para
 * discordar da primeira.
 */

import type { Prisma } from "@/generated/prisma/client";
import { SEM_CANAL, STATUS_VENDA } from "./venda";

/** Meia-noite de hoje: o corte que faz "vencido" ser dia virado, e não hora. */
function hojeZero(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Aceita tanto o `searchParams` de uma página quanto o de um route handler. */
export type ParamsBrutos =
  | URLSearchParams
  | Record<string, string | string[] | undefined>;

function ler(params: ParamsBrutos, chave: string): string {
  const bruto =
    params instanceof URLSearchParams ? params.get(chave) : params[chave];
  const valor = Array.isArray(bruto) ? bruto[0] : bruto;
  return (valor ?? "").trim();
}

/** Só deixa passar valores de uma lista conhecida; o resto vira o padrão. */
function umDe<T extends string>(valor: string, opcoes: readonly T[], padrao: T): T {
  return (opcoes as readonly string[]).includes(valor) ? (valor as T) : padrao;
}

/** Remove os campos vazios para a URL não encher de `&status=&projeto=`. */
function query(campos: Record<string, string>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(campos)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
}

/* ------------------------------------------------------------------ *
 * Datas
 * ------------------------------------------------------------------ */

function inicioDoDia(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d, 0, 0, 0, 0);
}

function fimDoDia(iso: string): Date | null {
  const d = inicioDoDia(iso);
  if (!d) return null;
  d.setHours(23, 59, 59, 999);
  return d;
}

export const PERIODOS = [
  { valor: "tudo", label: "Tudo" },
  { valor: "30", label: "Últimos 30 dias" },
  { valor: "mes", label: "Mês atual" },
  { valor: "ano", label: "Ano atual" },
  { valor: "custom", label: "Datas específicas" },
] as const;

type Periodo = (typeof PERIODOS)[number]["valor"];

/** A parte de período de qualquer filtro: impressões, vendas, o que vier. */
type FiltroComPeriodo = { periodo: Periodo; de: string; ate: string };

function lerPeriodo(params: ParamsBrutos): FiltroComPeriodo {
  return {
    periodo: umDe(
      ler(params, "periodo"),
      PERIODOS.map((p) => p.valor),
      "tudo",
    ),
    de: ler(params, "de"),
    ate: ler(params, "ate"),
  };
}

function intervaloDeDatas(f: FiltroComPeriodo): Prisma.DateTimeFilter | null {
  const agora = new Date();

  if (f.periodo === "custom") {
    const gte = inicioDoDia(f.de);
    const lte = fimDoDia(f.ate);
    if (!gte && !lte) return null;
    return { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) };
  }

  if (f.periodo === "30") {
    const d = new Date(agora);
    d.setDate(d.getDate() - 30);
    return { gte: d };
  }
  if (f.periodo === "mes") {
    return { gte: new Date(agora.getFullYear(), agora.getMonth(), 1) };
  }
  if (f.periodo === "ano") return { gte: new Date(agora.getFullYear(), 0, 1) };

  return null;
}

/** As três chaves do período na URL, sem sujá-la quando não há recorte. */
function queryPeriodo(f: FiltroComPeriodo): Record<string, string> {
  return {
    periodo: f.periodo === "tudo" ? "" : f.periodo,
    de: f.periodo === "custom" ? f.de : "",
    ate: f.periodo === "custom" ? f.ate : "",
  };
}

/* ------------------------------------------------------------------ *
 * Impressões
 * ------------------------------------------------------------------ */

export const ORDENS = [
  { valor: "data_desc", label: "Mais recentes" },
  { valor: "data_asc", label: "Mais antigas" },
  { valor: "custo_desc", label: "Maior custo" },
  { valor: "custo_asc", label: "Menor custo" },
] as const;

type Ordem = (typeof ORDENS)[number]["valor"];

export type FiltroImpressoes = FiltroComPeriodo & {
  q: string;
  status: string;
  impressora: string;
  lista: string;
  projeto: string;
  material: string;
  ordem: Ordem;
};

export function lerFiltroImpressoes(params: ParamsBrutos): FiltroImpressoes {
  return {
    ...lerPeriodo(params),
    q: ler(params, "q"),
    status: ler(params, "status"),
    impressora: ler(params, "impressora"),
    lista: ler(params, "lista"),
    projeto: ler(params, "projeto"),
    material: ler(params, "material"),
    ordem: umDe(
      ler(params, "ordem"),
      ORDENS.map((o) => o.valor),
      "data_desc",
    ),
  };
}

export function whereImpressoes(f: FiltroImpressoes): Prisma.ImpressaoWhereInput {
  const data = intervaloDeDatas(f);

  return {
    ...(f.status ? { status: f.status } : {}),
    ...(f.impressora ? { impressoraId: f.impressora } : {}),
    ...(f.lista ? { listaId: f.lista === "sem" ? null : f.lista } : {}),
    // "avulsa" = registrada fora de qualquer projeto.
    ...(f.projeto ? { projetoId: f.projeto === "avulsa" ? null : f.projeto } : {}),
    ...(data ? { data } : {}),
    ...(f.material
      ? { consumos: { some: { filamento: { material: f.material } } } }
      : {}),
    // O SQLite não aceita `mode: "insensitive"`, mas o LIKE dele já ignora
    // maiúsculas em ASCII — o que cobre a busca por nome de peça.
    ...(f.q
      ? {
          OR: [
            { nome: { contains: f.q } },
            { observacoes: { contains: f.q } },
            { produto: { is: { nome: { contains: f.q } } } },
            { lista: { is: { nome: { contains: f.q } } } },
            { consumos: { some: { filamento: { cor: { contains: f.q } } } } },
          ],
        }
      : {}),
  };
}

export function ordemImpressoes(
  f: FiltroImpressoes,
): Prisma.ImpressaoOrderByWithRelationInput {
  switch (f.ordem) {
    case "data_asc":
      return { data: "asc" };
    case "custo_desc":
      return { custoTotalCents: "desc" };
    case "custo_asc":
      return { custoTotalCents: "asc" };
    default:
      return { data: "desc" };
  }
}

export function queryImpressoes(f: FiltroImpressoes): string {
  return query({
    ...queryPeriodo(f),
    q: f.q,
    status: f.status,
    impressora: f.impressora,
    lista: f.lista,
    projeto: f.projeto,
    material: f.material,
    ordem: f.ordem === "data_desc" ? "" : f.ordem,
  });
}

/* ------------------------------------------------------------------ *
 * Filamentos
 * ------------------------------------------------------------------ */

export type FiltroFilamentos = {
  q: string;
  material: string;
  status: string;
};

export function lerFiltroFilamentos(params: ParamsBrutos): FiltroFilamentos {
  return {
    q: ler(params, "q"),
    material: ler(params, "material"),
    status: umDe(
      ler(params, "status"),
      ["", "ativo", "acabado", "arquivado"],
      "",
    ),
  };
}

export function whereFilamentos(f: FiltroFilamentos): Prisma.FilamentoWhereInput {
  return {
    ...(f.status ? { status: f.status } : {}),
    ...(f.material ? { material: f.material } : {}),
    ...(f.q
      ? {
          OR: [
            { marca: { contains: f.q } },
            { cor: { contains: f.q } },
            { fornecedor: { contains: f.q } },
          ],
        }
      : {}),
  };
}

export function queryFilamentos(f: FiltroFilamentos): string {
  return query({ q: f.q, material: f.material, status: f.status });
}

/* ------------------------------------------------------------------ *
 * Histórico de preço (as compras são os próprios rolos cadastrados)
 * ------------------------------------------------------------------ */

export type FiltroPrecos = {
  material: string;
  fornecedor: string;
};

export function lerFiltroPrecos(params: ParamsBrutos): FiltroPrecos {
  return {
    material: ler(params, "material"),
    fornecedor: ler(params, "fornecedor"),
  };
}

export function wherePrecos(
  f: FiltroPrecos,
  semFornecedor: string,
): Prisma.FilamentoWhereInput {
  return {
    ...(f.material ? { material: f.material } : {}),
    // O rótulo dos rolos sem loja é o próprio valor do filtro, para o link do
    // gráfico e o do CSV serem iguais aos da tabela.
    ...(f.fornecedor === semFornecedor
      ? { OR: [{ fornecedor: null }, { fornecedor: "" }] }
      : f.fornecedor
        ? { fornecedor: f.fornecedor }
        : {}),
  };
}

export function queryPrecos(f: FiltroPrecos): string {
  return query({ material: f.material, fornecedor: f.fornecedor });
}

/* ------------------------------------------------------------------ *
 * Peças compradas
 * ------------------------------------------------------------------ */

export type FiltroPecas = {
  q: string;
  categoria: string;
  /** "1" mostra também os lotes arquivados. */
  arquivadas: string;
};

export function lerFiltroPecas(params: ParamsBrutos): FiltroPecas {
  return {
    q: ler(params, "q"),
    categoria: ler(params, "categoria"),
    arquivadas: ler(params, "arquivadas") === "1" ? "1" : "",
  };
}

export function wherePecas(f: FiltroPecas): Prisma.PecaCompradaWhereInput {
  return {
    ...(f.arquivadas ? {} : { arquivada: false }),
    ...(f.categoria ? { categoria: f.categoria } : {}),
    ...(f.q
      ? {
          OR: [
            { nome: { contains: f.q } },
            { fornecedor: { contains: f.q } },
          ],
        }
      : {}),
  };
}

export function queryPecas(f: FiltroPecas): string {
  return query({ q: f.q, categoria: f.categoria, arquivadas: f.arquivadas });
}

/* ------------------------------------------------------------------ *
 * Projetos
 * ------------------------------------------------------------------ */

export type FiltroProjetos = {
  q: string;
  status: string;
};

export function lerFiltroProjetos(params: ParamsBrutos): FiltroProjetos {
  return {
    q: ler(params, "q"),
    status: umDe(ler(params, "status"), ["", "em_andamento", "concluido"], ""),
  };
}

export function whereProjetos(f: FiltroProjetos): Prisma.ProjetoWhereInput {
  return {
    ...(f.status ? { status: f.status } : {}),
    ...(f.q
      ? {
          OR: [
            { nome: { contains: f.q } },
            { descricao: { contains: f.q } },
          ],
        }
      : {}),
  };
}

export function queryProjetos(f: FiltroProjetos): string {
  return query({ q: f.q, status: f.status });
}

/* ------------------------------------------------------------------ *
 * Produtos (catálogo)
 * ------------------------------------------------------------------ */

export type FiltroProdutos = {
  q: string;
  /** "1" mostra também os descontinuados. */
  inativos: string;
};

export function lerFiltroProdutos(params: ParamsBrutos): FiltroProdutos {
  return {
    q: ler(params, "q"),
    inativos: ler(params, "inativos") === "1" ? "1" : "",
  };
}

/**
 * O catálogo de modelos e o de venda são a mesma tabela, mas a maioria dos
 * modelos nunca vai ser vendida. Nas telas de venda só entra o que a pessoa
 * cadastrou como produto, ou o que já tem preço, lote ou venda.
 */
export const A_VENDA: Prisma.ProdutoWhereInput = {
  OR: [
    { origem: "manual" },
    { precoTabelaCents: { not: null } },
    { projetos: { some: {} } },
    { vendaItens: { some: {} } },
  ],
};

export function whereProdutos(f: FiltroProdutos): Prisma.ProdutoWhereInput {
  return {
    AND: [A_VENDA],
    // Descontinuado sai da lista por padrão, igual ao lote arquivado de peças:
    // ele continua no histórico das vendas, só não atrapalha o dia a dia.
    ...(f.inativos ? {} : { ativo: true }),
    ...(f.q
      ? {
          OR: [{ nome: { contains: f.q } }, { descricao: { contains: f.q } }],
        }
      : {}),
  };
}

export function queryProdutos(f: FiltroProdutos): string {
  return query({ q: f.q, inativos: f.inativos });
}

/* ------------------------------------------------------------------ *
 * Vendas
 * ------------------------------------------------------------------ */

/**
 * Valor e lucro do pedido não são colunas: saem do rateio das linhas, no
 * `calcularVenda`. Por isso essas duas ordenações acontecem em memória (ver
 * `getVendas`), enquanto as por data o banco resolve.
 */
export const ORDENS_VENDAS = [
  { valor: "data_desc", label: "Mais recentes" },
  { valor: "data_asc", label: "Mais antigas" },
  { valor: "valor_desc", label: "Maior valor" },
  { valor: "lucro_desc", label: "Maior lucro" },
  { valor: "prazo", label: "Prazo mais apertado" },
] as const;

type OrdemVendas = (typeof ORDENS_VENDAS)[number]["valor"];

/** O recorte das encomendas: quem ainda deve entrega e o que já estourou. */
export const ENTREGAS = [
  { valor: "", label: "Todas" },
  { valor: "atrasadas", label: "Entrega atrasada" },
  { valor: "aberto", label: "Com prazo em aberto" },
  { valor: "sem_prazo", label: "Sem prazo combinado" },
] as const;

/** O outro prazo: o do dinheiro. Vendido não é recebido. */
export const RECEBIMENTOS = [
  { valor: "", label: "Todos" },
  { valor: "pendente", label: "A receber" },
  { valor: "vencido", label: "Recebimento atrasado" },
  { valor: "recebido", label: "Já recebido" },
] as const;

/** Situações que ainda devem a entrega — a mesma marca `aguarda` do funil. */
const AGUARDANDO_ENTREGA = STATUS_VENDA.filter((s) => s.aguarda).map(
  (s) => s.valor,
);

/** Situações que contam como receita: só elas têm o que receber. */
const FATURAM = STATUS_VENDA.filter((s) => s.conta).map((s) => s.valor);

export type FiltroVendas = FiltroComPeriodo & {
  q: string;
  status: string;
  canal: string;
  projeto: string;
  entrega: string;
  recebimento: string;
  ordem: OrdemVendas;
};

export function lerFiltroVendas(params: ParamsBrutos): FiltroVendas {
  return {
    ...lerPeriodo(params),
    q: ler(params, "q"),
    status: umDe(
      ler(params, "status"),
      ["", ...STATUS_VENDA.map((s) => s.valor)],
      "",
    ),
    canal: ler(params, "canal"),
    projeto: ler(params, "projeto"),
    entrega: umDe(
      ler(params, "entrega"),
      ENTREGAS.map((e) => e.valor),
      "",
    ),
    recebimento: umDe(
      ler(params, "recebimento"),
      RECEBIMENTOS.map((r) => r.valor),
      "",
    ),
    ordem: umDe(
      ler(params, "ordem"),
      ORDENS_VENDAS.map((o) => o.valor),
      "data_desc",
    ),
  };
}

/**
 * Os recortes de prazo entram como `AND` e não como campos soltos: eles também
 * mexem em `status`, e um objeto só faria o filtro de situação e o de entrega
 * se sobrescreverem em silêncio conforme a ordem das chaves.
 */
function condicoesDePrazo(f: FiltroVendas): Prisma.VendaWhereInput[] {
  const hoje = hojeZero();
  const cond: Prisma.VendaWhereInput[] = [];

  if (f.entrega === "atrasadas") {
    cond.push({
      status: { in: AGUARDANDO_ENTREGA },
      prazoEntrega: { lt: hoje },
    });
  } else if (f.entrega === "aberto") {
    cond.push({
      status: { in: AGUARDANDO_ENTREGA },
      prazoEntrega: { not: null },
    });
  } else if (f.entrega === "sem_prazo") {
    cond.push({ status: { in: AGUARDANDO_ENTREGA }, prazoEntrega: null });
  }

  if (f.recebimento === "pendente") {
    cond.push({ status: { in: FATURAM }, dataRecebimento: null });
  } else if (f.recebimento === "vencido") {
    cond.push({
      status: { in: FATURAM },
      dataRecebimento: null,
      previsaoRecebimento: { lt: hoje },
    });
  } else if (f.recebimento === "recebido") {
    cond.push({ dataRecebimento: { not: null } });
  }

  return cond;
}

export function whereVendas(f: FiltroVendas): Prisma.VendaWhereInput {
  const data = intervaloDeDatas(f);
  const prazos = condicoesDePrazo(f);

  return {
    ...(f.status ? { status: f.status } : {}),
    ...(data ? { data } : {}),
    ...(prazos.length ? { AND: prazos } : {}),
    // O rótulo dos pedidos sem canal é o próprio valor do filtro, para o link
    // da tela e o do CSV serem iguais — mesma regra do fornecedor do rolo.
    ...(f.canal === SEM_CANAL
      ? { canal: "" }
      : f.canal
        ? { canal: f.canal }
        : {}),
    // Filtrar por projeto traz o PEDIDO inteiro, não só a linha dele: o frete
    // e a taxa são do pedido, e mostrar meia venda esconderia de onde saiu o
    // custo. A tela destaca qual linha é do projeto pedido.
    ...(f.projeto ? { itens: { some: { projetoId: f.projeto } } } : {}),
    ...(f.q
      ? {
          OR: [
            { comprador: { contains: f.q } },
            { observacoes: { contains: f.q } },
            // A descrição é o nome congelado do item: acha até venda de
            // projeto que já foi apagado.
            { itens: { some: { descricao: { contains: f.q } } } },
          ],
        }
      : {}),
  };
}

export function queryVendas(f: FiltroVendas): string {
  return query({
    ...queryPeriodo(f),
    q: f.q,
    status: f.status,
    canal: f.canal,
    projeto: f.projeto,
    entrega: f.entrega,
    recebimento: f.recebimento,
    ordem: f.ordem === "data_desc" ? "" : f.ordem,
  });
}
