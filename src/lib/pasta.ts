/**
 * A pasta dos modelos (Modelagem3d): fontes .scad, 3MF fatiados e renders.
 *
 * O Calc3D só LÊ. Nada aqui grava, move ou apaga arquivo de lá: quem manda na
 * pasta é a pessoa e o gerador de modelos, e o banco acompanha.
 *
 * Junto com ela é lida a pasta das variações, que é do Calc3D: os STL gerados aqui
 * e os 3MF fatiados a partir deles (ver lib/variacoes.ts).
 *
 * A leitura roda ao abrir as telas. Fica barata porque só abre o 3MF que mudou de
 * tamanho ou data desde a última vez; os outros custam um `stat` cada.
 */

import { createHash } from "node:crypto";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { prisma } from "./db";
import {
  categoriasDasFontes,
  descricaoDoFonte,
  fonteDoArquivo,
  levaDoArquivo,
  nomeBase,
  nomeLegivel,
  tituloDaDescricao,
} from "./nomes";
import { lerPartes, lerTresMf, type LeituraTresMf, type ParteImpressa } from "./tresmf";
import type { Bytes } from "./zip";

export type ResultadoLeitura = {
  /** Null quando a pasta não existe: a tela explica como apontar outra. */
  pasta: string | null;
  novos: number;
  alterados: number;
  /** Arquivos que não deu para abrir (ex.: ainda sendo gravados). */
  ilegiveis: string[];
};

type Imagem = { nome: string; versao: number };

type Estado = {
  emAndamento: Promise<ResultadoLeitura> | null;
  ultima: { em: number; resultado: ResultadoLeitura } | null;
  imagens: Imagem[];
};

// Mesmo motivo do cliente do Prisma: em dev o módulo recarrega a cada edição.
const guardado = globalThis as unknown as { calc3dPasta?: Estado };
const estado: Estado = (guardado.calc3dPasta ??= {
  emAndamento: null,
  ultima: null,
  imagens: [],
});

/** Uma tela que abre várias consultas não relê a pasta para cada uma. */
const INTERVALO_MS = 2000;

const IGNORAR = () => [] as string[];

export async function caminhoDaPasta(): Promise<string | null> {
  const config = await prisma.configuracao.findUnique({
    where: { id: 1 },
    select: { pastaModelos: true },
  });
  const pasta =
    config?.pastaModelos ||
    path.join(/* turbopackIgnore: true */ process.cwd(), "..", "Modelagem3d");
  return (await ehPasta(pasta)) ? pasta : null;
}

export async function ehPasta(caminho: string): Promise<boolean> {
  return stat(/* turbopackIgnore: true */ caminho).then(
    (s) => s.isDirectory(),
    () => false,
  );
}

/** Os renders da última leitura, para escolher capa sem ir ao disco de novo. */
export function imagensDaPasta(): Imagem[] {
  return estado.imagens;
}

/** Começo dos caminhos guardados no banco que são da pasta das variações. */
export const VARIACOES = "variacoes";

/** Não é a pasta dos modelos: naquela o Calc3D não grava. */
function pastaDasVariacoes(): string {
  return (
    process.env.CALC3D_VARIACOES ??
    path.join(/* turbopackIgnore: true */ process.cwd(), VARIACOES)
  );
}

function noDiscoDe(pasta: string, caminho: string): string {
  const daVariacao = caminho.startsWith(`${VARIACOES}/`);
  return path.resolve(
    /* turbopackIgnore: true */ daVariacao ? pastaDasVariacoes() : pasta,
    daVariacao ? caminho.slice(VARIACOES.length + 1) : caminho,
  );
}

/** Caminho no disco de um arquivo conhecido, sem deixar escapar da pasta. */
export async function dentroDaPasta(relativo: string): Promise<string | null> {
  const pasta = await caminhoDaPasta();
  if (!pasta) return null;
  const alvo = noDiscoDe(pasta, relativo);
  const raiz = relativo.startsWith(`${VARIACOES}/`) ? pastaDasVariacoes() : pasta;
  return alvo.startsWith(path.resolve(raiz) + path.sep) ? alvo : null;
}

