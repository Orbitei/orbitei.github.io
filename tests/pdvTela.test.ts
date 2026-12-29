import { describe, expect, it } from 'vitest';
import type { Product, Venda } from '../src/types';
import { acertarPagos, andarDia, categoriasPdv, notasProvaveis, porHora } from '../src/core/pdvTela';

describe('pagamento acompanha a venda', () => {
  const pg = (forma: string, valor: number | null) => [{ forma, valor }];
  it('Pix e cartão seguem o total', () => {
    expect(acertarPagos(pg('pix', 2000), 2000, 2700, false)).toEqual(pg('pix', 2700));
    expect(acertarPagos(pg('debito', 2700), 2700, 2000, false)).toEqual(pg('debito', 2000));
  });
  it('dinheiro digitado fica; o que era igual ao total acompanha', () => {
    expect(acertarPagos(pg('dinheiro', 10000), 2000, 2700, false)).toEqual(pg('dinheiro', 10000));
    expect(acertarPagos(pg('dinheiro', 2000), 2000, 2700, false)).toEqual(pg('dinheiro', 2700));
    expect(acertarPagos(pg('dinheiro', null), 0, 2700, false)).toEqual(pg('dinheiro', 2700));
  });
  it('dividindo, ninguém mexe no que foi digitado (nem quando há só a primeira parte)', () => {
    const a = pg('pix', 1000);
    expect(acertarPagos(a, 2000, 2700, true)).toBe(a);
    const b = [{ forma: 'pix', valor: 1000 }, { forma: 'dinheiro', valor: 1000 }];
    expect(acertarPagos(b, 2000, 2700, false)).toBe(b);
  });
  it('nada mudou: devolve a mesma lista (senão a tela ficaria se redesenhando)', () => {
    const a = pg('pix', 2700);
    expect(acertarPagos(a, 2000, 2700, false)).toBe(a);
  });
});
describe('telas do PDV', () => {
  it('notas acima do total', () => {
    expect(notasProvaveis(7298)).toEqual([10000, 20000]);
    expect(notasProvaveis(1199)).toEqual([2000, 5000, 10000]);
    expect(notasProvaveis(11296)).toEqual([15000, 20000]);
    expect(notasProvaveis(0)).toEqual([]);
  });
  it('por hora: soma, zera o meio e ignora cancelada', () => {
    const v = (h: number, total: number, cancelada?: string) => ({ quando: new Date(2026, 11, 29, h, 5).toISOString(), total, cancelada }) as Venda;
    expect(porHora([v(20, 100), v(18, 50), v(20, 30), v(23, 999, 'x')])).toEqual([{ hora: 18, total: 50 }, { hora: 19, total: 0 }, { hora: 20, total: 130 }]);
    expect(porHora([])).toEqual([]);
  });
  it('categorias na ordem da loja, só as que têm produto', () => {
    const p = (categoria: string) => ({ categoria }) as Product;
    expect(categoriasPdv(['Combos', 'Vazia', 'Bebidas'], [p('Bebidas'), p('Zeta'), p('Combos'), p('')])).toEqual(['Combos', 'Bebidas', 'Zeta']);
  });
  it('anda os dias pelo mês e pelo ano', () => {
    expect(andarDia('2026-12-31', 1)).toBe('2027-01-01');
    expect(andarDia('2026-03-01', -1)).toBe('2026-02-28');
  });
});
