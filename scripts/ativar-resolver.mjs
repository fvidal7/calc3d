/**
 * Liga o `resolver-ts.mjs` antes de o teste carregar qualquer módulo.
 * Usado pelos scripts de teste via `node --import ./scripts/ativar-resolver.mjs`.
 *
 * São dois arquivos porque o hook roda numa thread separada: quem registra não
 * pode ser o próprio módulo registrado.
 */
import { register } from "node:module";

register("./resolver-ts.mjs", import.meta.url);
