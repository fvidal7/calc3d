/**
 * Consultas das telas da fase 7: Início, Catálogo, Listas e Recuperar.
 *
 * Tudo sai daqui já pronto para virar prop de componente cliente (só texto,
 * número e data), porque a busca e a confirmação acontecem no navegador.
 */

import type { Prisma } from "@/generated/prisma/client";
import { custoPorGrama } from "./custo";
import { prisma } from "./db";
import {
  custoPrevisto,
  dataDaImpressao,
  ehRecente,
  filamentoNecessario,
  type MaquinaDaFila,
  type RoloDaFila,
} from "./fila";
import { fonteDoArquivo, levaDoArquivo, nomeLegivel } from "./nomes";
import { imagensDaPasta } from "./pasta";
import { acharRolo, familiaDoHex, hexDoRolo, type RoloParaCasar } from "./rolos";
import { lerPartes } from "./tresmf";

export type Contexto = {
  rolos: RoloDaFila[];
  maquina: MaquinaDaFila;
};

/** Os rolos que se pode escolher e a máquina que vai no custo. */
async function getContexto() {
  const [filamentos, config, ultima, impressoras] = await Promise.all([
    prisma.filamento.findMany({
      where: { status: { not: "arquivado" } },
      orderBy: [{ cor: "asc" }, { pesoRestanteG: "desc" }],
    }),
    prisma.configuracao.findUnique({ where: { id: 1 } }),
    prisma.impressao.findFirst({
      where: { impressora: { ativa: true } },
      orderBy: { data: "desc" },
      select: { impressoraId: true },
    }),
    prisma.impressora.findMany({ where: { ativa: true }, orderBy: { nome: "asc" } }),
  ]);
  const impressora =
    impressoras.find((i) => i.id === ultima?.impressoraId) ?? impressoras[0];

  const repetida = (cor: string) => filamentos.filter((f) => f.cor === cor).length > 1;
  const rolos: RoloDaFila[] = filamentos.map((f) => ({
    id: f.id,
    nome: repetida(f.cor) ? `${f.cor}, ${f.marca}` : f.cor,
    hex: hexDoRolo(f),
    material: f.material,
    custoPorGrama: custoPorGrama(f.precoPagoCents, f.freteCents, f.pesoLiquidoG),
    pesoRestanteG: f.pesoRestanteG,
    acabado: f.status !== "ativo",
  }));

  return {
    rolos,
    paraCasar: filamentos as RoloParaCasar[],
    alertaEstoqueG: config?.alertaEstoqueG ?? 150,
    temImpressora: Boolean(impressora),
    maquina: {
      custoKwh: config?.custoKwh ?? 0,
      usarDepreciacao: config?.usarDepreciacao ?? false,
      potenciaMediaW: impressora?.potenciaMediaW ?? 0,
      valorCompraCents: impressora?.valorCompraCents ?? null,
      vidaUtilHoras: impressora?.vidaUtilHoras ?? null,
      custoManutencaoHoraCents: impressora?.custoManutencaoHoraCents ?? 0,
    } satisfies MaquinaDaFila,
  };
}
type ContextoInterno = Awaited<ReturnType<typeof getContexto>>;

type ArquivoDoBanco = Prisma.ArquivoGetPayload<object>;

function resumirArquivo(a: ArquivoDoBanco, ctx: ContextoInterno) {
  const partes = lerPartes(a.partes);
  const rolos = partes.map((p) => acharRolo(p, a.material, ctx.paraCasar)?.id ?? null);
  const custo = custoPrevisto(partes, rolos, a.tempoHoras, ctx.rolos, ctx.maquina);
  return {
    id: a.id,
    nome: nomeLegivel(a.nome),
    arquivo: a.nome,
    miniatura: a.miniatura ? `/api/miniatura/${a.miniatura}` : null,
    fatiado: a.fatiado,
    antigo: a.antigo,
    sumiu: a.sumiu,
    naPasta: a.caminho !== null && !a.sumiu,
    tempoHoras: a.tempoHoras,
    gramas: a.gramas,
    partes: partes.map((p) => ({ gramas: p.gramas, aposPausa: p.aposPausa })),
    rolos,
    custoCents: custo.cents,
    custoEstimado: custo.estimado,
    modificadoEm: a.modificadoEm,
  };
}
export type ArquivoResumido = ReturnType<typeof resumirArquivo>;

const COM_ARQUIVO = {
  arquivo: { include: { produto: { select: { id: true, nome: true } } } },
  lista: { select: { id: true, nome: true } },
  impressao: {
    select: { id: true, data: true, status: true, custoTotalCents: true },
  },
} as const;

