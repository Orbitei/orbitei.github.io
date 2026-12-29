import { describe, expect, it } from 'vitest';
import type { Product, Venda } from '../src/types';
import { acertarPagos, andarDia, cartoesPdv, categoriasPdv, notasProvaveis, porHora } from '../src/core/pdvTela';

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

describe('PDV com os mesmos cartões do cardápio', () => {
  const p = (id: string, categoria = 'Combos') => ({ id, nome: id, categoria, venda: 1000 }) as Product;
  const g = (id: string, ids: string[]) => ({ id, nome: id, desc: '', pergunta: 'Escolha o lanche', itens: ids.map((produtoId) => ({ produtoId, rotulo: `r${produtoId}` })) });
  const nomes = (l: ReturnType<typeof cartoesPdv>) => l.map((c) => (c.grupo ? `${c.grupo.id}(${c.opcoes.map((o) => o.produto.id)})` : c.produto.id));
  it('12 combos viram um cartão por tamanho, na ordem da loja', () => {
    const ps = ['a-cas', 'a-fam', 'a-ind', 'b-cas', 'b-fam', 'b-ind', 'solto'].map((x) => p(x));
    const gs = [g('Individual', ['a-ind', 'b-ind']), g('Casal', ['a-cas', 'b-cas']), g('Família', ['a-fam', 'b-fam'])];
    expect(nomes(cartoesPdv(ps, gs))).toEqual(['Individual(a-ind,b-ind)', 'Casal(a-cas,b-cas)', 'Família(a-fam,b-fam)', 'solto']);
  });
  it('só um dos combos entre os mais vendidos: o cartão traz todas as opções', () => {
    const todos = ['a', 'b', 'x'].map((x) => p(x));
    expect(nomes(cartoesPdv([todos[2], todos[1]], [g('Casal', ['a', 'b'])], todos))).toEqual(['x', 'Casal(a,b)']);
    const gs = [g('Individual', ['i1', 'i2']), g('Casal', ['c1', 'c2'])];
    const l = ['c1', 'i1', 'i2', 'c2'].map((x) => p(x));
    expect(nomes(cartoesPdv(l, gs, l, true))).toEqual(['Casal(c1,c2)', 'Individual(i1,i2)']);
  });
  it('combo sem opção para vender não vira cartão; nada some', () => {
    expect(nomes(cartoesPdv([p('a')], [g('Casal', ['a', 'apagado'])]))).toEqual(['a']);
  });
});
