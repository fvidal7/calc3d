-- AlterTable
ALTER TABLE "Configuracao" ADD COLUMN "pastaModelos" TEXT;

-- AlterTable
ALTER TABLE "Filamento" ADD COLUMN "corHex" TEXT;

-- AlterTable
ALTER TABLE "ImpressaoFilamento" ADD COLUMN "gramasBaixadas" REAL;

-- CreateTable
CREATE TABLE "Arquivo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "caminho" TEXT,
    "nome" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "tamanhoBytes" INTEGER NOT NULL DEFAULT 0,
    "modificadoEm" DATETIME NOT NULL,
    "fatiado" BOOLEAN NOT NULL DEFAULT false,
    "tempoHoras" REAL NOT NULL DEFAULT 0,
    "gramas" REAL NOT NULL DEFAULT 0,
    "material" TEXT,
    "partes" TEXT NOT NULL DEFAULT '[]',
    "miniatura" TEXT,
    "antigo" BOOLEAN NOT NULL DEFAULT false,
    "sumiu" BOOLEAN NOT NULL DEFAULT false,
    "produtoId" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Arquivo_produtoId_fkey" FOREIGN KEY ("produtoId") REFERENCES "Produto" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Miniatura" (
    "hash" TEXT NOT NULL PRIMARY KEY,
    "png" BLOB NOT NULL
);

-- CreateTable
CREATE TABLE "Trabalho" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "arquivoId" TEXT NOT NULL,
    "listaId" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'novo',
    "estadoAnterior" TEXT,
    "impressaoId" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvidoEm" DATETIME,
    CONSTRAINT "Trabalho_arquivoId_fkey" FOREIGN KEY ("arquivoId") REFERENCES "Arquivo" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Trabalho_listaId_fkey" FOREIGN KEY ("listaId") REFERENCES "Lista" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Trabalho_impressaoId_fkey" FOREIGN KEY ("impressaoId") REFERENCES "Impressao" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Lista" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "nota" TEXT,
    "arquivada" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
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
    "produtoId" TEXT,
    "arquivoId" TEXT,
    "miniatura" TEXT,
    "tempoHoras" REAL NOT NULL,
    "qtdPecas" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'sucesso',
    "custoExtraCents" INTEGER NOT NULL DEFAULT 0,
    "observacoes" TEXT,
    "foto" TEXT,
    "custoKwhSnap" REAL NOT NULL,
    "potenciaWSnap" REAL NOT NULL,
    "custoFilamentoCents" INTEGER NOT NULL,
    "custoEnergiaCents" INTEGER NOT NULL,
    "custoDepreciacaoCents" INTEGER NOT NULL DEFAULT 0,
    "custoManutencaoCents" INTEGER NOT NULL DEFAULT 0,
    "custoTotalCents" INTEGER NOT NULL,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Impressao_impressoraId_fkey" FOREIGN KEY ("impressoraId") REFERENCES "Impressora" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Impressao_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "Projeto" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Impressao_produtoId_fkey" FOREIGN KEY ("produtoId") REFERENCES "Produto" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Impressao_arquivoId_fkey" FOREIGN KEY ("arquivoId") REFERENCES "Arquivo" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Impressao" ("criadoEm", "custoDepreciacaoCents", "custoEnergiaCents", "custoExtraCents", "custoFilamentoCents", "custoKwhSnap", "custoManutencaoCents", "custoTotalCents", "data", "foto", "id", "impressoraId", "nome", "observacoes", "potenciaWSnap", "projetoId", "qtdPecas", "status", "tempoHoras") SELECT "criadoEm", "custoDepreciacaoCents", "custoEnergiaCents", "custoExtraCents", "custoFilamentoCents", "custoKwhSnap", "custoManutencaoCents", "custoTotalCents", "data", "foto", "id", "impressoraId", "nome", "observacoes", "potenciaWSnap", "projetoId", "qtdPecas", "status", "tempoHoras" FROM "Impressao";
DROP TABLE "Impressao";
ALTER TABLE "new_Impressao" RENAME TO "Impressao";
CREATE INDEX "Impressao_data_idx" ON "Impressao"("data");
CREATE INDEX "Impressao_status_idx" ON "Impressao"("status");
CREATE INDEX "Impressao_projetoId_idx" ON "Impressao"("projetoId");
CREATE INDEX "Impressao_produtoId_idx" ON "Impressao"("produtoId");
CREATE TABLE "new_Produto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "precoTabelaCents" INTEGER,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "foto" TEXT,
    "categoria" TEXT,
    "origem" TEXT NOT NULL DEFAULT 'manual',
    "fonte" TEXT,
    "capa" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Produto" ("ativo", "criadoEm", "descricao", "foto", "id", "nome", "precoTabelaCents") SELECT "ativo", "criadoEm", "descricao", "foto", "id", "nome", "precoTabelaCents" FROM "Produto";
DROP TABLE "Produto";
ALTER TABLE "new_Produto" RENAME TO "Produto";
CREATE UNIQUE INDEX "Produto_fonte_key" ON "Produto"("fonte");
CREATE INDEX "Produto_ativo_idx" ON "Produto"("ativo");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Arquivo_caminho_key" ON "Arquivo"("caminho");

-- CreateIndex
CREATE INDEX "Arquivo_produtoId_idx" ON "Arquivo"("produtoId");

-- CreateIndex
CREATE INDEX "Arquivo_hash_idx" ON "Arquivo"("hash");

-- CreateIndex
CREATE UNIQUE INDEX "Trabalho_impressaoId_key" ON "Trabalho"("impressaoId");

-- CreateIndex
CREATE INDEX "Trabalho_estado_idx" ON "Trabalho"("estado");

-- CreateIndex
CREATE INDEX "Trabalho_listaId_idx" ON "Trabalho"("listaId");

-- CreateIndex
CREATE INDEX "Trabalho_arquivoId_idx" ON "Trabalho"("arquivoId");
