/**
 * Variações: o mesmo .scad com outro nome ou outra medida.
 *
 * O STL vai para `variacoes/<fonte>/`, dentro do Calc3D, porque na pasta dos
 * modelos ele só lê. A leitura da pasta também olha ali: o 3MF fatiado que for
 * salvo ao lado do STL aparece no Início, já ligado ao modelo.
 */

import { mkdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { abrirNoBambuStudio } from "./bambu";
import { prisma } from "./db";
import { Cancelado, ErroOpenScad, exportarStl } from "./openscad";
import { caminhoDaPasta, dentroDaPasta, VARIACOES } from "./pasta";
import {
  conferirValores,
  lerParametros,
  nomeDeArquivo,
  nomeSugerido,
  type Parametro,
  type Valores,
} from "./scad";
import { medirStl, type Medidas } from "./stl";

/** Cada conta ocupa um núcleo por minutos, e a pessoa segue usando a máquina. */
const AO_MESMO_TEMPO = 2;

type Pedido = { id: string; scad: string; valores: Valores; saida: string; abrir: boolean };

type Estado = {
  espera: Pedido[];
  rodando: Map<string, AbortController>;
};

// Mesmo motivo do cliente do Prisma: em dev o módulo recarrega a cada edição.
const guardado = globalThis as unknown as { calc3dVariacoes?: Estado };
const estado: Estado = (guardado.calc3dVariacoes ??= { espera: [], rodando: new Map() });

export type Fonte = { caminho: string; parametros: Parametro[] };

export async function lerFonte(fonte: string): Promise<Fonte | null> {
  const pasta = await caminhoDaPasta();
  if (!pasta) return null;
  const caminho = path.join(/* turbopackIgnore: true */ pasta, "src", `${fonte}.scad`);
  const texto = await readFile(caminho, "utf8").catch(() => null);
  return texto === null ? null : { caminho, parametros: lerParametros(texto) };
}

/** A fonte do modelo e os valores já conferidos contra ela. */
export async function prepararVariacao(
  produtoId: string,
  pedido: unknown,
): Promise<{ erro: string } | (Fonte & { nomeFonte: string; valores: Valores })> {
  const produto = await prisma.produto.findUnique({
    where: { id: produtoId },
    select: { fonte: true },
  });
  const fonte = produto?.fonte ? await lerFonte(produto.fonte) : null;
  if (!produto?.fonte || !fonte) {
    return { erro: "O arquivo .scad deste modelo não está mais na pasta." };
  }
  const conferido = conferirValores(fonte.parametros, pedido);
  if ("erro" in conferido) return conferido;
  return { nomeFonte: produto.fonte, ...fonte, valores: conferido.valores };
}

export async function criarVariacao(
  produtoId: string,
  pedido: unknown,
  nomePedido: string,
  abrir: boolean,
): Promise<{ id: string } | { erro: string }> {
  const p = await prepararVariacao(produtoId, pedido);
  if (!("caminho" in p)) return p;
  const { nomeFonte, caminho, parametros, valores } = p;

  const daPeca = parametros.find((x) => x.papel === "peca");
  const peca = daPeca ? String(valores[daPeca.nome] ?? daPeca.valor) : null;
  const nome = nomePedido.trim().slice(0, 60) || nomeSugerido(parametros, valores) || "Original";

  // Começa sempre pelo nome da fonte: é por ele que o 3MF acha o modelo, mesmo
  // se for salvo em outra pasta.
  const base = [nomeFonte, nomeDeArquivo(nome), peca && nomeDeArquivo(peca)]
    .filter(Boolean)
    .join("_");
  const relativo = await caminhoLivre(`${VARIACOES}/${nomeFonte}/${base}`);
  const saida = await dentroDaPasta(relativo);
  if (!saida) return { erro: "Não achei onde guardar a variação." };
  await mkdir(path.dirname(saida), { recursive: true });

  const { id } = await prisma.variacao.create({
    data: { produtoId, nome, peca, arquivo: relativo, valores: JSON.stringify(valores) },
  });
  estado.espera.push({ id, scad: caminho, valores, saida, abrir });
  andar();
  return { id };
}

/** "x.stl", "x_2.stl"...: nunca grava por cima do que já existe. */
async function caminhoLivre(base: string): Promise<string> {
  for (let n = 1; ; n++) {
    const relativo = `${base}${n === 1 ? "" : `_${n}`}.stl`;
    const noDisco = await dentroDaPasta(relativo);
    const ocupado =
      (await prisma.variacao.findUnique({ where: { arquivo: relativo } })) ||
      (noDisco && (await stat(noDisco).catch(() => null)));
    if (!ocupado) return relativo;
  }
}

function andar() {
  while (estado.rodando.size < AO_MESMO_TEMPO && estado.espera.length > 0) {
    const pedido = estado.espera.shift()!;
    const controle = new AbortController();
    estado.rodando.set(pedido.id, controle);
    void gerar(pedido, controle.signal)
      .catch((e) => console.error("Variação não registrada:", e))
      .finally(() => {
        estado.rodando.delete(pedido.id);
        andar();
      });
  }
}

async function gerar(pedido: Pedido, sinal: AbortSignal) {
  const inicio = Date.now();
  // Só fica pronta com o arquivo inteiro: `updateMany` porque a pessoa pode
  // ter excluído a variação enquanto a conta rodava.
  const anotar = (data: { estado: string; erro?: string; segundos?: number } & Dimensoes) =>
    prisma.variacao.updateMany({ where: { id: pedido.id }, data });

  try {
    await exportarStl(pedido.scad, pedido.valores, pedido.saida, sinal);
    const medidas = medirStl(new Uint8Array(await readFile(pedido.saida)));
    if (!medidas) throw new ErroOpenScad("O arquivo gerado saiu vazio.");
    await anotar({
      estado: "pronta",
      segundos: Math.round((Date.now() - inicio) / 1000),
      ...dimensoes(medidas),
    });
    if (pedido.abrir) await abrirNoBambuStudio(pedido.saida);
  } catch (e) {
    await rm(pedido.saida, { force: true });
    await anotar({
      estado: "erro",
      erro:
        e instanceof Cancelado
          ? "Cancelada."
          : e instanceof ErroOpenScad
            ? e.message
            : "Não consegui gravar o arquivo.",
    });
  }
}

type Dimensoes = { larguraMm?: number; profundidadeMm?: number; alturaMm?: number };
const dimensoes = (m: Medidas): Dimensoes => ({
  larguraMm: m.x,
  profundidadeMm: m.y,
  alturaMm: m.z,
});

export async function pararVariacao(id: string) {
  const controle = estado.rodando.get(id);
  if (controle) return controle.abort();
  const i = estado.espera.findIndex((p) => p.id === id);
  if (i >= 0) {
    estado.espera.splice(i, 1);
    await prisma.variacao.updateMany({
      where: { id },
      data: { estado: "erro", erro: "Cancelada." },
    });
  }
}

export type VariacaoResumida = {
  id: string;
  nome: string;
  peca: string | null;
  arquivo: string;
  valores: Valores;
  estado: "espera" | "gerando" | "pronta" | "sumiu" | "erro";
  erro: string | null;
  medidas: Medidas | null;
  segundos: number | null;
  criadoEm: Date;
};

export async function getVariacoes(produtoId: string): Promise<VariacaoResumida[]> {
  const linhas = await prisma.variacao.findMany({
    where: { produtoId },
    orderBy: { criadoEm: "desc" },
  });
  return Promise.all(
    linhas.map(async (v) => {
      const andamento = estado.rodando.has(v.id)
        ? "gerando"
        : estado.espera.some((p) => p.id === v.id)
          ? "espera"
          : null;
      // Ficou "gerando" no banco e ninguém está gerando: o Calc3D foi fechado
      // no meio. (Relê porque pode ter terminado entre a consulta e agora.)
      if (v.estado === "gerando" && !andamento) {
        await prisma.variacao.updateMany({
          where: { id: v.id, estado: "gerando" },
          data: { estado: "erro", erro: "Interrompida: o Calc3D foi fechado antes do fim." },
        });
        v = (await prisma.variacao.findUnique({ where: { id: v.id } })) ?? v;
      }
      const caminho = v.estado === "pronta" ? await dentroDaPasta(v.arquivo) : null;
      const sumiu =
        v.estado === "pronta" && !(caminho && (await stat(caminho).catch(() => null)));
      return {
        id: v.id,
        nome: v.nome,
        peca: v.peca,
        arquivo: v.arquivo,
        valores: JSON.parse(v.valores) as Valores,
        estado: sumiu ? "sumiu" : ((andamento ?? v.estado) as VariacaoResumida["estado"]),
        erro: v.erro,
        medidas:
          v.larguraMm !== null && v.profundidadeMm !== null && v.alturaMm !== null
            ? { x: v.larguraMm, y: v.profundidadeMm, z: v.alturaMm }
            : null,
        segundos: v.segundos,
        criadoEm: v.criadoEm,
      };
    }),
  );
}
