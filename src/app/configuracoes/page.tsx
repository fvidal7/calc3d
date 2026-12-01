import { criarBackup, excluirBackup } from "@/actions/backup";
import { criarDadosExemplo } from "@/actions/configuracao";
import { AcaoBotao } from "@/components/AcaoBotao";
import { ConfiguracaoForm } from "@/components/ConfiguracaoForm";
import { Card, PageHeader } from "@/components/ui";
import { LIMITE_BACKUPS, formatTamanho, listarBackups } from "@/lib/backup";
import { getConfiguracao } from "@/lib/queries";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

function formatQuando(d: Date): string {
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function ConfiguracoesPage() {
  const [config, totalImpressoras, backups] = await Promise.all([
    getConfiguracao(),
    prisma.impressora.count(),
    listarBackups(),
  ]);

  return (
    <>
      <PageHeader
        titulo="Configurações"
        descricao="Parâmetros globais usados em todo cálculo de custo."
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Card title="Parâmetros de cálculo">
            <ConfiguracaoForm config={config} />
          </Card>

          <Card
            title="Backup do banco"
            action={
              <AcaoBotao acao={criarBackup} variant="secondary">
                Fazer backup agora
              </AcaoBotao>
            }
          >
            <p className="text-sm text-zinc-400">
              Todo o sistema vive no arquivo <code>dev.db</code>. As cópias vão
              para a pasta <code>backups/</code> do projeto — as{" "}
              {LIMITE_BACKUPS} mais recentes ficam guardadas.
            </p>

            {backups.length === 0 ? (
              <p className="mt-4 rounded-lg border border-dashed border-zinc-800 px-4 py-6 text-center text-sm text-zinc-500">
                Nenhuma cópia ainda. A primeira sai sozinha quando você abrir o
                painel, ou agora no botão acima.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-zinc-800">
                {backups.map((b) => (
                  <li
                    key={b.arquivo}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <span className="block truncate text-sm text-zinc-200">
                        {formatQuando(b.em)}
                      </span>
                      <span className="text-xs text-zinc-500">
                        {b.arquivo} · {formatTamanho(b.bytes)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <a
                        href={`/api/backup/${b.arquivo}`}
                        download
                        className="rounded-md px-2.5 py-1 text-xs font-medium text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                      >
                        Baixar
                      </a>
                      <AcaoBotao
                        acao={excluirBackup.bind(null, b.arquivo)}
                        variant="ghost"
                        confirmar={`Apagar a cópia de ${formatQuando(b.em)}?`}
                      >
                        Apagar
                      </AcaoBotao>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <p className="mt-4 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
              Para restaurar: pare o servidor, renomeie o arquivo de backup para{" "}
              <code>dev.db</code> na raiz do projeto e suba de novo. Os{" "}
              <code>dev.db-wal</code> e <code>dev.db-shm</code> que sobrarem
              podem ser apagados junto com o banco antigo.
            </p>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Como o custo é calculado">
            <ol className="space-y-3 text-sm text-zinc-400">
              <li>
                <strong className="text-zinc-200">Filamento</strong> — gramas ×
                custo por grama do rolo, que já inclui o frete rateado.
              </li>
              <li>
                <strong className="text-zinc-200">Energia</strong> — (watts ÷
                1000) × horas × tarifa.
              </li>
              <li>
                <strong className="text-zinc-200">Depreciação</strong> — valor da
                impressora ÷ vida útil × horas, se ligada acima.
              </li>
              <li>
                <strong className="text-zinc-200">Manutenção e extras</strong> —
                somados por cima.
              </li>
            </ol>
            <p className="mt-4 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
              Os valores usados ficam congelados em cada impressão. Alterar a
              tarifa ou o preço de um rolo depois não reescreve o histórico.
            </p>
          </Card>

          {totalImpressoras === 0 && (
            <Card title="Começar rápido">
              <p className="mb-3 text-sm text-zinc-400">
                Cria uma impressora e dois rolos de exemplo para você testar o
                fluxo sem digitar nada.
              </p>
              <AcaoBotao acao={criarDadosExemplo} variant="secondary">
                Criar dados de exemplo
              </AcaoBotao>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
