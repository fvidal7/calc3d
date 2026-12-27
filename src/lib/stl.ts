/** Mesa da A1 mini, em mm. Peça maior que isso não imprime inteira. */
export const MESA_MM = 180;

export type Medidas = { x: number; y: number; z: number };

/**
 * Tamanho da peça, lido do STL binário: 80 bytes de cabeçalho, a contagem e, por
 * triângulo, a normal (12 bytes), três vértices (36) e 2 de sobra.
 */
export function medirStl(bytes: Uint8Array): Medidas | null {
  if (bytes.byteLength < 84) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const total = v.getUint32(80, true);
  if (total === 0 || bytes.byteLength < 84 + total * 50) return null;

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < total; t++) {
    for (let n = 0; n < 9; n++) {
      const c = v.getFloat32(84 + t * 50 + 12 + n * 4, true);
      const eixo = n % 3;
      if (c < min[eixo]) min[eixo] = c;
      if (c > max[eixo]) max[eixo] = c;
    }
  }
  const [x, y, z] = max.map((m, i) => Math.round((m - min[i]) * 10) / 10);
  return [x, y, z].every(Number.isFinite) ? { x, y, z } : null;
}

/** Cabe em alguma posição? A peça pode ser girada na mesa. */
export function cabeNaMesa(m: Medidas): boolean {
  return Math.max(m.x, m.y, m.z) <= MESA_MM;
}
