/**
 * Nomes: do arquivo para gente, e do arquivo para o modelo.
 *
 * Puro, sem `node:`: o formulário e a leitura da pasta usam as mesmas regras.
 */

/** "C:/a/b/3_tampas.stl" -> "3_tampas" */
export function nomeBase(caminho: string): string {
  const ultimo = caminho.split(/[\\/]/).pop() ?? caminho;
  return ultimo.replace(/(\.gcode)?\.(gcode|gco|g|3mf|stl|obj|step|scad)$/i, "");
}

/**
 * "caixa_presente_3_tampas.3mf" -> "Caixa presente 3 tampas". Prusa e Orca
 * batizam de "Suporte_0.2mm_PLA_MK3S_1h6m": interessa o que vem antes do perfil.
 */
export function nomeLegivel(arquivo: string): string {
  const limpo = nomeBase(arquivo)
    .replace(/_\d+(?:\.\d+)?mm_.*$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return limpo.charAt(0).toUpperCase() + limpo.slice(1);
}

/**
 * Nome sugerido para uma impressão. O nome do ARQUIVO vem primeiro: o do objeto
 * dentro do 3MF é o caminho de onde o STL foi lido, que pode ser uma pasta
 * temporária qualquer.
 */
export function sugerirNome(arquivo: string, objetos: string[]): string {
  const doArquivo = nomeLegivel(arquivo);
  const generico = /^(plate|placa|untitled|sem titulo|model|modelo)?\s*\d*$/i;
  if (!generico.test(doArquivo)) return doArquivo;
  return objetos[0] ? nomeLegivel(objetos[0]) : doArquivo;
}

export function semAcento(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Todas as palavras digitadas aparecem no texto, em qualquer ordem. */
export function bateBusca(texto: string, busca: string): boolean {
  const alvo = semAcento(texto).replace(/[_-]+/g, " ");
  return semAcento(busca)
    .split(/[\s_-]+/)
    .filter(Boolean)
    .every((p) => alvo.includes(p));
}

/**
 * De qual fonte (.scad) é este arquivo. "caixa_presente_3_tampas" começa com
 * "caixa_presente_"; entre várias que servem, vale a mais longa, senão
 * "tubo_nome_luva" cairia num eventual "tubo".
 *
 * Quando nada serve, uma segunda chance: se só UMA fonte começa com a mesma
 * primeira palavra ("triskle_mae_2_corpo" e "triskle_trio"), é ela. Com duas ou
 * mais, não chuta.
 */
export function fonteDoArquivo(arquivo: string, fontes: string[]): string | null {
  const nome = nomeBase(arquivo).toLowerCase();
  const servem = fontes.filter((f) => {
    const fonte = f.toLowerCase();
    return nome === fonte || nome.startsWith(`${fonte}_`);
  });
  if (servem.length > 0) return servem.sort((a, b) => b.length - a.length)[0];

  const primeira = nome.split("_")[0];
  if (primeira.length < 4) return null;
  const parentes = fontes.filter((f) => f.toLowerCase().split("_")[0] === primeira);
  // Uma palavra igual não basta quando o arquivo É só essa palavra e mais nada
  // da fonte: exige que a fonte também tenha um sobrenome.
  return parentes.length === 1 && parentes[0].includes("_") ? parentes[0] : null;
}

/**
 * O que os arquivos de uma mesma leva têm em comum: "fila_1_socador" e
 * "fila_5_caixa" -> "fila". Ligar um deles a um modelo liga os irmãos.
 */
export function levaDoArquivo(arquivo: string): string {
  const nome = nomeBase(arquivo).toLowerCase();
  const corte = nome.search(/_\d+(_|$)/);
  return corte > 0 ? nome.slice(0, corte) : nome;
}

/**
 * Categorias a partir dos nomes das fontes: a primeira palavra que se repete em
 * pelo menos duas ("marcador_gato", "marcador_raiz" -> "Marcador").
 */
export function categoriasDasFontes(fontes: string[]): Map<string, string> {
  const primeira = (f: string) => f.split("_")[0].toLowerCase();
  const contagem = new Map<string, number>();
  for (const f of fontes) contagem.set(primeira(f), (contagem.get(primeira(f)) ?? 0) + 1);

  const categorias = new Map<string, string>();
  for (const f of fontes) {
    const p = primeira(f);
    if ((contagem.get(p) ?? 0) >= 2) {
      categorias.set(f, p.charAt(0).toUpperCase() + p.slice(1));
    }
  }
  return categorias;
}

/** Primeira linha de comentário do .scad: já é a descrição da peça. */
export function descricaoDoFonte(texto: string): string | null {
  for (const linha of texto.split(/\r?\n/, 6)) {
    const m = linha.match(/^\s*(?:\/\/+|\*|\/\*+)\s*(.*?)\s*(?:\*\/)?\s*$/);
    if (m && m[1].length > 3 && !m[1].startsWith("[")) return m[1].slice(0, 240);
    if (linha.trim() && !m) return null;
  }
  return null;
}

/**
 * O nome da peça dentro da descrição: 'Marcador "Sete batidas" — Filho (...)' ->
 * 'Marcador "Sete batidas"'. Já vem com acento e com o nome que a pessoa usa, ao
 * contrário de "marcador_batidas". Null quando a frase não abre com um nome.
 */
export function tituloDaDescricao(descricao: string | null): string | null {
  if (!descricao) return null;
  const titulo = descricao
    .split(/\s+[—–-]\s+|[:,(]|\.\s/)[0]
    .trim()
    .replace(/^"([^"]*)"$/, "$1")
    .replace(/\.$/, "");
  // Uma palavra só ("CONCEITO — Placa de parede", "Suporte (presilha) do
  // quebra-sol") é etiqueta ou frase cortada, não nome.
  return titulo.includes(" ") && titulo.length <= 48 ? titulo : null;
}