type TrabalhoDoBanco = Prisma.TrabalhoGetPayload<{ include: typeof COM_ARQUIVO }>;

function resumirTrabalho(t: TrabalhoDoBanco, ctx: ContextoInterno) {
  return {
    id: t.id,
    estado: t.estado,
    arquivo: resumirArquivo(t.arquivo, ctx),
    modelo: t.arquivo.produto,
    lista: t.lista,
    impressao: t.impressao,
    data: dataDaImpressao(t.estado, t.arquivo.modificadoEm),
  };
}
export type ItemDaFila = ReturnType<typeof resumirTrabalho>;

export type ModeloOpt = { id: string; nome: string };

function getModelosOpt(): Promise<ModeloOpt[]> {
  return prisma.produto.findMany({
    where: { ativo: true },
    orderBy: { nome: "asc" },
    select: { id: true, nome: true },
  });
}

export async function getInicio() {
  const [ctx, trabalhos, ultimas, modelos] = await Promise.all([
    getContexto(),
    prisma.trabalho.findMany({
      where: { estado: { in: ["novo", "fila"] } },
      include: COM_ARQUIVO,
      orderBy: [{ criadoEm: "asc" }, { arquivo: { nome: "asc" } }],
    }),
    prisma.impressao.findMany({
      orderBy: [{ criadoEm: "desc" }],
      take: 6,
      select: {
        id: true,
        nome: true,
        data: true,
        status: true,
        custoTotalCents: true,
        miniatura: true,
        foto: true,
      },
    }),
    getModelosOpt(),
  ]);

  const novos = trabalhos.filter((t) => t.estado === "novo");
  const fila = trabalhos
    .filter((t) => t.estado === "fila")
    .map((t) => resumirTrabalho(t, ctx));

  return {
    contexto: { rolos: ctx.rolos, maquina: ctx.maquina } satisfies Contexto,
    modelos,
    temImpressora: ctx.temImpressora,
    alertaEstoqueG: ctx.alertaEstoqueG,
    recentes: novos
      .filter((t) => ehRecente(t.arquivo.modificadoEm))
      .sort((a, b) => b.arquivo.modificadoEm.getTime() - a.arquivo.modificadoEm.getTime())
      .map((t) => resumirTrabalho(t, ctx)),
    aRecuperar: novos.filter((t) => !ehRecente(t.arquivo.modificadoEm)).length,
    fila,
    precisa: Object.fromEntries(
      filamentoNecessario(
        fila.map((t) => ({ partes: t.arquivo.partes, escolhidos: t.arquivo.rolos })),
      ).porRolo,
    ),
    ultimas,
  };
}

export async function getRecuperar() {
  const [ctx, trabalhos] = await Promise.all([
    getContexto(),
    prisma.trabalho.findMany({ where: { estado: "novo" }, include: COM_ARQUIVO }),
  ]);
  return {
    contexto: { rolos: ctx.rolos, maquina: ctx.maquina } satisfies Contexto,
    temImpressora: ctx.temImpressora,
    itens: trabalhos
      .sort((a, b) => b.arquivo.modificadoEm.getTime() - a.arquivo.modificadoEm.getTime())
      .map((t) => resumirTrabalho(t, ctx)),
  };
}

/* ------------------------------------------------------------------ *
 * Catálogo
 * ------------------------------------------------------------------ */

function urlDoRender(imagem: { nome: string; versao: number }): string {
  return `/api/render/${imagem.versao}/${encodeURIComponent(imagem.nome)}`;
}

/** Os renders de cada fonte, com o que tem o nome exato dela na frente. */
function rendersPorFonte(fontes: string[]): Map<string, { nome: string; url: string }[]> {
  const mapa = new Map<string, { nome: string; url: string }[]>();
  for (const img of imagensDaPasta()) {
    const base = img.nome.replace(/\.\w+$/, "");
    const fonte = fonteDoArquivo(base, fontes);
    if (!fonte) continue;
    const lista = mapa.get(fonte) ?? [];
    const item = { nome: img.nome, url: urlDoRender(img) };
    if (base.toLowerCase() === fonte.toLowerCase()) lista.unshift(item);
    else lista.push(item);
    mapa.set(fonte, lista);
  }
  return mapa;
}

export type Capa = { src: string; tipo: "foto" | "render" | "placa" } | null;

