-- Fase 5.4 — encomendas, devolução apurada, recebimento e itens avulsos.
--
-- Só entram colunas NOVAS, todas com default, então o rebuild que o SQLite
-- obriga carrega todas as colunas antigas no INSERT ... SELECT: nenhum dado
-- muda de lugar. O que foi acrescentado à mão está no fim do arquivo.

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
    "prazoEntregaDias" INTEGER NOT NULL DEFAULT 0,
    "prazoRecebimentoDias" INTEGER NOT NULL DEFAULT 30,
    "atualizadoEm" DATETIME NOT NULL
);
INSERT INTO "new_Configuracao" ("alertaEstoqueG", "arredondarPreco", "atualizadoEm", "backupAutomatico", "custoEmbalagemCents", "custoKwh", "custoMaoObraHoraCents", "id", "impostoPct", "margemPadraoPct", "moeda", "taxaFixaVendaCents", "taxaPlataformaPct", "usarDepreciacao") SELECT "alertaEstoqueG", "arredondarPreco", "atualizadoEm", "backupAutomatico", "custoEmbalagemCents", "custoKwh", "custoMaoObraHoraCents", "id", "impostoPct", "margemPadraoPct", "moeda", "taxaFixaVendaCents", "taxaPlataformaPct", "usarDepreciacao" FROM "Configuracao";
DROP TABLE "Configuracao";
ALTER TABLE "new_Configuracao" RENAME TO "Configuracao";
CREATE TABLE "new_Venda" (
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
    "previsaoRecebimento" DATETIME,
    "prazoEntrega" DATETIME,
    "pecaVoltouEstoque" BOOLEAN NOT NULL DEFAULT true,
    "taxaEstornada" BOOLEAN NOT NULL DEFAULT false,
    "custoDevolucaoCents" INTEGER NOT NULL DEFAULT 0,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Venda" ("canal", "comprador", "criadoEm", "data", "dataRecebimento", "descontoCents", "freteCobradoCents", "freteEmbalagemCents", "id", "impostoPctSnap", "observacoes", "status", "taxaFixaCents", "taxaPlataformaPctSnap") SELECT "canal", "comprador", "criadoEm", "data", "dataRecebimento", "descontoCents", "freteCobradoCents", "freteEmbalagemCents", "id", "impostoPctSnap", "observacoes", "status", "taxaFixaCents", "taxaPlataformaPctSnap" FROM "Venda";
DROP TABLE "Venda";
ALTER TABLE "new_Venda" RENAME TO "Venda";
CREATE INDEX "Venda_data_idx" ON "Venda"("data");
CREATE INDEX "Venda_status_idx" ON "Venda"("status");
CREATE TABLE "new_VendaItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "vendaId" TEXT NOT NULL,
    "projetoId" TEXT,
    "avulso" BOOLEAN NOT NULL DEFAULT false,
    "descricao" TEXT NOT NULL,
    "quantidade" INTEGER NOT NULL DEFAULT 1,
    "precoUnitarioCents" INTEGER NOT NULL,
    "custoUnitarioSnap" REAL NOT NULL,
    "custoCents" INTEGER NOT NULL,
    CONSTRAINT "VendaItem_vendaId_fkey" FOREIGN KEY ("vendaId") REFERENCES "Venda" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "VendaItem_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_VendaItem" ("custoCents", "custoUnitarioSnap", "descricao", "id", "precoUnitarioCents", "projetoId", "quantidade", "vendaId") SELECT "custoCents", "custoUnitarioSnap", "descricao", "id", "precoUnitarioCents", "projetoId", "quantidade", "vendaId" FROM "VendaItem";
DROP TABLE "VendaItem";
ALTER TABLE "new_VendaItem" RENAME TO "VendaItem";
CREATE INDEX "VendaItem_vendaId_idx" ON "VendaItem"("vendaId");
CREATE INDEX "VendaItem_projetoId_idx" ON "VendaItem"("projetoId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- MigrateData: quem já vendeu e ainda não recebeu ganha vencimento.
--
-- Sem isto, todo pedido antigo em aberto entraria na fase 5.4 como "a receber
-- sem data", e a única coisa que a tela nova poderia dizer sobre ele é o que
-- já dizia antes. A previsão sai da data do pedido mais o prazo configurado
-- (D+30 no padrão) — é a mesma conta que o formulário passa a fazer, aplicada
-- ao histórico. Pedido já recebido e pedido que não fatura ficam de fora:
-- vencimento de dinheiro que já caiu, ou que nunca vai cair, é ruído.
UPDATE "Venda"
SET "previsaoRecebimento" = datetime(
    "data",
    '+' || COALESCE(
        (SELECT c."prazoRecebimentoDias" FROM "Configuracao" c WHERE c."id" = 1),
        30
    ) || ' days'
)
WHERE "dataRecebimento" IS NULL
  AND "status" IN ('pago', 'enviado', 'entregue');
