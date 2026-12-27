/**
 * Regras da fila que a tela e o servidor precisam enxergar iguais: o cartão
 * mostra a data e o custo ANTES do clique, e o clique grava os mesmos.
 */

import { calcularCusto } from "./custo";
import type { ParteImpressa } from "./tresmf";

export type EstadoTrabalho = "novo" | "fila" | "feito" | "dispensado";

const DIA_MS = 86_400_000;

/**
 * Depois disso, um arquivo sem resposta sai dos cartões do Início e vai para a
 * tela de recuperar: perguntar para sempre é o jeito mais rápido de a pessoa
 * parar de olhar.
 */
export const DIAS_RECENTE = 3;

export function ehRecente(modificadoEm: Date, agora = new Date()): boolean {
  return agora.getTime() - modificadoEm.getTime() < DIAS_RECENTE * DIA_MS;
}

/**
 * Quando a peça foi impressa. Da fila, agora mesmo. De um arquivo que apareceu
 * na pasta em outro dia, a data dele é a melhor pista.
 */
export function dataDaImpressao(
  estado: string,
  modificadoEm: Date,
  agora = new Date(),
): Date {
  if (estado === "fila") return agora;
  return modificadoEm.toDateString() === agora.toDateString() ? agora : modificadoEm;
}

export type RoloDaFila = {
  id: string;
  /** "Bege" quando só há um; "Bege, Voolt3d" quando a cor se repete. */
  nome: string;
  hex: string | null;
  material: string;
  custoPorGrama: number;
  pesoRestanteG: number;
  acabado: boolean;
};

export type MaquinaDaFila = {
  custoKwh: number;
  usarDepreciacao: boolean;
  potenciaMediaW: number;
  valorCompraCents: number | null;
  vidaUtilHoras: number | null;
  custoManutencaoHoraCents: number;
};

/**
 * Custo previsto. Parte ainda sem rolo entra pelo preço médio dos rolos em uso, e
 * `estimado` diz isso para a tela escrever "cerca de".
 */
export function custoPrevisto(
  partes: Pick<ParteImpressa, "gramas">[],
  escolhidos: (string | null)[],
  tempoHoras: number,
  rolos: RoloDaFila[],
  maquina: MaquinaDaFila,
): { cents: number; estimado: boolean } {
  const emUso = rolos.filter((r) => !r.acabado);
  const media = emUso.length
    ? emUso.reduce((s, r) => s + r.custoPorGrama, 0) / emUso.length
    : 0;
  let estimado = false;

  const { custoTotalCents } = calcularCusto({
    consumos: partes.map((p, i) => {
      const rolo = rolos.find((r) => r.id === escolhidos[i]);
      if (!rolo) estimado = true;
      return { gramasUsadas: p.gramas, custoPorGrama: rolo?.custoPorGrama ?? media };
    }),
    tempoHoras,
    potenciaW: maquina.potenciaMediaW,
    custoKwh: maquina.custoKwh,
    qtdPecas: 1,
    usarDepreciacao: maquina.usarDepreciacao,
    valorCompraCents: maquina.valorCompraCents,
    vidaUtilHoras: maquina.vidaUtilHoras,
    custoManutencaoHoraCents: maquina.custoManutencaoHoraCents,
  });

  return { cents: custoTotalCents, estimado };
}

/** Quanto cada rolo precisa ter para dar conta de tudo que está planejado. */
export function filamentoNecessario(
  itens: { partes: { gramas: number }[]; escolhidos: (string | null)[] }[],
): { porRolo: Map<string, number>; semRolo: number } {
  const porRolo = new Map<string, number>();
  let semRolo = 0;
  for (const item of itens) {
    item.partes.forEach((p, i) => {
      const id = item.escolhidos[i];
      if (id) porRolo.set(id, (porRolo.get(id) ?? 0) + p.gramas);
      else semRolo += p.gramas;
    });
  }
  return { porRolo, semRolo };
}