function escolherCapa(
  modelo: { foto: string | null; capa: string | null },
  renders: { nome: string; url: string }[],
  arquivos: { miniatura: string | null; tempoHoras: number }[],
): Capa {
  if (modelo.foto) return { src: modelo.foto, tipo: "foto" };
  const render = renders.find((r) => r.nome === modelo.capa) ?? renders[0];
  if (render) return { src: render.url, tipo: "render" };
  // A maior placa costuma ser o corpo da peça; a menor, um detalhe.
  const placa = [...arquivos]
    .filter((a) => a.miniatura)
    .sort((a, b) => b.tempoHoras - a.tempoHoras)[0];
  return placa ? { src: `/api/miniatura/${placa.miniatura}`, tipo: "placa" } : null;
}

export async function getCatalogo() {
  const [produtos, soltos, ctx] = await Promise.all([
    prisma.produto.findMany({
      where: { ativo: true },
      orderBy: { nome: "asc" },
      include: {
        arquivos: { where: { antigo: false, sumiu: false } },
        impressoes: { select: { data: true, status: true } },
      },
    }),
    prisma.arquivo.findMany({
      where: { produtoId: null, sumiu: false, antigo: false },
      orderBy: { nome: "asc" },
    }),
    getContexto(),
  ]);

  const renders = rendersPorFonte(produtos.flatMap((p) => p.fonte ?? []));

  const modelos = produtos.map((p) => {
    const arquivos = p.arquivos.map((a) => resumirArquivo(a, ctx));
    const prontos = arquivos.filter((a) => a.fatiado);
    const cores = p.arquivos
      .flatMap((a) => lerPartes(a.partes))
      .flatMap((x) => (x.corHex ? [familiaDoHex(x.corHex)] : []));
    const certas = p.impressoes.filter((i) => i.status !== "falha");
    return {
      id: p.id,
      nome: p.nome,
      categoria: p.categoria,
      capa: escolherCapa(p, renders.get(p.fonte ?? "") ?? [], p.arquivos),
      prontos: prontos.length,
      semFatiar: arquivos.length - prontos.length,
      tempoHoras: prontos.reduce((s, a) => s + a.tempoHoras, 0),
      custoCents: prontos.reduce((s, a) => s + a.custoCents, 0),
      impressoes: certas.length,
      /** O último arquivo fatiado: o que é novo aparece primeiro. */
      mexidoEm: Math.max(0, ...p.arquivos.map((a) => a.modificadoEm.getTime())),
      busca: [
        p.nome,
        p.categoria,
        p.fonte,
        p.descricao,
        ...p.arquivos.map((a) => a.nome),
        ...new Set(cores),
      ].join(" "),
    };
  });

  // Com arquivo pronto na frente, do mais novo para o mais velho; depois os que
  // ainda são só fonte.
  modelos.sort(
    (a, b) =>
      Number(b.prontos > 0) - Number(a.prontos > 0) ||
      (a.prontos > 0 ? b.mexidoEm - a.mexidoEm : a.nome.localeCompare(b.nome, "pt-BR")),
  );

  const levas = new Map<string, typeof soltos>();
  for (const a of soltos) {
    const leva = levaDoArquivo(a.nome);
    levas.set(leva, [...(levas.get(leva) ?? []), a]);
  }

  return {
    modelos,
    semModelo: [...levas].map(([leva, arquivos]) => ({
      leva,
      nome: nomeLegivel(leva),
      arquivos: arquivos.map((a) => ({
        id: a.id,
        nome: nomeLegivel(a.nome),
        miniatura: a.miniatura ? `/api/miniatura/${a.miniatura}` : null,
      })),
    })),
    opcoes: produtos.map((p) => ({ id: p.id, nome: p.nome })),
  };
}
export type Catalogo = Awaited<ReturnType<typeof getCatalogo>>;

