import { CatalogoGrade } from "@/components/CatalogoGrade";
import { SoltarArquivo } from "@/components/SoltarArquivo";
import { getCatalogo } from "@/lib/catalogo";
import { sincronizarPasta } from "@/lib/pasta";

export const dynamic = "force-dynamic";

export default async function CatalogoPage() {
  await sincronizarPasta();
  const catalogo = await getCatalogo();

  return (
    <>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-zinc-50">Catálogo</h1>
        <div className="flex flex-wrap items-center gap-2">
          <SoltarArquivo />
        </div>
      </header>
      <CatalogoGrade {...catalogo} />
    </>
  );
}