export function sincronizarPasta(forcar = false): Promise<ResultadoLeitura> {
  if (estado.emAndamento) return estado.emAndamento;
  if (!forcar && estado.ultima && Date.now() - estado.ultima.em < INTERVALO_MS) {
    return Promise.resolve(estado.ultima.resultado);
  }

  estado.emAndamento = ler()
    .then((resultado) => {
      estado.ultima = { em: Date.now(), resultado };
      return resultado;
    })
    .finally(() => {
      estado.emAndamento = null;
    });
  return estado.emAndamento;
}

type NoDisco = { caminho: string; tamanho: number; mtime: number };
type Lido = NoDisco & { leitura: LeituraTresMf; hash: string };

async function listarTresMf(base: string, prefixo: string): Promise<NoDisco[]> {
  const nomes = await readdir(base, { recursive: true }).catch(IGNORAR);
  const achados = await Promise.all(
    nomes
      .filter((n) => /\.3mf$/i.test(n))
      .map(async (n) => {
        const s = await stat(path.join(base, n)).catch(() => null);
        return s?.isFile()
          ? {
              caminho: `${prefixo}/${n.split(path.sep).join("/")}`,
              tamanho: s.size,
              mtime: Math.trunc(s.mtimeMs),
            }
          : null;
      }),
  );
  return achados.filter((a): a is NoDisco => a !== null);
}

export function sha1(bytes: Uint8Array): string {
  return createHash("sha1").update(bytes).digest("hex");
}

/** O rolo já escolhido continua valendo quando o arquivo é refatiado. */
function herdarRolos(novas: ParteImpressa[], json: string | undefined): ParteImpressa[] {
  const antigas = json ? lerPartes(json) : [];
  if (antigas.length !== novas.length) return novas;
  return novas.map((p, i) => ({ ...p, filamentoId: antigas[i].filamentoId }));
}

export function ehAntigo(caminho: string): boolean {
  return /(^|\/)[^/]*antig[oa]s?\//i.test(caminho);
}

async function ler(): Promise<ResultadoLeitura> {
  const pasta = await caminhoDaPasta();
  // Pasta fora do ar (HD externo, nome trocado) não é "todos os arquivos
  // sumiram": sai sem tocar em nada.
  if (!pasta) return { pasta: null, novos: 0, alterados: 0, ilegiveis: [] };

  const [fontesBrutas, imagens, dosModelos, dasVariacoes, registros] = await Promise.all([
    readdir(path.join(pasta, "src")).catch(IGNORAR),
    readdir(path.join(pasta, "renders")).catch(IGNORAR),
    listarTresMf(path.join(pasta, "stl"), "stl"),
    listarTresMf(pastaDasVariacoes(), VARIACOES),
    prisma.arquivo.findMany({ where: { caminho: { not: null } } }),
  ]);

  const noDisco = [...dosModelos, ...dasVariacoes];

  estado.imagens = (
    await Promise.all(
      imagens
        .filter((n) => /\.(png|jpe?g|webp)$/i.test(n))
        .map(async (nome) => ({
          nome,
          versao: await stat(path.join(pasta, "renders", nome)).then(
            (s) => Math.trunc(s.mtimeMs),
            () => 0,
          ),
        })),
    )
  ).filter((i) => i.versao > 0);

  const fontes = fontesBrutas
    .filter((n) => /\.scad$/i.test(n))
    .map((n) => n.replace(/\.scad$/i, ""));
  await criarModelos(pasta, fontes);

  const porCaminho = new Map(registros.map((r) => [r.caminho!, r]));
  const mudou = noDisco.filter((a) => {
    const r = porCaminho.get(a.caminho);
    return !r || r.tamanhoBytes !== a.tamanho || r.modificadoEm.getTime() !== a.mtime;
  });

  const ilegiveis: string[] = [];
  const lidos: Lido[] = [];
  // Um de cada vez: cada 3MF abre um G-code de vários MB, e a primeira leitura
  // passa por todos.
  for (const a of mudou) {
    try {
      const bytes = new Uint8Array(await readFile(noDiscoDe(pasta, a.caminho))) as Bytes;
      const leitura = await lerTresMf(bytes);
      lidos.push({ ...a, leitura, hash: leitura.hash ?? sha1(bytes) });
    } catch {
      // Pego no meio da gravação, ou corrompido. Não vira registro, então a
      // próxima leitura tenta de novo.
      ilegiveis.push(a.caminho);
    }
  }

  const presentes = new Set(noDisco.map((a) => a.caminho));
  const { novos, alterados } = await gravar(lidos, registros, presentes);
  await ligarModelos(fontes);

  return { pasta, novos, alterados, ilegiveis };
}

