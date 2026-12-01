-- CreateTable
CREATE TABLE "PecaComprada" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "qtdComprada" INTEGER NOT NULL,
    "qtdRestante" INTEGER NOT NULL,
    "precoTotalCents" INTEGER NOT NULL,
    "freteCents" INTEGER NOT NULL DEFAULT 0,
    "dataCompra" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fornecedor" TEXT,
    "url" TEXT,
    "arquivada" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Projeto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "status" TEXT NOT NULL DEFAULT 'em_andamento',
    "dataInicio" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dataFim" DATETIME,
    "horasMaoObra" REAL NOT NULL DEFAULT 0,
    "precoVendaCents" INTEGER,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ProjetoPeca" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projetoId" TEXT NOT NULL,
    "pecaCompradaId" TEXT NOT NULL,
    "quantidadeUsada" INTEGER NOT NULL,
    "custoUnitarioSnap" REAL NOT NULL,
    "custoCents" INTEGER NOT NULL,
    CONSTRAINT "ProjetoPeca_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProjetoPeca_pecaCompradaId_fkey" FOREIGN KEY ("pecaCompradaId") REFERENCES "PecaComprada" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Impressao" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "data" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "impressoraId" TEXT NOT NULL,
    "projetoId" TEXT,
    "tempoHoras" REAL NOT NULL,
    "qtdPecas" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'sucesso',
    "custoExtraCents" INTEGER NOT NULL DEFAULT 0,
    "observacoes" TEXT,
    "custoKwhSnap" REAL NOT NULL,
    "potenciaWSnap" REAL NOT NULL,
    "custoFilamentoCents" INTEGER NOT NULL,
    "custoEnergiaCents" INTEGER NOT NULL,
    "custoDepreciacaoCents" INTEGER NOT NULL DEFAULT 0,
    "custoManutencaoCents" INTEGER NOT NULL DEFAULT 0,
    "custoTotalCents" INTEGER NOT NULL,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Impressao_impressoraId_fkey" FOREIGN KEY ("impressoraId") REFERENCES "Impressora" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Impressao_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Impressao" ("criadoEm", "custoDepreciacaoCents", "custoEnergiaCents", "custoExtraCents", "custoFilamentoCents", "custoKwhSnap", "custoManutencaoCents", "custoTotalCents", "data", "id", "impressoraId", "nome", "observacoes", "potenciaWSnap", "qtdPecas", "status", "tempoHoras") SELECT "criadoEm", "custoDepreciacaoCents", "custoEnergiaCents", "custoExtraCents", "custoFilamentoCents", "custoKwhSnap", "custoManutencaoCents", "custoTotalCents", "data", "id", "impressoraId", "nome", "observacoes", "potenciaWSnap", "qtdPecas", "status", "tempoHoras" FROM "Impressao";
DROP TABLE "Impressao";
ALTER TABLE "new_Impressao" RENAME TO "Impressao";
CREATE INDEX "Impressao_data_idx" ON "Impressao"("data");
CREATE INDEX "Impressao_status_idx" ON "Impressao"("status");
CREATE INDEX "Impressao_projetoId_idx" ON "Impressao"("projetoId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "PecaComprada_arquivada_idx" ON "PecaComprada"("arquivada");

-- CreateIndex
CREATE INDEX "Projeto_status_idx" ON "Projeto"("status");

-- CreateIndex
CREATE INDEX "ProjetoPeca_pecaCompradaId_idx" ON "ProjetoPeca"("pecaCompradaId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjetoPeca_projetoId_pecaCompradaId_key" ON "ProjetoPeca"("projetoId", "pecaCompradaId");
