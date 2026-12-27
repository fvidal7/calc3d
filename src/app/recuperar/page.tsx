import Link from "next/link";
import { Recuperacao } from "@/components/Recuperacao";
import { Button, EmptyState, PageHeader } from "@/components/ui";
import { getRecuperar } from "@/lib/catalogo";
import { sincronizarPasta } from "@/lib/pasta";

export const dynamic = "force-dynamic";

export default async function RecuperarPage() {
  await sincronizarPasta();
  const { itens, contexto } = await getRecuperar();

  return (
    <>
      <PageHeader
        titulo="O que você já imprimiu?"
        descricao="Marque o que saiu da impressora. Cada um entra no histórico com a data do arquivo."
        action={
          <Link href="/">
            <Button variant="ghost">Voltar ao início</Button>
          </Link>
        }
      />
      {itens.length === 0 ? (
        <EmptyState
          titulo="Tudo respondido"
          descricao="Nenhum arquivo da pasta está esperando resposta."
        />
      ) : (
        <Recuperacao itens={itens} contexto={contexto} />
      )}
    </>
  );
}