/** Cada .scad é um modelo do catálogo. Só cria: nome e capa são da pessoa. */
async function criarModelos(pasta: string, fontes: string[]) {
  const existentes = await prisma.produto.findMany({
    select: { fonte: true, nome: true },
  });
  const conhecidas = new Set(existentes.map((p) => p.fonte));
  const novas = fontes.filter((f) => !conhecidas.has(f));
  if (novas.length === 0) return;

  const categorias = categoriasDasFontes(fontes);
  const lidas = await Promise.all(
    novas.map(async (fonte) => {
      const texto = await readFile(
        path.join(pasta, "src", `${fonte}.scad`),
        "utf8",
      ).catch(() => "");
      const descricao = descricaoDoFonte(texto);
      return { fonte, descricao, titulo: tituloDaDescricao(descricao) };
    }),
  );

  // Versões da mesma peça costumam abrir com a mesma frase ("Grip gamer — Galaxy
  // A35", "Grip gamer — Galaxy A55"); aí o nome do arquivo é que as distingue.
  const vezes = new Map<string, number>();
  for (const nome of [...existentes.map((p) => p.nome), ...lidas.map((l) => l.titulo)]) {
    if (nome) vezes.set(nome.toLowerCase(), (vezes.get(nome.toLowerCase()) ?? 0) + 1);
  }

  for (const { fonte, descricao, titulo } of lidas) {
    const nome =
      titulo && vezes.get(titulo.toLowerCase()) === 1 ? titulo : nomeLegivel(fonte);
    await prisma.produto.upsert({
      where: { fonte },
      update: {},
      create: {
        nome,
        descricao,
        fonte,
        origem: "pasta",
        categoria: categorias.get(fonte) ?? null,
      },
    });
  }
}

type Registro = Awaited<ReturnType<typeof prisma.arquivo.findMany>>[number];

