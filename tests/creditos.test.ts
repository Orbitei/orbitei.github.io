import { describe, expect, it } from 'vitest';
import { creditosNoMes, descontoPct, duracaoDias, economia, porCredito, precoCreditos } from '../src/core/creditos';
describe('créditos da automação', () => {
  it('pacotes têm o preço combinado e a quantidade livre segue a proporção', () => {
    expect([25, 50, 100].map(precoCreditos)).toEqual([1990, 3490, 5990]);
    expect([30, 75, 200, 1000].map(precoCreditos)).toEqual([2290, 4740, 11980, 59900]);
    expect([25, 50, 100, 500].map(porCredito)).toEqual([80, 70, 60, 60]);
    expect(precoCreditos(3)).toBe(1990);
    expect([25, 50, 100].map(descontoPct)).toEqual([0, 12, 24]);
    expect([25, 50, 100].map(economia)).toEqual([0, 490, 1970]);
  });
  it('mais créditos nunca custam menos no total, nem mais caro por unidade', () => {
    for (let q = 26; q <= 400; q++) {
      expect(precoCreditos(q)).toBeGreaterThan(precoCreditos(q - 1));
      expect(precoCreditos(q) / q).toBeLessThanOrEqual(precoCreditos(q - 1) / (q - 1) + 0.02);
    }
  });
  it('simula o uso do mês e quanto a recarga dura', () => {
    expect(creditosNoMes(500, 40)).toBe(200);
    expect(creditosNoMes(700, 40, 3)).toBe(120);
    expect(duracaoDias(100, 200)).toBe(15);
    expect(duracaoDias(100, 0)).toBeNull();
  });
});
