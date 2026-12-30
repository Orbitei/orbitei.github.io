import { describe, expect, it } from 'vitest';
import { cantosDoPapel, endireitar, separarLinhas, tirarSombra, type Cinza } from '../src/core/papel';

/** Mesa escura com um papel claro (cantos dados) e sombra crescendo para a direita. */
const foto = (dentro: (x: number, y: number) => boolean, w = 120, h = 160): Cinza => ({ w, h, d: Uint8Array.from({ length: w * h }, (_, i) => (dentro(i % w, Math.floor(i / w)) ? 220 : 90) - Math.round(((i % w) / w) * 40)) });

describe('foto do cupom', () => {
  it('acha os cantos do papel na mesa', () => {
    const q = cantosDoPapel(foto((x, y) => x >= 30 && x < 90 && y >= 20 && y < 140))!;
    [[30, 20], [89, 20], [89, 139], [30, 139]].forEach(([x, y], i) => {
      expect(Math.abs(q[i][0] - x)).toBeLessThan(4);
      expect(Math.abs(q[i][1] - y)).toBeLessThan(4);
    });
  });
  it('sem papel separado do fundo, não inventa recorte', () => {
    expect(cantosDoPapel(foto((x, y) => (x - 60) ** 2 + (y - 80) ** 2 < 900 && x + y > 130))).toBeNull();
  });
  it('estica os quatro cantos no retângulo', () => {
    const o = endireitar(foto((x) => x < 60), [[0, 0], [119, 0], [119, 159], [0, 159]], 12, 16);
    expect(o.d[0]).toBeGreaterThan(200);
    expect(o.d[11]).toBeLessThan(70);
  });
  it('a sombra some e a letra fica escura', () => {
    const w = 200;
    const d = Uint8Array.from({ length: w * 60 }, (_, i) => { const x = i % w; const y = Math.floor(i / w); return (y > 27 && y < 32 && x % 20 < 8 ? 0.45 : 1) * (230 - x * 0.6); });
    const o = tirarSombra({ w, h: 60, d });
    expect(o.d[10 * w + 12]).toBeGreaterThan(200);
    expect(o.d[10 * w + 188]).toBeGreaterThan(200);
    expect(o.d[29 * w + 183]).toBeLessThan(90);
  });
  it('afasta as linhas que a impressora grudou', () => {
    // 12 linhas de 22 px, com letras de 20 px: quase encostadas
    const [w, h] = [400, 12 * 22 + 20];
    const d = Uint8Array.from({ length: w * h }, (_, i) => { const y = Math.floor(i / w) - 10; const x = i % w; return y >= 0 && y < 12 * 22 && y % 22 < 20 && x % 14 < 8 && x > 20 && x < 380 ? 0 : 255; });
    const o = separarLinhas({ w, h, d })!;
    const vazias = Array.from({ length: o.h }, (_, y) => o.d.subarray(y * w, y * w + w).every((v) => v > 200));
    const blocos = vazias.map((v) => (v ? ' ' : 'x')).join('').split(/ +/).filter((b) => b.length > 12);
    expect(blocos.length).toBeGreaterThanOrEqual(11); // a linha da borda pode encostar no corte
    expect(Math.max(...blocos.map((b) => b.length))).toBeLessThan(26);
    expect(o.h).toBeGreaterThan(h * 1.6);
  });
});
