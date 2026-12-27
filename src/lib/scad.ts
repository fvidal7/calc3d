/**
 * Os parâmetros de um .scad, do jeito que o Customizer do OpenSCAD os lê:
 * `nome = valor; // [opções] explicação`, agrupados por comentários `[Seção]`.
 *
 * Puro, sem `node:`: o servidor lê o arquivo, a tela monta o formulário e os dois
 * usam os mesmos tipos.
 */

export type Valor = string | number | boolean | string[] | number[];

/** Só o que a pessoa mudou em relação ao .scad. */
export type Valores = Record<string, Valor>;

export type Parametro = {
  nome: string;
  rotulo: string;
  dica: string | null;
  secao: string;
  tipo: "texto" | "textos" | "numero" | "numeros" | "simnao" | "opcao" | "cor";
  valor: Valor;
  /** Só em "opcao". */
  opcoes: { valor: string | number; rotulo: string }[];
  /**
   * - peca: qual parte do modelo desenhar
   * - principal: texto ou escolha, o que se muda numa variação
   * - detalhe: medida, letra e cor, que ficam recolhidas por seção
   */
  papel: "peca" | "principal" | "detalhe";
};

const NOMES_DE_PECA = new Set(["parte", "peca", "modo", "part"]);

/** Abreviações que se repetem nos modelos. O resto do nome vai como está. */
const PALAVRAS: Record<string, string> = {
  alt: "altura",
  canto: "canto",
  comp: "comprimento",
  diam: "diâmetro",
  esp: "espessura",
  h: "altura",
  larg: "largura",
  peca: "peça",
  prof: "profundidade",
  tam: "tamanho",
};

export function rotuloDe(nome: string): string {
  const texto = nome
    .split("_")
    .filter(Boolean)
    .map((p) => PALAVRAS[p.toLowerCase()] ?? p)
    .join(" ");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

type Atribuicao = { nome: string; expressao: string; comentario: string; secao: string };

/**
 * Percorre só o topo do arquivo, até o primeiro módulo ou função: dali para baixo
 * é desenho. Anda letra a letra porque ponto e vírgula, barra e colchete também
 * aparecem dentro de textos e comentários.
 */
function atribuicoes(fonte: string): Atribuicao[] {
  const achadas: Atribuicao[] = [];
  let secao = "";
  let comando = "";
  let nivel = 0;
  /** As da linha atual: o comentário no fim dela é delas. */
  let daLinha: Atribuicao[] = [];

  for (let i = 0; i < fonte.length; i++) {
    const c = fonte[i];

    if (c === '"') {
      let j = i + 1;
      while (j < fonte.length && fonte[j] !== '"') j += fonte[j] === "\\" ? 2 : 1;
      comando += fonte.slice(i, j + 1);
      i = j;
    } else if (c === "/" && fonte[i + 1] === "/") {
      const fim = fonte.indexOf("\n", i);
      const texto = fonte.slice(i + 2, fim < 0 ? undefined : fim).trim();
      for (const a of daLinha) a.comentario = texto;
      if (fim < 0) break;
      i = fim - 1;
    } else if (c === "/" && fonte[i + 1] === "*") {
      const fim = fonte.indexOf("*/", i + 2);
      if (fim < 0) break;
      const titulo = fonte.slice(i + 2, fim).match(/^\s*\[([^\]]+)\]\s*$/);
      if (titulo) secao = titulo[1].trim();
      i = fim + 1;
    } else if (c === "\n") {
      if (nivel === 0 && !comando.trim()) daLinha = [];
      comando += " ";
    } else if (c === ";" && nivel === 0) {
      const m = comando.match(/^\s*(\$?[A-Za-z_]\w*)\s*=(?!=)\s*([\s\S]+?)\s*$/);
      if (m) {
        const a = { nome: m[1], expressao: m[2], comentario: "", secao };
        achadas.push(a);
        daLinha.push(a);
      }
      comando = "";
    } else {
      if ("([{".includes(c)) nivel++;
      if (")]}".includes(c)) nivel--;
      comando += c;
      if (/^\s*(module|function)\s$/.test(comando)) break;
      // `include <...>` e `use <...>` não terminam em ponto e vírgula.
      if (c === ">" && /^\s*(include|use)\s*</.test(comando)) comando = "";
    }
  }
  return achadas;
}

const NUMERO = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;

function lerTexto(expressao: string): string | null {
  const m = expressao.match(/^"((?:[^"\\]|\\.)*)"$/s);
  return m
    ? m[1].replace(/\\(.)/gs, (_, c: string) => ({ n: "\n", t: "\t", r: "\r" })[c] ?? c)
    : null;
}

