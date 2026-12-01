"use client";

import { useActionState, useEffect, useState } from "react";
import { criarImpressao } from "@/actions/impressoes";
import { ESTADO_INICIAL } from "@/lib/actionState";
import { calcularCusto } from "@/lib/custo";
import {
  densidadeDoMaterial,
  gramasDoConsumo,
  type DadosFatia,
} from "@/lib/fatiado";
import { TAMANHO_MAX_MB, TIPOS_ACEITOS } from "@/lib/fotos";
import {
  dataParaInput,
  formatBRL,
  formatNumero,
  horasParaInput,
  parseCents,
  parseDecimal,
  parseHoras,
} from "@/lib/money";
import { Alerta } from "./Alerta";
import { ImportarFatia, type ResultadoImportacao } from "./ImportarFatia";
import { Button, Field, Input, Select, Textarea, inputCls } from "./ui";

export type ImpressoraOpt = {
  id: string;
  nome: string;
  potenciaMediaW: number;
  valorCompraCents: number | null;
  vidaUtilHoras: number | null;
  custoManutencaoHoraCents: number;
};

export type FilamentoOpt = {
  id: string;
  label: string;
  /** Usado para casar o rolo com o material que veio do arquivo fatiado. */
  material: string;
  /** g/cm³ do rolo, quando cadastrada: converte volume/comprimento em gramas. */
  densidade: number | null;
  custoPorGrama: number;
  pesoRestanteG: number;
};

export type ProjetoOpt = { id: string; nome: string };

type Linha = { filamentoId: string; gramas: string };

