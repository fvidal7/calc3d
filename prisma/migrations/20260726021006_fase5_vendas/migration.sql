-- Fase 5 — controle de vendas.
--
-- Escrita à mão. O diff automático do Prisma tratava `precoVendaCents` como
-- coluna removida ("All the data in the column will be lost") e o INSERT do
-- rebuild, sem ela, apagaria o preço de todos os projetos já vendidos. Aqui a
-- coluna é RENOMEADA, e o histórico de venda que ela guardava é convertido em
-- registros de verdade nas tabelas novas.
--
-- A troca de nome é também uma troca de significado:
--   antes  precoVendaCents  = "vendi por X"  (fato, um por projeto)
--   agora  precoTabelaCents = "vendo por X"  (intenção, preço de catálogo)
-- O fato passa a morar em Venda/VendaItem, que aceita vender o mesmo projeto
-- várias vezes e vários projetos no mesmo pedido.

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Configuracao" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "custoKwh" REAL NOT NULL DEFAULT 0.85,
    "moeda" TEXT NOT NULL DEFAULT 'BRL',
    "custoMaoObraHoraCents" INTEGER NOT NULL DEFAULT 0,
    "margemPadraoPct" REAL NOT NULL DEFAULT 0,
    "usarDepreciacao" BOOLEAN NOT NULL DEFAULT false,
    "alertaEstoqueG" REAL NOT NULL DEFAULT 150,
    "backupAutomatico" BOOLEAN NOT NULL DEFAULT true,
    "taxaPlataformaPct" REAL NOT NULL DEFAULT 0,
    "taxaFixaVendaCents" INTEGER NOT NULL DEFAULT 0,
    "custoEmbalagemCents" INTEGER NOT NULL DEFAULT 0,
    "arredondarPreco" TEXT NOT NULL DEFAULT 'nenhum',
    "impostoPct" REAL NOT NULL DEFAULT 0,
    "atualizadoEm" DATETIME NOT NULL
);
INSERT INTO "new_Configuracao" ("alertaEstoqueG", "arredondarPreco", "atualizadoEm", "backupAutomatico", "custoEmbalagemCents", "custoKwh", "custoMaoObraHoraCents", "id", "margemPadraoPct", "moeda", "taxaFixaVendaCents", "taxaPlataformaPct", "usarDepreciacao") SELECT "alertaEstoqueG", "arredondarPreco", "atualizadoEm", "backupAutomatico", "custoEmbalagemCents", "custoKwh", "custoMaoObraHoraCents", "id", "margemPadraoPct", "moeda", "taxaFixaVendaCents", "taxaPlataformaPct", "usarDepreciacao" FROM "Configuracao";
DROP TABLE "Configuracao";
ALTER TABLE "new_Configuracao" RENAME TO "Configuracao";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- AlterTable: preserva o valor e a posição da coluna (SQLite >= 3.25).
ALTER TABLE "Projeto" RENAME COLUMN "precoVendaCents" TO "precoTabelaCents";

-- CreateTable
CREATE TABLE "Venda" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "data" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'pago',
    "canal" TEXT NOT NULL DEFAULT '',
    "comprador" TEXT,
    "observacoes" TEXT,
    "descontoCents" INTEGER NOT NULL DEFAULT 0,
    "freteCobradoCents" INTEGER NOT NULL DEFAULT 0,
    "freteEmbalagemCents" INTEGER NOT NULL DEFAULT 0,
    "taxaPlataformaPctSnap" REAL NOT NULL DEFAULT 0,
    "taxaFixaCents" INTEGER NOT NULL DEFAULT 0,
    "impostoPctSnap" REAL NOT NULL DEFAULT 0,
    "dataRecebimento" DATETIME,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "VendaItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "vendaId" TEXT NOT NULL,
    "projetoId" TEXT,
    "descricao" TEXT NOT NULL,
    "quantidade" INTEGER NOT NULL DEFAULT 1,
    "precoUnitarioCents" INTEGER NOT NULL,
    "custoUnitarioSnap" REAL NOT NULL,
    "custoCents" INTEGER NOT NULL,
    CONSTRAINT "VendaItem_vendaId_fkey" FOREIGN KEY ("vendaId") REFERENCES "Venda" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "VendaItem_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Venda_data_idx" ON "Venda"("data");

