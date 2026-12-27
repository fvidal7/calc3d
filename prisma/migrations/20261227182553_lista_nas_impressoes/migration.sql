-- Escrita à mão: o Prisma recriaria a tabela de impressões inteira para somar
-- uma coluna nula, e o SQLite aceita ADD COLUMN com a referência junto.
ALTER TABLE "Impressao" ADD COLUMN "listaId" TEXT REFERENCES "Lista" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "Impressao_listaId_idx" ON "Impressao"("listaId");

-- O que já tinha saído de uma lista continua nela.
UPDATE "Impressao" SET "listaId" = (
  SELECT "listaId" FROM "Trabalho" WHERE "Trabalho"."impressaoId" = "Impressao"."id"
);
