"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { ARREDONDAMENTOS } from "@/lib/preco";
import { parseCents, parseDecimal } from "@/lib/money";
import { ehPasta } from "@/lib/pasta";
import type { ActionState } from "@/lib/actionState";

export async function salvarConfiguracao(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const custoKwh = parseDecimal(formData.get("custoKwh"));
  if (custoKwh <= 0) {
    return { erro: "Informe a tarifa de energia (R$/kWh) — ela é a base do cálculo." };
  }

  const taxaPlataformaPct = parseDecimal(formData.get("taxaPlataformaPct"));
  if (taxaPlataformaPct < 0 || taxaPlataformaPct >= 100) {
    return { erro: "A taxa da plataforma tem de ficar entre 0% e 100%." };
  }

  const impostoPct = parseDecimal(formData.get("impostoPct"));
  if (impostoPct < 0 || impostoPct >= 100) {
    return { erro: "O imposto tem de ficar entre 0% e 100%." };
  }
  // Taxa e imposto saem os dois do preço: juntos passando de 100% não existe
  // preço que feche a conta, e o painel só mostraria erro.
  if (taxaPlataformaPct + impostoPct >= 100) {
    return { erro: "Taxa da plataforma mais imposto não podem chegar a 100% do preço." };
  }

  const arredondarBruto = String(formData.get("arredondarPreco") ?? "nenhum");
  const arredondarPreco = ARREDONDAMENTOS.some((a) => a.valor === arredondarBruto)
    ? arredondarBruto
    : "nenhum";

  // Prazos em dias: inteiros e não negativos. 0 desliga (nem prazo de entrega
  // sugerido, nem previsão de recebimento).
  const emDias = (campo: string) =>
    Math.max(0, Math.round(parseDecimal(formData.get(campo))));

  const pastaModelos = String(formData.get("pastaModelos") ?? "").trim() || null;
  if (pastaModelos && !(await ehPasta(pastaModelos))) {
    return { erro: `Não encontrei a pasta ${pastaModelos}.` };
  }

  const alertaEstoqueG = parseDecimal(formData.get("alertaEstoqueG"));
  const dados = {
    pastaModelos,
    custoKwh,
    custoMaoObraHoraCents: parseCents(formData.get("custoMaoObraHora")),
    margemPadraoPct: parseDecimal(formData.get("margemPadraoPct")),
    usarDepreciacao: formData.get("usarDepreciacao") === "on",
    backupAutomatico: formData.get("backupAutomatico") === "on",
    alertaEstoqueG: alertaEstoqueG > 0 ? alertaEstoqueG : 150,
    taxaPlataformaPct,
    taxaFixaVendaCents: parseCents(formData.get("taxaFixaVenda")),
    custoEmbalagemCents: parseCents(formData.get("custoEmbalagem")),
    arredondarPreco,
    impostoPct,
    prazoEntregaDias: emDias("prazoEntregaDias"),
    prazoRecebimentoDias: emDias("prazoRecebimentoDias"),
  };

  await prisma.configuracao.upsert({
    where: { id: 1 },
    update: dados,
    create: { id: 1, ...dados },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Popula o banco com uma impressora e dois rolos, só para destravar o teste inicial. */
export async function criarDadosExemplo(): Promise<ActionState> {
  const jaTem = await prisma.impressora.count();
  if (jaTem > 0) {
    return { erro: "Já existem impressoras cadastradas — nada foi criado." };
  }

  await prisma.impressora.create({
    data: {
      nome: "Impressora principal",
      modelo: "Ender 3 V2",
      potenciaMediaW: 110,
      valorCompraCents: 150000,
      vidaUtilHoras: 5000,
      custoManutencaoHoraCents: 10,
    },
  });

  await prisma.filamento.createMany({
    data: [
      {
        marca: "3D Fila",
        material: "PLA",
        cor: "Preto",
        densidade: 1.24,
        pesoLiquidoG: 1000,
        pesoRestanteG: 1000,
        precoPagoCents: 8990,
        freteCents: 1500,
        fornecedor: "Loja exemplo",
      },
      {
        marca: "Voolt3D",
        material: "PETG",
        cor: "Cinza",
        densidade: 1.27,
        pesoLiquidoG: 1000,
        pesoRestanteG: 640,
        precoPagoCents: 11500,
        fornecedor: "Loja exemplo",
      },
    ],
  });

  revalidatePath("/", "layout");
  return { ok: true };
}