function lerValor(expressao: string): Valor | null {
  if (expressao === "true" || expressao === "false") return expressao === "true";
  if (NUMERO.test(expressao)) return Number(expressao);
  const texto = lerTexto(expressao);
  if (texto !== null) return texto;

  // Lista simples, de números ou de textos. Lista de listas é desenho.
  const lista = expressao.match(/^\[([\s\S]*)\]$/);
  if (!lista) return null;
  const itens = lista[1].match(/"(?:[^"\\]|\\.)*"|[^,\s]+/g) ?? [];
  if (itens.length === 0) return null;
  const textos = itens.map(lerTexto);
  if (textos.every((t) => t !== null)) return textos;
  return itens.every((n) => NUMERO.test(n)) ? itens.map(Number) : null;
}

/** "[a, b]" ou "[1:mãe, 2:irmã]" no começo do comentário. "[0:5:100]" é faixa. */
function lerOpcoes(comentario: string, valor: Valor) {
  const m = comentario.match(/^\[([^\]]*)\]\s*(.*)$/);
  if (!m) return { opcoes: [], resto: comentario };
  const resto = m[2].replace(/^[—–:-]\s*/, "");
  if (typeof valor !== "string" && typeof valor !== "number") return { opcoes: [], resto };
  if (/^\s*[-\d.]+\s*(:\s*[-\d.]+\s*){0,2}$/.test(m[1])) return { opcoes: [], resto };

  const opcoes = m[1]
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean)
    .map((o) => {
      const [chave, ...nome] = o.split(":").map((p) => p.trim());
      const cru = chave.replace(/^"(.*)"$/, "$1");
      return {
        valor: typeof valor === "number" ? Number(cru) : cru,
        rotulo: nome.length > 0 ? nome.join(":") : legivel(cru),
      };
    });
  const servem = opcoes.every((o) => typeof o.valor === "string" || Number.isFinite(o.valor));
  return { opcoes: servem ? opcoes : [], resto };
}