export function ImpressaoForm({
  impressoras,
  filamentos,
  projetos,
  projetoInicial,
  custoKwh,
  usarDepreciacao,
}: {
  impressoras: ImpressoraOpt[];
  filamentos: FilamentoOpt[];
  projetos: ProjetoOpt[];
  /** Vem de /impressoes/nova?projeto=..., quando se registra a partir do projeto. */
  projetoInicial?: string;
  custoKwh: number;
  usarDepreciacao: boolean;
}) {
  const [state, formAction, pendente] = useActionState(
    criarImpressao,
    ESTADO_INICIAL,
  );

  const [impressoraId, setImpressoraId] = useState(impressoras[0]?.id ?? "");
  const [linhas, setLinhas] = useState<Linha[]>([
    { filamentoId: filamentos[0]?.id ?? "", gramas: "" },
  ]);
  const [nome, setNome] = useState("");
  const [tempo, setTempo] = useState("");
  const [qtdPecas, setQtdPecas] = useState("1");
  const [custoExtra, setCustoExtra] = useState("");
  const [hoje] = useState(() => dataParaInput(new Date()));

  useEffect(() => {
    if (state?.ok) {
      setLinhas([{ filamentoId: filamentos[0]?.id ?? "", gramas: "" }]);
      setNome("");
      setTempo("");
      setQtdPecas("1");
      setCustoExtra("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const impressora = impressoras.find((i) => i.id === impressoraId);

  const linhasValidas = linhas
    .map((l) => {
      const f = filamentos.find((x) => x.id === l.filamentoId);
      const g = parseDecimal(l.gramas);
      return f && g > 0 ? { filamento: f, gramas: g } : null;
    })
    .filter((x): x is { filamento: FilamentoOpt; gramas: number } => x !== null);

  const resultado = calcularCusto({
    consumos: linhasValidas.map((l) => ({
      gramasUsadas: l.gramas,
      custoPorGrama: l.filamento.custoPorGrama,
    })),
    tempoHoras: parseHoras(tempo),
    potenciaW: impressora?.potenciaMediaW ?? 0,
    custoKwh,
    qtdPecas: Math.max(1, Math.floor(parseDecimal(qtdPecas) || 1)),
    custoExtraCents: parseCents(custoExtra),
    usarDepreciacao,
    valorCompraCents: impressora?.valorCompraCents,
    vidaUtilHoras: impressora?.vidaUtilHoras,
    custoManutencaoHoraCents: impressora?.custoManutencaoHoraCents,
  });

  const estourando = linhas.some((l) => {
    const f = filamentos.find((x) => x.id === l.filamentoId);
    return f ? parseDecimal(l.gramas) > f.pesoRestanteG : false;
  });

  const atualizar = (i: number, patch: Partial<Linha>) =>
    setLinhas((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  /**
   * Traduz o que veio do arquivo fatiado para os campos da tela. Fica aqui, e
   * não no componente de import, porque só o formulário conhece os rolos
   * cadastrados — é ele que sabe em qual rolo lançar as gramas de cada extrusora.
   */
  function aplicarFatia(dados: DadosFatia, arquivo: string): ResultadoImportacao {
    const preenchidos: string[] = [];
    const avisos: string[] = [];

    if (dados.tempoHoras !== null) {
      setTempo(horasParaInput(dados.tempoHoras));
      preenchidos.push("tempo");
    }

    const usados = new Set<string>();
    const novas: Linha[] = [];
    let estimou = false;

    for (const consumo of dados.consumos) {
      // Um rolo por extrusora: repetir o mesmo rolo em duas linhas somaria
      // gramas no rolo errado.
      const livres = filamentos.filter((f) => !usados.has(f.id));
      const disponiveis = livres.length > 0 ? livres : filamentos;
      const casado = consumo.material
        ? disponiveis.find((f) => f.material.toUpperCase() === consumo.material)
        : undefined;
      const rolo = casado ?? disponiveis[0];
      if (!rolo) break;

      const g = gramasDoConsumo(
        consumo,
        rolo.densidade ?? densidadeDoMaterial(consumo.material ?? rolo.material),
      );
      if (!g) continue;

      usados.add(rolo.id);
      novas.push({
        filamentoId: rolo.id,
        gramas: g.gramas.toFixed(1).replace(".", ","),
      });
      estimou = estimou || g.estimado;

      if (consumo.material && !casado) {
        avisos.push(
          `Nenhum rolo ativo de ${consumo.material}: lancei em ${rolo.label}. Troque se não for esse.`,
        );
      }
    }

    if (novas.length > 0) {
      setLinhas(novas);
      preenchidos.push(novas.length > 1 ? "gramas de cada rolo" : "gramas");
    }

    if (estimou) {
      avisos.push(
        "O arquivo não trazia as gramas, só o comprimento: converti pela densidade, então o valor é estimado. Pesar a peça é mais exato.",
      );
    }

    const sugestao = dados.objetos[0] ?? nomeDoArquivo(arquivo);
    if (!nome.trim() && sugestao) {
      setNome(sugestao);
      preenchidos.push("nome");
    }

    if (dados.objetos.length > 1) {
      avisos.push(
        `A placa tem ${dados.objetos.length} objetos — ajuste "peças no job" se cada um conta como uma peça.`,
      );
    }

    return { preenchidos, avisos };
  }

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-5">
        <Alerta state={state} sucesso="Impressão registrada e estoque atualizado." />

        <ImportarFatia onImportar={aplicarFatia} />

        <div className="grid gap-5 sm:grid-cols-[1fr_170px]">
          <Field label="O que foi impresso">
            <Input
              name="nome"
              placeholder="Suporte de bancada"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
            />
          </Field>
          <Field label="Data">
            <Input name="data" type="date" defaultValue={hoje} />
          </Field>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Impressora">
            <Select
              name="impressoraId"
              value={impressoraId}
              onChange={(e) => setImpressoraId(e.target.value)}
              required
            >
              {impressoras.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nome} — {formatNumero(i.potenciaMediaW)} W
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Projeto (opcional)"
            hint="O custo desta impressão entra no total do projeto."
          >
            <Select name="projetoId" defaultValue={projetoInicial ?? ""}>
              <option value="">Impressão avulsa</option>
              {projetos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {/* --- filamentos consumidos --- */}
        <div className="rounded-lg border border-zinc-800 p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">
              Filamento consumido
            </span>
            <Button
              type="button"
              variant="secondary"
              className="px-2.5 py-1 text-xs"
              onClick={() =>
                setLinhas((ls) => [
                  ...ls,
                  { filamentoId: filamentos[0]?.id ?? "", gramas: "" },
                ])
              }
            >
              + Adicionar rolo
            </Button>
          </div>

          <div className="space-y-2">
            {linhas.map((linha, i) => {
              const f = filamentos.find((x) => x.id === linha.filamentoId);
              const g = parseDecimal(linha.gramas);
              const excede = f ? g > f.pesoRestanteG : false;

              return (
                <div key={i}>
                  <div className="flex gap-2">
                    <select
                      name="consumoFilamentoId"
                      value={linha.filamentoId}
                      onChange={(e) =>
                        atualizar(i, { filamentoId: e.target.value })
                      }
                      className={`${inputCls} flex-1`}
                    >
                      {filamentos.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label} ({formatNumero(f.pesoRestanteG)} g)
                        </option>
                      ))}
                    </select>
                    <input
                      name="consumoGramas"
                      value={linha.gramas}
                      inputMode="decimal"
                      placeholder="gramas"
                      onChange={(e) => atualizar(i, { gramas: e.target.value })}
                      className={`${inputCls} w-28`}
                    />
                    {linhas.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        className="px-2.5"
                        onClick={() =>
                          setLinhas((ls) => ls.filter((_, idx) => idx !== i))
                        }
                      >
                        ✕
                      </Button>
                    )}
                  </div>
                  {excede && (
                    <p className="mt-1 text-xs text-amber-400">
                      Esse rolo só tem {formatNumero(f!.pesoRestanteG)} g
                      registrados. Dá para salvar assim mesmo — o rolo será
                      zerado.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Tempo" hint="3,5 · 3:30 · 3h30">
            <Input
              name="tempoHoras"
              value={tempo}
              inputMode="decimal"
              placeholder="3:30"
              onChange={(e) => setTempo(e.target.value)}
              required
            />
          </Field>
          <Field label="Peças no job" hint="Quantas saíram nessa mesma leva.">
            <Input
              name="qtdPecas"
              value={qtdPecas}
              inputMode="numeric"
              onChange={(e) => setQtdPecas(e.target.value)}
            />
          </Field>
          <Field label="Custos extras (R$)" hint="Cola, lixa, tinta...">
            <Input
              name="custoExtra"
              value={custoExtra}
              inputMode="decimal"
              placeholder="0,00"
              onChange={(e) => setCustoExtra(e.target.value)}
            />
          </Field>
        </div>

        <Field
          label="Resultado"
          hint="Falhas continuam custando dinheiro — registre-as para o total ficar honesto."
        >
          <Select name="status" defaultValue="sucesso">
            <option value="sucesso">Sucesso</option>
            <option value="parcial">Parcial (saiu, mas com defeito)</option>
            <option value="falha">Falha (perdi o material)</option>
          </Select>
        </Field>

        <Field label="Observações (opcional)">
          <Textarea name="observacoes" rows={2} placeholder="0.2mm, 15% infill..." />
        </Field>

        <Field
          label="Foto da peça (opcional)"
          hint={`Fica salva junto com o registro. Até ${TAMANHO_MAX_MB} MB. Dá para adicionar depois, pela lista de impressões.`}
        >
          <Input type="file" name="foto" accept={TIPOS_ACEITOS} className="py-1.5" />
        </Field>
      </div>

      {/* --- breakdown ao vivo --- */}
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50">
          <header className="border-b border-zinc-800 px-5 py-3">
            <h2 className="text-sm font-semibold text-zinc-200">Custo</h2>
          </header>

          <div className="space-y-2.5 p-5 text-sm">
            <Linha2
              rotulo="Filamento"
              detalhe={`${formatNumero(resultado.gramasTotais, 1)} g`}
              valor={resultado.custoFilamentoCents}
            />
            <Linha2
              rotulo="Energia"
              detalhe={`${resultado.energiaKwh.toFixed(2)} kWh`}
              valor={resultado.custoEnergiaCents}
            />
            {usarDepreciacao && (
              <Linha2
                rotulo="Depreciação"
                valor={resultado.custoDepreciacaoCents}
              />
            )}
            {resultado.custoManutencaoCents > 0 && (
              <Linha2 rotulo="Manutenção" valor={resultado.custoManutencaoCents} />
            )}
            {resultado.custoExtraCents > 0 && (
              <Linha2 rotulo="Extras" valor={resultado.custoExtraCents} />
            )}

            <div className="!mt-4 flex items-baseline justify-between border-t border-zinc-800 pt-4">
              <span className="text-zinc-300">Total</span>
              <span className="text-2xl font-semibold tabular-nums text-orange-400">
                {formatBRL(resultado.custoTotalCents)}
              </span>
            </div>

            {parseDecimal(qtdPecas) > 1 && (
              <div className="flex items-baseline justify-between text-zinc-400">
                <span>Por peça ({Math.floor(parseDecimal(qtdPecas))}×)</span>
                <span className="tabular-nums text-zinc-200">
                  {formatBRL(resultado.custoPorPecaCents)}
                </span>
              </div>
            )}

            {estourando && (
              <p className="rounded-md border border-amber-900 bg-amber-950 px-3 py-2 text-xs text-amber-300">
                Um dos rolos vai zerar com essa impressão.
              </p>
            )}

            <Button
              type="submit"
              disabled={pendente || linhasValidas.length === 0}
              className="!mt-4 w-full"
            >
              {pendente ? "Salvando..." : "Registrar impressão"}
            </Button>

            <p className="text-center text-xs text-zinc-600">
              Os valores acima ficam congelados neste registro.
            </p>
          </div>
        </div>
      </aside>
    </form>
  );
}

/**
 * Nome da peça a partir do nome do arquivo. Prusa e Orca batizam a exportação
 * de "Suporte_0.2mm_PLA_MK3S_1h6m.gcode": o que interessa é o que vem antes do
 * perfil de fatiamento.
 */
function nomeDoArquivo(arquivo: string): string {
  return arquivo
    .replace(/\.(gcode|gco|g|3mf)$/i, "")
    .replace(/\.gcode$/i, "") // "peca.gcode.3mf"
    .replace(/_\d+(?:\.\d+)?mm_.*$/i, "")
    .replace(/[_-]+/g, " ")
    .trim();
}

function Linha2({
  rotulo,
  detalhe,
  valor,
}: {
  rotulo: string;
  detalhe?: string;
  valor: number;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-zinc-400">
        {rotulo}
        {detalhe && <span className="ml-1.5 text-xs text-zinc-600">{detalhe}</span>}
      </span>
      <span className="tabular-nums text-zinc-200">{formatBRL(valor)}</span>
    </div>
  );
}
