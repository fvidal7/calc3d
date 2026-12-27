import { deflateRawSync } from "node:zlib";

/** ZIP mínimo, só com o que o leitor consulta. */
export function zip(arquivos) {
  const locais = [];
  const centrais = [];
  let offset = 0;
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const n = Buffer.from(nome);
    const cru = Buffer.from(conteudo);
    const dados = deflateRawSync(cru);
    const l = Buffer.alloc(30);
    l.writeUInt32LE(0x04034b50, 0);
    l.writeUInt16LE(8, 8);
    l.writeUInt32LE(dados.length, 18);
    l.writeUInt32LE(cru.length, 22);
    l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(8, 10);
    c.writeUInt32LE(dados.length, 20);
    c.writeUInt32LE(cru.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(offset, 42);
    locais.push(l, n, dados);
    centrais.push(c, n);
    offset += 30 + n.length + dados.length;
  }
  const central = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(Object.keys(arquivos).length, 8);
  fim.writeUInt16LE(Object.keys(arquivos).length, 10);
  fim.writeUInt32LE(central.length, 12);
  fim.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locais, central, fim]));
}