async function gravar(lidos: Lido[], registros: Registro[], presentes: Set<string>) {
  const porCaminho = new Map(registros.map((r) => [r.caminho!, r]));
  const hashAgora = new Map(registros.map((r) => [r.caminho!, r.hash]));
  for (const l of lidos) hashAgora.set(l.caminho, l.hash);

  // Mudou de lugar? O registro (e o histórico dele) vai junto. É o caso de
  // guardar a versão anterior em "_antigos" e fatiar outra com o mesmo nome: o
  // conteúdo antigo é que se mudou, e o arquivo no lugar dele é novo.
  const movidos = new Map<string, Registro>();
  const usados = new Set<string>();
  for (const l of lidos) {
    if (porCaminho.get(l.caminho)?.hash === l.hash) continue;
    const origem = registros.find(
      (r) =>
        r.hash === l.hash &&
        r.caminho !== l.caminho &&
        !usados.has(r.id) &&
        (!presentes.has(r.caminho!) || hashAgora.get(r.caminho!) !== r.hash),
    );
    if (origem) {
      movidos.set(l.caminho, origem);
      usados.add(origem.id);
    }
  }

  const sumidos = registros.filter(
    (r) => !presentes.has(r.caminho!) && !usados.has(r.id) && !r.sumiu,
  );
  const voltaram = registros.filter((r) => presentes.has(r.caminho!) && r.sumiu);
  if (lidos.length === 0 && sumidos.length === 0 && voltaram.length === 0) {
    return { novos: 0, alterados: 0 };
  }

  let novos = 0;
  let alterados = 0;

  await prisma.$transaction(
    async (tx) => {
      // Primeiro libera os caminhos, que são únicos.
      for (const r of movidos.values()) {
        await tx.arquivo.update({ where: { id: r.id }, data: { caminho: null } });
      }

      for (const l of lidos) {
        const noLugar = porCaminho.get(l.caminho);
        const movido = movidos.get(l.caminho);
        const atual = movido ?? (noLugar && !usados.has(noLugar.id) ? noLugar : undefined);

        const { leitura } = l;
        const miniatura = leitura.miniatura ? sha1(leitura.miniatura) : null;
        if (miniatura) {
          await tx.miniatura.upsert({
            where: { hash: miniatura },
            update: {},
            create: { hash: miniatura, png: leitura.miniatura! },
          });
        }

        const antigo = ehAntigo(l.caminho);
        const dados = {
          caminho: l.caminho,
          nome: l.caminho.split("/").pop()!,
          hash: l.hash,
          tamanhoBytes: l.tamanho,
          modificadoEm: new Date(l.mtime),
          fatiado: leitura.fatiado,
          tempoHoras: leitura.dados.tempoHoras ?? 0,
          gramas: leitura.partes.reduce((s, p) => s + p.gramas, 0),
          material: leitura.material,
          partes: JSON.stringify(
            herdarRolos(leitura.partes, (atual ?? noLugar)?.partes),
          ),
          miniatura,
          antigo,
          sumiu: false,
        };

        const conteudoNovo = !atual || atual.hash !== l.hash;
        const salvo = atual
          ? await tx.arquivo.update({ where: { id: atual.id }, data: dados })
          : await tx.arquivo.create({
              data: { ...dados, produtoId: noLugar?.produtoId ?? null },
            });
        if (atual) alterados++;
        else novos++;

        // Conteúdo novo e pronto para imprimir vira a pergunta da tela Início.
        if (conteudoNovo && leitura.fatiado && !antigo) {
          const aberto = await tx.trabalho.findFirst({
            where: { arquivoId: salvo.id, estado: { in: ["novo", "fila"] } },
          });
          if (!aberto) await tx.trabalho.create({ data: { arquivoId: salvo.id } });
        }
      }

      for (const r of sumidos) {
        await tx.arquivo.update({ where: { id: r.id }, data: { sumiu: true } });
      }
      for (const r of voltaram) {
        await tx.arquivo.update({ where: { id: r.id }, data: { sumiu: false } });
      }
    },
    { timeout: 30_000 },
  );

  return { novos, alterados };
}

/**
 * Liga os arquivos ainda sem modelo: pelo nome da fonte ou, se a pessoa já ligou
 * um irmão da mesma leva ("fila_1_...", "fila_2_..."), pelo dele.
 */
async function ligarModelos(fontes: string[]) {
  const soltos = await prisma.arquivo.findMany({
    where: { produtoId: null, caminho: { not: null } },
    select: { id: true, nome: true, caminho: true },
  });
  if (soltos.length === 0) return;

  const [modelos, ligados] = await Promise.all([
    prisma.produto.findMany({
      where: { fonte: { not: null } },
      select: { id: true, fonte: true },
    }),
    prisma.arquivo.findMany({
      where: { produtoId: { not: null } },
      orderBy: { modificadoEm: "desc" },
      select: { nome: true, produtoId: true },
    }),
  ]);
  const porFonte = new Map(modelos.map((m) => [m.fonte!, m.id]));

  for (const a of soltos) {
    // Na pasta das variações, a subpasta é a fonte: vale mesmo que a pessoa
    // salve o 3MF com um nome qualquer.
    const [raiz, subpasta] = a.caminho!.split("/");
    const fonte =
      raiz === VARIACOES && porFonte.has(subpasta)
        ? subpasta
        : fonteDoArquivo(a.nome, fontes);
    const leva = levaDoArquivo(a.nome);
    const produtoId =
      (fonte && porFonte.get(fonte)) ??
      (leva !== nomeBase(a.nome).toLowerCase()
        ? ligados.find((l) => levaDoArquivo(l.nome) === leva)?.produtoId
        : null);
    if (!produtoId) continue;
    await prisma.$transaction([
      prisma.arquivo.update({ where: { id: a.id }, data: { produtoId } }),
      // O que já foi impresso deste arquivo antes da ligação entra junto.
      prisma.impressao.updateMany({
        where: { arquivoId: a.id, produtoId: null },
        data: { produtoId },
      }),
    ]);
  }
}
