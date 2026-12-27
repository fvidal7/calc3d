import Link from "next/link";
import { ajustarEstoque } from "@/actions/filamentos";
import { AjusteEstoque } from "@/components/AjusteEstoque";
import { AtualizarSozinho } from "@/components/AtualizarSozinho";
import { CartaoConfirmar } from "@/components/CartaoConfirmar";
import { Placa } from "@/components/Placa";
import { Bolinha } from "@/components/Rolos";
import { SoltarArquivo } from "@/components/SoltarArquivo";
import { Badge, Button } from "@/components/ui";
import { backupAutomatico } from "@/lib/backup";
import { getInicio } from "@/lib/catalogo";
import { formatBRL, formatDia, formatHoras, formatNumero } from "@/lib/money";
import { sincronizarPasta } from "@/lib/pasta";
import { getConfiguracao } from "@/lib/queries";

export const dynamic = "force-dynamic";

const H2 = "mt-10 mb-3 text-base font-semibold text-zinc-100";

export default async function InicioPage() {
  const config = await getConfiguracao();
  // Antes de a leitura gravar qualquer coisa: a cópia do dia é a de como estava.
  await backupAutomatico(config.backupAutomatico);
  const leitura = await sincronizarPasta();
  const d = await getInicio();

  const emUso = d.contexto.rolos.filter((r) => !r.acabado);
  const horasNaFila = d.fila.reduce((s, t) => s + t.arquivo.tempoHoras, 0);

  return (
    <>
      <AtualizarSozinho />

      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-50">
            {d.recentes.length > 0 ? "O que saiu da impressora?" : "Nada novo na pasta"}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            {d.recentes.length > 0
              ? "Tempo, gramas e cor vieram do arquivo. Falta só dizer o resultado."
              : "Quando você fatiar e salvar um 3MF, ele aparece aqui sozinho."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SoltarArquivo />
          <Link href="/impressoes/nova">
            <Button variant="ghost">Registrar à mão</Button>
          </Link>
        </div>
      </header>

      {!leitura.pasta && (
        <Recado href="/configuracoes" acao="Escolher a pasta">
          Não encontrei a pasta dos modelos, então nada novo vai aparecer aqui.
        </Recado>
      )}
      {!d.temImpressora && (
        <Recado href="/impressoras" acao="Cadastrar impressora">
          Falta cadastrar a impressora: é dela que sai o custo de energia.
        </Recado>
      )}
      {d.aRecuperar > 0 && (
        <Recado href="/recuperar" acao="Recuperar de uma vez">
          {d.aRecuperar === 1
            ? "Um arquivo mais antigo ficou sem resposta."
            : `${d.aRecuperar} arquivos mais antigos ficaram sem resposta.`}
        </Recado>
      )}

      <div className="space-y-3">
        {d.recentes.map((t) => (
          <CartaoConfirmar
            key={t.id}
            item={t}
            contexto={d.contexto}
            modelos={d.modelos}
            listas={d.listas}
          />
        ))}
      </div>

      <h2 className={H2}>
        Na fila{d.fila.length > 0 && `: ${formatHoras(horasNaFila)} de impressão`}
      </h2>
      {d.fila.length === 0 ? (
        <p className="text-sm text-zinc-400">
          Vazia. Escolha o que imprimir no{" "}
          <Link href="/catalogo" className="text-orange-400 hover:underline">
            catálogo
          </Link>{" "}
          ou monte uma{" "}
          <Link href="/listas" className="text-orange-400 hover:underline">
            lista
          </Link>
          .
        </p>
      ) : (
        <div className="space-y-3">
          {d.fila.map((t) => (
            <CartaoConfirmar
              key={t.id}
              item={t}
              contexto={d.contexto}
              modelos={d.modelos}
              listas={d.listas}
            />
          ))}
        </div>
      )}

      <h2 className={H2}>Rolos</h2>
      <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
        {emUso.map((r) => {
          const precisa = d.precisa[r.id] ?? 0;
          const baixo = r.pesoRestanteG < Math.max(d.alertaEstoqueG, precisa);
          return (
            <li key={r.id}>
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-sm text-zinc-200">
                  <Bolinha hex={r.hex} />
                  <span className="truncate">{r.nome}</span>
                </span>
                <AjusteEstoque
                  acao={ajustarEstoque.bind(null, r.id)}
                  valorAtual={r.pesoRestanteG}
                  sufixo="g"
                  rotulo="Pesar"
                />
              </div>
              <p
                className={`mt-1 text-sm tabular-nums ${baixo ? "text-amber-400" : "text-zinc-400"}`}
              >
                {formatNumero(r.pesoRestanteG)} g
                {precisa > 0 && `, a fila usa ${formatNumero(precisa)} g`}
              </p>
            </li>
          );
        })}
        {emUso.length === 0 && (
          <li className="text-sm text-zinc-400">
            Nenhum rolo em uso.{" "}
            <Link href="/filamentos" className="text-orange-400 hover:underline">
              Cadastrar rolo
            </Link>
          </li>
        )}
      </ul>

      {d.ultimas.length > 0 && (
        <>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className={H2}>Últimas registradas</h2>
            <Link href="/impressoes" className="text-sm text-orange-400 hover:underline">
              Ver histórico
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {d.ultimas.map((i) => (
              <li key={i.id}>
                <Link href={`/impressoes/${i.id}`} className="group block">
                  <Placa
                    src={i.foto ?? (i.miniatura ? `/api/miniatura/${i.miniatura}` : null)}
                    cobrir={Boolean(i.foto)}
                    className="outline-orange-500 group-hover:outline-2"
                  />
                  <span className="mt-2 line-clamp-2 block text-sm text-zinc-200">
                    {i.nome}
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-zinc-400 tabular-nums">
                    {formatDia(i.data)}, {formatBRL(i.custoTotalCents)}
                    {i.status !== "sucesso" && (
                      <Badge tone={i.status === "falha" ? "danger" : "warn"}>
                        {i.status}
                      </Badge>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function Recado({
  children,
  href,
  acao,
}: {
  children: React.ReactNode;
  href: string;
  acao: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-zinc-200">
      <p>{children}</p>
      <Link href={href} className="font-medium text-orange-400 hover:underline">
        {acao}
      </Link>
    </div>
  );
}