-- CreateIndex
CREATE INDEX "Venda_status_idx" ON "Venda"("status");

-- CreateIndex
CREATE INDEX "VendaItem_vendaId_idx" ON "VendaItem"("vendaId");

-- CreateIndex
CREATE INDEX "VendaItem_projetoId_idx" ON "VendaItem"("projetoId");

-- MigrateData: cada projeto que tinha preço vira uma venda de uma unidade.
--
-- A data é a de conclusão do projeto — é o que existe de mais próximo da data
-- da venda — e o status é `entregue`: são vendas passadas, já fechadas. Taxas,
-- frete e canal ficam em zero/vazio porque a fase 4 não os registrava;
-- preencher com o padrão atual das configurações seria inventar história.
--
-- Os ids são derivados do id do projeto para que os dois INSERTs se encontrem
-- sem um passo intermediário, e para a migração continuar reconhecível no banco.
INSERT INTO "Venda" (
    "id", "data", "status", "canal", "observacoes",
    "descontoCents", "freteCobradoCents", "freteEmbalagemCents",
    "taxaPlataformaPctSnap", "taxaFixaCents", "impostoPctSnap",
    "dataRecebimento", "criadoEm"
)
SELECT
    'venda_fase4_' || p."id",
    COALESCE(p."dataFim", p."criadoEm"),
    'entregue',
    '',
    'Importada do campo "preço de venda" do projeto. Taxas, frete e canal não eram registrados antes da fase 5.',
    0, 0, 0,
    0, 0, 0,
    COALESCE(p."dataFim", p."criadoEm"),
    p."criadoEm"
FROM "Projeto" p
WHERE p."precoTabelaCents" IS NOT NULL;

-- O custo unitário congelado sai das três parcelas do custo do projeto, todas
-- já gravadas em centavos: impressões (inclusive as que falharam), peças
-- compradas e mão de obra. É a mesma conta do calcularProjeto().
INSERT INTO "VendaItem" (
    "id", "vendaId", "projetoId", "descricao",
    "quantidade", "precoUnitarioCents", "custoUnitarioSnap", "custoCents"
)
SELECT
    'vitem_fase4_' || p."id",
    'venda_fase4_' || p."id",
    p."id",
    p."nome",
    1,
    p."precoTabelaCents",
    (
        (SELECT COALESCE(SUM(i."custoTotalCents"), 0) FROM "Impressao" i WHERE i."projetoId" = p."id")
      + (SELECT COALESCE(SUM(pp."custoCents"), 0) FROM "ProjetoPeca" pp WHERE pp."projetoId" = p."id")
      + CAST(ROUND(MAX(p."horasMaoObra", 0) * COALESCE((SELECT c."custoMaoObraHoraCents" FROM "Configuracao" c WHERE c."id" = 1), 0)) AS INTEGER)
    ) / 100.0,
    (
        (SELECT COALESCE(SUM(i."custoTotalCents"), 0) FROM "Impressao" i WHERE i."projetoId" = p."id")
      + (SELECT COALESCE(SUM(pp."custoCents"), 0) FROM "ProjetoPeca" pp WHERE pp."projetoId" = p."id")
      + CAST(ROUND(MAX(p."horasMaoObra", 0) * COALESCE((SELECT c."custoMaoObraHoraCents" FROM "Configuracao" c WHERE c."id" = 1), 0)) AS INTEGER)
    )
FROM "Projeto" p
WHERE p."precoTabelaCents" IS NOT NULL;
