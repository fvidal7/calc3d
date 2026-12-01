-- CreateTable
CREATE TABLE "Produto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "precoTabelaCents" INTEGER,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "foto" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Projeto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "status" TEXT NOT NULL DEFAULT 'em_andamento',
    "produtoId" TEXT,
    "dataInicio" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dataFim" DATETIME,
    "horasMaoObra" REAL NOT NULL DEFAULT 0,
    "precoTabelaCents" INTEGER,
    "foto" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Projeto_produtoId_fkey" FOREIGN KEY ("produtoId") REFERENCES "Produto" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Projeto" ("criadoEm", "dataFim", "dataInicio", "descricao", "foto", "horasMaoObra", "id", "nome", "precoTabelaCents", "status") SELECT "criadoEm", "dataFim", "dataInicio", "descricao", "foto", "horasMaoObra", "id", "nome", "precoTabelaCents", "status" FROM "Projeto";
DROP TABLE "Projeto";
ALTER TABLE "new_Projeto" RENAME TO "Projeto";
CREATE INDEX "Projeto_status_idx" ON "Projeto"("status");
CREATE INDEX "Projeto_produtoId_idx" ON "Projeto"("produtoId");
CREATE TABLE "new_VendaItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "vendaId" TEXT NOT NULL,
    "projetoId" TEXT,
    "produtoId" TEXT,
    "avulso" BOOLEAN NOT NULL DEFAULT false,
    "descricao" TEXT NOT NULL,
    "quantidade" INTEGER NOT NULL DEFAULT 1,
    "precoUnitarioCents" INTEGER NOT NULL,
    "custoUnitarioSnap" REAL NOT NULL,
    "custoCents" INTEGER NOT NULL,
    CONSTRAINT "VendaItem_vendaId_fkey" FOREIGN KEY ("vendaId") REFERENCES "Venda" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "VendaItem_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "VendaItem_produtoId_fkey" FOREIGN KEY ("produtoId") REFERENCES "Produto" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_VendaItem" ("avulso", "custoCents", "custoUnitarioSnap", "descricao", "id", "precoUnitarioCents", "projetoId", "quantidade", "vendaId") SELECT "avulso", "custoCents", "custoUnitarioSnap", "descricao", "id", "precoUnitarioCents", "projetoId", "quantidade", "vendaId" FROM "VendaItem";
DROP TABLE "VendaItem";
ALTER TABLE "new_VendaItem" RENAME TO "VendaItem";
CREATE INDEX "VendaItem_vendaId_idx" ON "VendaItem"("vendaId");
CREATE INDEX "VendaItem_projetoId_idx" ON "VendaItem"("projetoId");
CREATE INDEX "VendaItem_produtoId_idx" ON "VendaItem"("produtoId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "Produto_ativo_idx" ON "Produto"("ativo");
