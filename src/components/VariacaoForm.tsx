"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { gerarVariacao } from "@/actions/variacoes";
import { ehVista, nomeSugerido, type Parametro, type Valor, type Valores } from "@/lib/scad";
import { useAviso } from "./Aviso";
import { Button, Field, Input, Select } from "./ui";

/** Tempo sem digitar antes de desenhar de novo. */
const ESPERA_MS = 500;

export function VariacaoForm({
  modeloId,
  fonte,
  parametros,
  inicial,
  nomeInicial,
}: {
  modeloId: string;
  fonte: string;
  parametros: Parametro[];
  inicial: Valores;
  nomeInicial: string;
}) {
  const [valores, setValores] = useState<Valores>(inicial);
  /** Campos com número pela metade ("-", "1,"): seguram o botão. */
  const [invalidos, setInvalidos] = useState<string[]>([]);
  const [nome, setNome] = useState(nomeInicial);
  /** Muda para refazer os campos, que guardam o que foi digitado. */
  const [rodada, setRodada] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const avisar = useAviso();

  const valorDe = (p: Parametro) => valores[p.nome] ?? p.valor;

  function mudar(p: Parametro, valor: Valor | null) {
    setInvalidos((atuais) => [
      ...atuais.filter((n) => n !== p.nome),
      ...(valor === null ? [p.nome] : []),
    ]);
    if (valor === null) return;
    setValores((atuais) => {
      const resto = { ...atuais };
      delete resto[p.nome];
      return JSON.stringify(valor) === JSON.stringify(p.valor)
        ? resto
        : { ...resto, [p.nome]: valor };
    });
  }

  const daPeca = parametros.find((p) => p.papel === "peca");
  const principais = parametros.filter((p) => p.papel === "principal");
  const secoes = useMemo(() => {
    const mapa = new Map<string, Parametro[]>();
    for (const p of parametros) {
      if (p.papel === "detalhe") mapa.set(p.secao, [...(mapa.get(p.secao) ?? []), p]);
    }
    return [...mapa];
  }, [parametros]);

  const peca = daPeca ? String(valorDe(daPeca)) : null;
  const soVista = peca !== null && ehVista(peca);
  const mudou = Object.keys(valores).some((n) => n !== daPeca?.nome);
  const travado = pendente || invalidos.length > 0;

  function gerar(abrir: boolean) {
    setErro(null);
    iniciar(async () => {
      const r = await gerarVariacao(modeloId, valores, nome, abrir);
      if (r?.erro) return setErro(r.erro);
      avisar({
        texto: abrir
          ? "Gerando. O Bambu Studio abre sozinho quando a peça ficar pronta."
          : "Gerando. A peça aparece em Variações, nesta tela.",
      });
    });
  }

  return (
    <div className="mt-5 grid items-start gap-8 md:grid-cols-2">
      <Previa modeloId={modeloId} valores={valores} />

      <div className="min-w-0 space-y-6">
        {daPeca && (
          <EscolherPeca p={daPeca} atual={peca!} aoMudar={(v) => mudar(daPeca, v)} />
        )}

        {principais.length > 0 && (
          <div className="space-y-4">
            {principais.map((p) => (
              <Campo
                key={`${p.nome}-${rodada}`}
                p={p}
                valor={valorDe(p)}
                aoMudar={(v) => mudar(p, v)}
              />
            ))}
          </div>
        )}

        {secoes.length > 0 && (
          <div className="divide-y divide-zinc-800 border-y border-zinc-800">
            {secoes.map(([secao, lista], i) => {
              const mudados = lista.filter((p) => p.nome in valores).length;
              return (
                <details key={secao} open={principais.length === 0 && i === 0}>
                  <summary className="cursor-pointer py-2.5 text-sm text-zinc-200 hover:text-zinc-50">
                    {secao}
                    {mudados > 0 && (
                      <span className="ml-2 text-xs text-orange-400">
                        {mudados === 1 ? "1 mudança" : `${mudados} mudanças`}
                      </span>
                    )}
                  </summary>
                  <div className="grid gap-4 pt-1 pb-4 sm:grid-cols-2">
                    {lista.map((p) => (
                      <Campo
                        key={`${p.nome}-${rodada}`}
                        p={p}
                        valor={valorDe(p)}
                        aoMudar={(v) => mudar(p, v)}
                      />
                    ))}
                  </div>
                </details>
              );
            })}
          </div>
        )}

        <Field
          label="Nome desta variação"
          hint="Para achar depois. Vazio, usa o que você mudou."
        >
          <Input
            value={nome}
            maxLength={60}
            placeholder={nomeSugerido(parametros, valores) || "Original"}
            onChange={(e) => setNome(e.target.value)}
          />
        </Field>

        <div className="space-y-3">
          {soVista && (
            <p className="text-sm text-amber-400">
              Esta vista é só para olhar. Escolha acima a peça que vai para a mesa.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {soVista ? (
              <Button
                type="button"
                variant="secondary"
                disabled={travado}
                onClick={() => gerar(false)}
              >
                Gerar assim mesmo
              </Button>
            ) : (
              <>
                <Button type="button" disabled={travado} onClick={() => gerar(true)}>
                  Gerar e abrir no Bambu
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={travado}
                  onClick={() => gerar(false)}
                >
                  Só gerar
                </Button>
              </>
            )}
            {(mudou || invalidos.length > 0) && (
              <Button
                type="button"
                variant="ghost"
                disabled={pendente}
                onClick={() => {
                  setValores(
                    daPeca && daPeca.nome in valores
                      ? { [daPeca.nome]: valores[daPeca.nome] }
                      : {},
                  );
                  setInvalidos([]);
                  setRodada((r) => r + 1);
                }}
              >
                Voltar ao original
              </Button>
            )}
          </div>
          {erro && (
            <p role="alert" className="text-sm text-red-300">
              {erro}
            </p>
          )}
          <p className="text-xs text-zinc-500">
            Depois de fatiar, salve o 3MF em variacoes\{fonte}, na pasta do Calc3D: ele aparece
            no Início, já ligado a este modelo.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

type Desenho = { url: string | null; erro: string | null; ocupado: boolean };

function Previa({ modeloId, valores }: { modeloId: string; valores: Valores }) {
  const [vista, setVista] = useState({ giro: 25, deCima: false });
  const [desenho, setDesenho] = useState<Desenho>({ url: null, erro: null, ocupado: true });
  const pedido = JSON.stringify({ valores, ...vista });

  useEffect(() => {
    const controle = new AbortController();
    const relogio = setTimeout(async () => {
      setDesenho((d) => ({ ...d, ocupado: true }));
      try {
        const r = await fetch(`/api/previa/${modeloId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: pedido,
          signal: controle.signal,
        });
        if (r.ok) {
          const url = URL.createObjectURL(await r.blob());
          if (controle.signal.aborted) return URL.revokeObjectURL(url);
          setDesenho({ url, erro: null, ocupado: false });
        } else {
          const corpo = await r.json().catch(() => null);
          if (controle.signal.aborted) return;
          setDesenho((d) => ({
            ...d,
            erro: corpo?.erro ?? "Não consegui desenhar a prévia.",
            ocupado: false,
          }));
        }
      } catch {
        // Largado porque a pessoa continuou digitando: o próximo pedido responde.
        if (controle.signal.aborted) return;
        setDesenho((d) => ({ ...d, erro: "O Calc3D não respondeu.", ocupado: false }));
      }
    }, ESPERA_MS);
    return () => {
      clearTimeout(relogio);
      controle.abort();
    };
  }, [modeloId, pedido]);

  // A imagem anterior só é solta depois que a nova entrou no lugar.
  const { url, erro, ocupado } = desenho;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  return (
    <div className="md:sticky md:top-20">
      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-[#d9d6ce]">
        {url && (
          <img
            src={url}
            alt="Prévia da peça com os valores escolhidos"
            className={`size-full object-contain mix-blend-multiply transition-opacity ${
              ocupado || erro ? "opacity-40" : ""
            }`}
          />
        )}
        <p
          role="status"
          className={`absolute inset-x-3 bottom-3 text-center text-sm font-medium ${
            erro && !ocupado ? "text-red-900" : "text-zinc-800"
          }`}
        >
          {ocupado ? "Desenhando..." : erro}
        </p>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          className="px-2.5 py-1 text-xs"
          onClick={() => setVista((v) => ({ ...v, giro: (v.giro + 90) % 360 }))}
        >
          Girar
        </Button>
        <Button
          type="button"
          variant="ghost"
          aria-pressed={vista.deCima}
          className="px-2.5 py-1 text-xs"
          onClick={() =>
            setVista((v) => ({ giro: v.deCima ? 25 : 0, deCima: !v.deCima }))
          }
        >
          {vista.deCima ? "Ver de lado" : "Ver de cima"}
        </Button>
        <span className="ml-auto text-xs text-zinc-500">
          As curvas saem mais lisas na peça.
        </span>
      </div>
    </div>
  );
}

function EscolherPeca({
  p,
  atual,
  aoMudar,
}: {
  p: Parametro;
  atual: string;
  aoMudar: (v: string) => void;
}) {
  const grupos = [
    { titulo: "Peça para imprimir", opcoes: p.opcoes.filter((o) => !ehVista(String(o.valor))) },
    { titulo: "Só para olhar", opcoes: p.opcoes.filter((o) => ehVista(String(o.valor))) },
  ].filter((g) => g.opcoes.length > 0);

  return (
    <div className="space-y-3">
      {grupos.map((g) => (
        <fieldset key={g.titulo}>
          <legend className="mb-1.5 text-xs font-medium text-zinc-400">{g.titulo}</legend>
          <div className="flex flex-wrap gap-1.5">
            {g.opcoes.map((o) => (
              <label
                key={o.valor}
                className="cursor-pointer rounded-full border border-zinc-700 px-3 py-1 text-sm text-zinc-300 hover:border-zinc-500 has-checked:border-zinc-100 has-checked:bg-zinc-100 has-checked:text-zinc-900 has-focus-visible:ring-2 has-focus-visible:ring-orange-500"
              >
                <input
                  type="radio"
                  name="peca"
                  className="sr-only"
                  checked={o.valor === atual}
                  onChange={() => aoMudar(String(o.valor))}
                />
                {o.rotulo}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

const escrever = (n: number) => String(n).replace(".", ",");
function lerNumero(texto: string): number | null {
  const t = texto.trim().replace(",", ".");
  return t !== "" && Number.isFinite(Number(t)) ? Number(t) : null;
}

/** Um campo por parâmetro. `null` em `aoMudar` = digitado pela metade. */
function Campo({
  p,
  valor,
  aoMudar,
}: {
  p: Parametro;
  valor: Valor;
  aoMudar: (v: Valor | null) => void;
}) {
  const [digitado, setDigitado] = useState<string[]>(() =>
    p.tipo === "textos"
      ? [(valor as string[]).join(", ")]
      : [valor].flat().map((v) => (typeof v === "number" ? escrever(v) : String(v))),
  );

  if (p.tipo === "simnao") {
    return (
      <label className="flex items-start gap-2 self-center text-sm text-zinc-200">
        <input
          type="checkbox"
          checked={valor === true}
          onChange={(e) => aoMudar(e.target.checked)}
          className="mt-0.5 size-4 accent-orange-600"
        />
        <span>
          {p.rotulo}
          {p.dica && <span className="mt-0.5 block text-xs text-zinc-500">{p.dica}</span>}
        </span>
      </label>
    );
  }

  if (p.tipo === "opcao") {
    return (
      <Field label={p.rotulo} hint={p.dica}>
        <Select
          value={String(valor)}
          onChange={(e) =>
            aoMudar(p.opcoes.find((o) => String(o.valor) === e.target.value)!.valor)
          }
        >
          {p.opcoes.map((o) => (
            <option key={o.valor} value={String(o.valor)}>
              {o.rotulo}
            </option>
          ))}
        </Select>
      </Field>
    );
  }

  if (p.tipo === "cor") {
    return (
      <Field label={p.rotulo} hint={p.dica ?? "Só na prévia."}>
        <input
          type="color"
          value={String(valor)}
          onChange={(e) => aoMudar(e.target.value)}
          className="h-9 w-16 cursor-pointer rounded-md border border-zinc-700 bg-zinc-900 p-1"
        />
      </Field>
    );
  }

  if (p.tipo === "texto") {
    return (
      <Field label={p.rotulo} hint={p.dica}>
        <Input
          value={digitado[0]}
          maxLength={200}
          onChange={(e) => {
            setDigitado([e.target.value]);
            aoMudar(e.target.value);
          }}
        />
      </Field>
    );
  }

  if (p.tipo === "textos") {
    return (
      <Field label={p.rotulo} hint={p.dica ?? "Separe por vírgula."}>
        <Input
          value={digitado[0]}
          maxLength={400}
          onChange={(e) => {
            setDigitado([e.target.value]);
            aoMudar(
              e.target.value
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean),
            );
          }}
        />
      </Field>
    );
  }

  // Número ou lista de números, cada um na sua caixa.
  return (
    <div>
      <span className="mb-1.5 block text-xs font-medium text-zinc-400">{p.rotulo}</span>
      <div className="flex gap-2">
        {digitado.map((texto, i) => (
          <Input
            key={i}
            inputMode="decimal"
            aria-label={digitado.length > 1 ? `${p.rotulo}, valor ${i + 1}` : p.rotulo}
            aria-invalid={lerNumero(texto) === null}
            value={texto}
            onChange={(e) => {
              const novo = digitado.map((t, j) => (j === i ? e.target.value : t));
              setDigitado(novo);
              const numeros = novo.map(lerNumero);
              if (numeros.some((n) => n === null)) return aoMudar(null);
              aoMudar(p.tipo === "numero" ? numeros[0]! : (numeros as number[]));
            }}
            className="min-w-0 tabular-nums aria-invalid:border-red-700"
          />
        ))}
      </div>
      {p.dica && <span className="mt-1 block text-xs text-zinc-500">{p.dica}</span>}
    </div>
  );
}