function legivel(opcao: string): string {
  const t = opcao.replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function lerParametros(fonte: string): Parametro[] {
  const lidos = new Map<string, Parametro>();

  for (const a of atribuicoes(fonte)) {
    if (a.nome.startsWith("$") || /^hidden$/i.test(a.secao)) continue;
    const valor = lerValor(a.expressao);
    // Conta com outros parâmetros: acompanha o que a pessoa mudar neles.
    if (valor === null) {
      lidos.delete(a.nome);
      continue;
    }

    const lido = lerOpcoes(a.comentario, valor);
    let { opcoes } = lido;
    const ehPeca = NOMES_DE_PECA.has(a.nome) && typeof valor === "string";
    if (ehPeca && opcoes.length === 0) {
      // Sem a lista no comentário, o próprio desenho diz quais existem.
      const usos = fonte.matchAll(new RegExp(`\\b${a.nome}\\s*==\\s*"([^"]+)"`, "g"));
      opcoes = [...new Set([valor, ...[...usos].map((u) => u[1])])].map((v) => ({
        valor: v,
        rotulo: legivel(v),
      }));
    }
    // O valor de fábrica sempre dá para escolher de volta.
    if (opcoes.length > 0 && !opcoes.some((o) => o.valor === valor)) {
      opcoes = [{ valor: valor as string | number, rotulo: legivel(String(valor)) }, ...opcoes];
    }

    const tipo: Parametro["tipo"] =
      opcoes.length > 0
        ? "opcao"
        : typeof valor === "boolean"
          ? "simnao"
          : typeof valor === "number"
            ? "numero"
            : typeof valor === "string"
              ? /^#[0-9a-f]{6}$/i.test(valor)
                ? "cor"
                : "texto"
              : typeof valor[0] === "number"
                ? "numeros"
                : "textos";

    // Fonte tipográfica e arquivo de imagem são texto, mas não são "o texto".
    const tecnico = /fonte|font/i.test(a.nome) || /\.(svg|png|dxf|stl|jpe?g)$/i.test(String(valor));
    const papel: Parametro["papel"] = ehPeca
      ? "peca"
      : tipo === "opcao" || ((tipo === "texto" || tipo === "textos") && !tecnico)
        ? "principal"
        : "detalhe";

    lidos.set(a.nome, {
      nome: a.nome,
      rotulo: ehPeca ? "Peça" : rotuloDe(a.nome),
      dica: lido.resto || null,
      secao: a.secao || "Medidas",
      tipo,
      valor,
      opcoes,
      papel,
    });
  }
  return [...lidos.values()];
}

/**
 * Vista montada, corte, teste de colisão: servem para olhar e não para a mesa. É
 * palpite pelo nome, então avisa e não impede.
 */
export function ehVista(peca: string): boolean {
  return /^(montad|montagem|desmontad|abert|fechad|explod|corte|choque|colis|detalhe|pose|foto|pintad|encaixad|junto|presente$|arte$|relevo2d|silhueta|contorno|grafo)/i.test(
    peca,
  );
}

/* ------------------------------------------------------------------ *
 * Da tela para o OpenSCAD
 * ------------------------------------------------------------------ */

/**
 * Fica com o que é válido e diferente do .scad. Os nomes saem do arquivo, nunca
 * do pedido: um parâmetro que não existe é erro, não vira argumento.
 */
export function conferirValores(
  parametros: Parametro[],
  pedido: unknown,
): { valores: Valores } | { erro: string } {
  if (typeof pedido !== "object" || pedido === null) return { erro: "Valores inválidos." };
  const porNome = new Map(parametros.map((p) => [p.nome, p]));
  const valores: Valores = {};

  for (const [nome, valor] of Object.entries(pedido)) {
    const p = porNome.get(nome);
    if (!p) return { erro: `O modelo não tem mais o parâmetro "${nome}".` };
    const problema = conferirValor(p, valor);
    if (problema) return { erro: `${p.rotulo}: ${problema}` };
    if (JSON.stringify(valor) !== JSON.stringify(p.valor)) valores[nome] = valor as Valor;
  }
  return { valores };
}

function conferirValor(p: Parametro, valor: unknown): string | null {
  const numero = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  const texto = (v: unknown) => typeof v === "string" && v.length <= 200;
  switch (p.tipo) {
    case "simnao":
      return typeof valor === "boolean" ? null : "escolha sim ou não.";
    case "numero":
      return numero(valor) ? null : "digite um número.";
    case "numeros":
      return Array.isArray(valor) &&
        valor.length === (p.valor as number[]).length &&
        valor.every(numero)
        ? null
        : "digite todos os números.";
    case "textos":
      return Array.isArray(valor) && valor.length <= 40 && valor.every(texto)
        ? null
        : "texto inválido.";
    case "opcao":
      return p.opcoes.some((o) => o.valor === valor) ? null : "essa opção não existe mais.";
    default:
      return texto(valor) ? null : "texto inválido ou comprido demais.";
  }
}

/**
 * Escrito em ASCII puro: a linha de comando do OpenSCAD no Windows troca "é" por
 * um losango, mas entende \u00e9.
 */
function textoScad(texto: string): string {
  let r = "";
  for (const c of texto) {
    const n = c.codePointAt(0)!;
    if (c === '"' || c === "\\") r += `\\${c}`;
    else if (c === "\n") r += "\\n";
    else if (n < 32) r += " ";
    else if (n < 127) r += c;
    else if (n <= 0xffff) r += `\\u${n.toString(16).padStart(4, "0")}`;
    else r += `\\U${n.toString(16).padStart(6, "0")}`;
  }
  return `"${r}"`;
}

export function valorScad(valor: Valor): string {
  if (Array.isArray(valor)) return `[${valor.map(valorScad).join(", ")}]`;
  return typeof valor === "string" ? textoScad(valor) : String(valor);
}

export function argumentos(valores: Valores): string[] {
  return Object.entries(valores).flatMap(([nome, v]) => ["-D", `${nome}=${valorScad(v)}`]);
}

/* ------------------------------------------------------------------ *
 * Nomes
 * ------------------------------------------------------------------ */

/** "Zé & Ção" -> "ze_cao", para virar nome de arquivo. */
export function nomeDeArquivo(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40)
    .replace(/_+$/, "");
}

/** O que distingue a variação: o texto novo ou, sem ele, o que mais mudou. */
export function nomeSugerido(parametros: Parametro[], valores: Valores): string {
  const mudados = parametros.filter((p) => p.nome in valores && p.papel !== "peca");
  const textos = mudados
    .filter((p) => p.papel === "principal" && p.tipo !== "opcao")
    .map((p) => [valores[p.nome]].flat().join(" ").trim())
    .filter(Boolean);
  if (textos.length > 0) return textos.join(", ").slice(0, 60);

  const resto = mudados.map((p) => {
    const v = valores[p.nome];
    const opcao = p.opcoes.find((o) => o.valor === v);
    if (opcao) return opcao.rotulo;
    if (typeof v === "boolean") return `${v ? "com" : "sem"} ${p.rotulo.toLowerCase()}`;
    return `${p.rotulo} ${[v].flat().join(" x ")}`;
  });
  return resto.slice(0, 2).join(", ").slice(0, 60);
}
