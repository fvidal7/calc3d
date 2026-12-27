/**
 * Copia consistente do banco, para o atalho guardar antes de aplicar migrações.
 *
 *   node scripts/copiar-banco.mjs <origem> <destino>
 *
 * VACUUM INTO e não cópia de arquivo: em modo WAL as últimas escritas ficam no
 * .db-wal, e copiar só o .db daria um arquivo válido e desatualizado, sem aviso.
 */
import Database from "better-sqlite3";

const [origem, destino] = process.argv.slice(2);
if (!origem || !destino) {
  console.error("Uso: node scripts/copiar-banco.mjs <origem> <destino>");
  process.exit(1);
}

const banco = new Database(origem, { fileMustExist: true });
banco.prepare("VACUUM INTO ?").run(destino);
banco.close();

const copia = new Database(destino, { readonly: true, fileMustExist: true });
const estado = copia.pragma("integrity_check", { simple: true });
copia.close();
if (estado !== "ok") {
  console.error(`A cópia saiu com problema: ${estado}`);
  process.exit(1);
}
