-- CreateTable
CREATE TABLE "Variacao" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "produtoId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "peca" TEXT,
    "arquivo" TEXT NOT NULL,
    "valores" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'gerando',
    "erro" TEXT,
    "larguraMm" REAL,
    "profundidadeMm" REAL,
    "alturaMm" REAL,
    "segundos" INTEGER,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Variacao_produtoId_fkey" FOREIGN KEY ("produtoId") REFERENCES "Produto" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Variacao_arquivo_key" ON "Variacao"("arquivo");

-- CreateIndex
CREATE INDEX "Variacao_produtoId_idx" ON "Variacao"("produtoId");