export async function getModelo(id: string) {
  const p = await prisma.produto.findUnique({
    where: { id },
    include: {
      arquivos: { orderBy: [{ antigo: "asc" }, { nome: "asc" }] },
      impressoes: {
        orderBy: { data: "desc" },
        include: { consumos: { include: { filamento: true } } },
      },
      _count: { select: { projetos: true, vendaItens: true } },
    },
  });
  if (!p) return null;

  const [ctx, abertos, listas, fontes, categorias] = await Promise.all([
    getContexto(),
    prisma.trabalho.findMany({
      where: { estado: "fila", arquivo: { produtoId: id } },
      select: { arquivoId: true },
    }),
    prisma.lista.findMany({
      where: { arquivada: false },
      orderBy: { criadoEm: "desc" },
      select: { id: true, nome: true },
    }),
    prisma.produto.findMany({
      where: { fonte: { not: null } },
      select: { fonte: true },
    }),
    prisma.produto.findMany({
      where: { categoria: { not: null } },
      distinct: ["categoria"],
      orderBy: { categoria: "asc" },
      select: { categoria: true },
    }),
  ]);

  const renders = p.fonte
    ? (rendersPorFonte(fontes.map((f) => f.fonte!)).get(p.fonte) ?? [])
    : [];
  const naFila = new Set(abertos.map((t) => t.arquivoId));

  return {
    id: p.id,
    nome: p.nome,
    descricao: p.descricao,
    categoria: p.categoria,
    origem: p.origem,
    fonte: p.fonte,
    ativo: p.ativo,
    foto: p.foto,
    precoTabelaCents: p.precoTabelaCents,
    vendido: p._count.projetos > 0 || p._count.vendaItens > 0,
    capa: escolherCapa(p, renders, p.arquivos.filter((a) => !a.antigo)),
    renders,
    arquivos: p.arquivos.map((a) => ({
      ...resumirArquivo(a, ctx),
      naFila: naFila.has(a.id),
      vezes: p.impressoes.filter((i) => i.arquivoId === a.id && i.status !== "falha")
        .length,
    })),
    impressoes: p.impressoes,
    rolos: ctx.rolos,
    listas,
    categorias: categorias.map((c) => c.categoria!),
  };
}

/* ------------------------------------------------------------------ *
 * Listas
 * ------------------------------------------------------------------ */

export async function getListas() {
  const listas = await prisma.lista.findMany({
    orderBy: [{ arquivada: "asc" }, { criadoEm: "desc" }],
    include: {
      itens: {
        where: { estado: { not: "dispensado" } },
        orderBy: { criadoEm: "asc" },
        include: {
          arquivo: { select: { miniatura: true, tempoHoras: true } },
          impressao: { select: { custoTotalCents: true } },
        },
      },
    },
  });

  return listas.map((l) => {
    const feitos = l.itens.filter((i) => i.estado === "feito");
    const faltam = l.itens.filter((i) => i.estado !== "feito");
    return {
      id: l.id,
      nome: l.nome,
      nota: l.nota,
      arquivada: l.arquivada,
      total: l.itens.length,
      feitos: feitos.length,
      faltamHoras: faltam.reduce((s, i) => s + i.arquivo.tempoHoras, 0),
      gastoCents: feitos.reduce((s, i) => s + (i.impressao?.custoTotalCents ?? 0), 0),
      miniaturas: [...faltam, ...feitos]
        .flatMap((i) => (i.arquivo.miniatura ? [`/api/miniatura/${i.arquivo.miniatura}`] : []))
        .slice(0, 5),
    };
  });
}

export async function getLista(id: string) {
  const lista = await prisma.lista.findUnique({
    where: { id },
    include: {
      itens: {
        where: { estado: { not: "dispensado" } },
        include: COM_ARQUIVO,
        orderBy: [{ criadoEm: "asc" }, { arquivo: { nome: "asc" } }],
      },
    },
  });
  if (!lista) return null;

  const [ctx, arquivos, modelos] = await Promise.all([
    getContexto(),
    prisma.arquivo.findMany({
      where: { fatiado: true, antigo: false, sumiu: false },
      orderBy: { modificadoEm: "desc" },
      include: { produto: { select: { nome: true } } },
    }),
    getModelosOpt(),
  ]);

  const itens = lista.itens.map((t) => resumirTrabalho(t, ctx));
  const faltam = itens.filter((i) => i.estado !== "feito");
  const { porRolo, semRolo } = filamentoNecessario(
    faltam.map((i) => ({ partes: i.arquivo.partes, escolhidos: i.arquivo.rolos })),
  );
  const jaEsta = new Set(faltam.map((i) => i.arquivo.id));

  return {
    id: lista.id,
    nome: lista.nome,
    nota: lista.nota,
    arquivada: lista.arquivada,
    contexto: { rolos: ctx.rolos, maquina: ctx.maquina } satisfies Contexto,
    modelos,
    faltam,
    feitos: itens.filter((i) => i.estado === "feito"),
    material: ctx.rolos
      .filter((r) => porRolo.has(r.id))
      .map((r) => ({ ...r, precisa: porRolo.get(r.id)! })),
    semRolo,
    disponiveis: arquivos
      .filter((a) => !jaEsta.has(a.id))
      .map((a) => ({
        id: a.id,
        nome: nomeLegivel(a.nome),
        modelo: a.produto?.nome ?? null,
        miniatura: a.miniatura ? `/api/miniatura/${a.miniatura}` : null,
        tempoHoras: a.tempoHoras,
        busca: `${a.nome} ${a.produto?.nome ?? ""}`,
      })),
  };
}
