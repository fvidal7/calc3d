import Link from "next/link";
import { PedidoForm } from "@/components/PedidoForm";
import { Button, Card, PageHeader } from "@/components/ui";
import { formatBRL } from "@/lib/money";
import {
  getCanaisUsados,
  getConfiguracao,
  getItensParaPedido,
} from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function NovoPedidoPage({
  searchParams,
}: {
  searchParams: Promise<{ projeto?: string; produto?: string }>;
}) {
  const { projeto, produto } = await searchParams;

  const [itens, canais, config] = await Promise.all([
    getItensParaPedido(produto),
    getCanaisUsados(),
    getConfiguracao(),
  ]);

  // Os dois atalhos chegam aqui: `?projeto=` da tela do projeto e `?produto=`
  // da do catálogo. Viram o mesmo valor prefixado que a linha usa.
  const alvoInicial = produto
    ? `produto:${produto}`
    : projeto
      ? `projeto:${projeto}`
      : undefined;

  const voltar = (
    <div className="flex flex-wrap items-center gap-2">
      <Link href="/vendas">
        <Button variant="ghost">← Vendas</Button>
      </Link>
    </div>
  );

  const prontas = itens.reduce((s, i) => s + Math.max(0, i.disponivel), 0);
  const paradoCents = itens.reduce(
    (s, i) => s + Math.max(0, i.disponivel) * i.custoPorPecaCents,
    0,
  );

  return (
    <>
      <PageHeader
        titulo="Novo pedido"
        descricao={
          // Sem nada cadastrado a tela continua aberta: o pedido pode ser só de
          // itens avulsos, e travar aqui obrigaria a criar um produto de
          // mentira para registrar uma revenda.
          itens.length === 0
            ? "Nada cadastrado ainda — o pedido sai com itens avulsos, de custo digitado."
            : `${prontas} peça(s) pronta(s) em estoque · ${formatBRL(paradoCents)} de custo parado`
        }
        action={voltar}
      />

      <div className="max-w-4xl">
        <Card title="Pedido">
          {/* Um pedido leva itens diferentes num frete só. O que é do envio
              fica no cabeçalho, o que é da peça fica na linha, e o rateio
              devolve o lucro item a item. */}
          <PedidoForm
            itens={itens}
            canais={canais}
            config={config}
            alvoInicial={alvoInicial}
          />

          {itens.length === 0 && (
            <p className="mt-4 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
              O custo de um item avulso é digitado à mão porque não há de onde
              lê-lo. Para o custo vir das impressões — e ficar congelado sozinho
              —{" "}
              <Link href="/projetos" className="text-orange-400 hover:underline">
                crie um projeto
              </Link>{" "}
              ou{" "}
              <Link href="/produtos" className="text-orange-400 hover:underline">
                um produto
              </Link>
              .
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
