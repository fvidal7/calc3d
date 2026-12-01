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
    "atualizadoEm" DATETIME NOT NULL
);
INSERT INTO "new_Configuracao" ("alertaEstoqueG", "atualizadoEm", "backupAutomatico", "custoKwh", "custoMaoObraHoraCents", "id", "margemPadraoPct", "moeda", "usarDepreciacao") SELECT "alertaEstoqueG", "atualizadoEm", "backupAutomatico", "custoKwh", "custoMaoObraHoraCents", "id", "margemPadraoPct", "moeda", "usarDepreciacao" FROM "Configuracao";
DROP TABLE "Configuracao";
ALTER TABLE "new_Configuracao" RENAME TO "Configuracao";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
