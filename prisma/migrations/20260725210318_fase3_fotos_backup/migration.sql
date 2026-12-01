-- AlterTable
ALTER TABLE "Impressao" ADD COLUMN "foto" TEXT;

-- AlterTable
ALTER TABLE "Projeto" ADD COLUMN "foto" TEXT;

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
    "atualizadoEm" DATETIME NOT NULL
);
INSERT INTO "new_Configuracao" ("alertaEstoqueG", "atualizadoEm", "custoKwh", "custoMaoObraHoraCents", "id", "margemPadraoPct", "moeda", "usarDepreciacao") SELECT "alertaEstoqueG", "atualizadoEm", "custoKwh", "custoMaoObraHoraCents", "id", "margemPadraoPct", "moeda", "usarDepreciacao" FROM "Configuracao";
DROP TABLE "Configuracao";
ALTER TABLE "new_Configuracao" RENAME TO "Configuracao";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
