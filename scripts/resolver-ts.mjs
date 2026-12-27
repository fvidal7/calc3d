/**
 * Hook de resolução para os testes que rodam em Node puro.
 *
 * O código-fonte importa sem extensão (`./venda`), porque é assim que o
 * bundler do Next resolve e é assim que o resto do projeto está escrito. O
 * type stripping do Node, por outro lado, exige o caminho completo — e o
 * primeiro módulo puro a depender de outro (`produto.ts` -> `venda.ts`)
 * esbarra nisso.
 *
 * Escolher entre os dois seria ruim dos dois jeitos: escrever `./venda.ts` no
 * fonte deixaria um arquivo diferente de todos os outros (e a próxima pessoa
 * "consertaria" o desvio, quebrando o teste sem perceber), e duplicar o que
 * está em `venda.ts` daria dois donos à mesma regra. Então o desvio fica aqui,
 * no runner: quando o import sem extensão não resolve, tenta de novo com `.ts`.
 */
const SRC = new URL("../src/", import.meta.url).href;

export async function resolve(bruto, contexto, proximo) {
  // O apelido "@/" do tsconfig, para os testes que passam pelo banco.
  const especificador = bruto.startsWith("@/") ? SRC + bruto.slice(2) : bruto;
  try {
    return await proximo(especificador, contexto);
  } catch (erro) {
    const relativo = especificador.startsWith(".") || especificador.startsWith(SRC);
    const semExtensao = !/\.[cm]?[jt]sx?$/.test(especificador);
    if (relativo && semExtensao) {
      return proximo(`${especificador}.ts`, contexto);
    }
    throw erro;
  }
}
