-- CreateTable
CREATE TABLE "Configuracao" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "custoKwh" REAL NOT NULL DEFAULT 0.85,
    "moeda" TEXT NOT NULL DEFAULT 'BRL',
    "custoMaoObraHoraCents" INTEGER NOT NULL DEFAULT 0,
    "margemPadraoPct" REAL NOT NULL DEFAULT 0,
    "usarDepreciacao" BOOLEAN NOT NULL DEFAULT false,
    "alertaEstoqueG" REAL NOT NULL DEFAULT 150,
    "atualizadoEm" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Impressora" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "modelo" TEXT,
    "potenciaMediaW" REAL NOT NULL,
    "valorCompraCents" INTEGER,
    "vidaUtilHoras" REAL,
    "custoManutencaoHoraCents" INTEGER NOT NULL DEFAULT 0,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Filamento" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "marca" TEXT NOT NULL,
    "material" TEXT NOT NULL,
    "cor" TEXT NOT NULL,
    "densidade" REAL,
    "pesoLiquidoG" REAL NOT NULL DEFAULT 1000,
    "pesoRestanteG" REAL NOT NULL,
    "precoPagoCents" INTEGER NOT NULL,
    "freteCents" INTEGER NOT NULL DEFAULT 0,
    "dataCompra" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fornecedor" TEXT,
    "url" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ativo',
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Impressao" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "data" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "impressoraId" TEXT NOT NULL,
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
    CONSTRAINT "Impressao_impressoraId_fkey" FOREIGN KEY ("impressoraId") REFERENCES "Impressora" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ImpressaoFilamento" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "impressaoId" TEXT NOT NULL,
    "filamentoId" TEXT NOT NULL,
    "gramasUsadas" REAL NOT NULL,
    "custoPorGramaSnap" REAL NOT NULL,
    "custoCents" INTEGER NOT NULL,
    CONSTRAINT "ImpressaoFilamento_impressaoId_fkey" FOREIGN KEY ("impressaoId") REFERENCES "Impressao" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ImpressaoFilamento_filamentoId_fkey" FOREIGN KEY ("filamentoId") REFERENCES "Filamento" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Filamento_status_idx" ON "Filamento"("status");

-- CreateIndex
CREATE INDEX "Impressao_data_idx" ON "Impressao"("data");

-- CreateIndex
CREATE INDEX "Impressao_status_idx" ON "Impressao"("status");

-- CreateIndex
CREATE INDEX "ImpressaoFilamento_impressaoId_idx" ON "ImpressaoFilamento"("impressaoId");

-- CreateIndex
CREATE INDEX "ImpressaoFilamento_filamentoId_idx" ON "ImpressaoFilamento"("filamentoId");
