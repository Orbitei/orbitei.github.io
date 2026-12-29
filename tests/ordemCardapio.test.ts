import { describe, expect, it } from 'vitest';
import type { Product, Venda } from '../src/types';
import { cartoesDaCategoria, gravarOrdem, porNome, sugerirOrdem } from '../src/core/ordemCardapio';
import { montarCardapio, vitrineDe } from '../src/core/vitrine';
import { defaultStore } from '../src/core/defaults';

const p = (id: string, nome: string, venda: number, categoria = 'Burgers') => ({ id, nome, venda, categoria, unidade: 'un' }) as Product;
const ps = [p('a', 'Basico', 1000), p('b', 'Duplo', 3000), p('c', 'Smash', 2000), p('x', 'Combo Casal A', 5000, 'Combos'), p('y', 'Combo Casal B', 6000, 'Combos'), p('z', 'Combo Ind A', 2000, 'Combos'), p('w', 'Combo Ind B', 2500, 'Combos')];
const grupos = [{ id: 'i', nome: 'Individual', itens: [{ produtoId: 'z' }, { produtoId: 'w' }] }, { id: 'c', nome: 'Casal', itens: [{ produtoId: 'x' }, { produtoId: 'y' }] }] as never;
const V = (o: object = {}) => ({ ocultos: [], grupos, ...o });
const nomes = (l: { nome: string }[]) => l.map((c) => c.nome);
const venda = (id: string, total: number, custo: number) => ({ id: id + total, quando: new Date().toISOString(), itens: [{ produtoId: id, total, custo }] }) as unknown as Venda;

describe('ordem do cardápio', () => {
  it('sem ordem é por nome; o combo por tamanho é um cartão só, na ordem da loja', () => {
    expect(nomes(cartoesDaCategoria(ps, 'Burgers', V()))).toEqual(['Basico', 'Duplo', 'Smash']);
    expect(nomes(cartoesDaCategoria(ps, 'Combos', V()))).toEqual(['Individual', 'Casal']);
  });
  it('gravar uma categoria não mexe na outra, e produto novo entra no fim', () => {
    const [a, b, c] = cartoesDaCategoria(ps, 'Burgers', V());
    const o = gravarOrdem({ ordem: ['x'], grupos }, [b, c, a]);
    expect(o.ordem).toEqual(['x', 'b', 'c', 'a']);
    expect(nomes(cartoesDaCategoria([...ps, p('n', 'Abacaxi', 900)], 'Burgers', V(o)))).toEqual(['Duplo', 'Smash', 'Basico', 'Abacaxi']);
    expect(porNome(o, [a, b, c])).toEqual(['x']);
  });
  it('mover o combo muda também a ordem dos cartões por tamanho', () => {
    const [i, c] = cartoesDaCategoria(ps, 'Combos', V());
    const o = gravarOrdem({ grupos }, [c, i]);
    expect(nomes(o.grupos!)).toEqual(['Casal', 'Individual']);
    expect(nomes(cartoesDaCategoria(ps, 'Combos', V(o)))).toEqual(['Casal', 'Individual']);
  });
  it('sugestão: lucro primeiro, sem venda por último (do mais caro ao mais barato)', () => {
    const cs = cartoesDaCategoria(ps, 'Burgers', V());
    expect(nomes(sugerirOrdem(cs, [venda('b', 3000, 2900), venda('a', 1000, 300)], ps).cartoes)).toEqual(['Basico', 'Duplo', 'Smash']);
    expect(nomes(sugerirOrdem(cs, [], ps).cartoes)).toEqual(['Duplo', 'Smash', 'Basico']);
    expect(nomes(sugerirOrdem(cs, [{ ...venda('a', 1000, 0), cancelada: 'x' }], ps).cartoes)[0]).toBe('Duplo');
  });
  it('a ordem fica guardada na vitrine', () => {
    expect(vitrineDe({ vitrine: { ordem: ['b', 3, 'a'] } } as never).ordem).toEqual(['b', 'a']);
    const loja = { ...defaultStore(), vitrine: { ordem: ['b', 'c', 'a'], destaques: false } } as never;
    const r = montarCardapio({ nome: 'L', categorias: ['Combos', 'Burgers'], produtos: ps }, loja, null);
    expect(r.arquivo.categorias.map((c) => c.itens.map((i) => i.i))).toEqual([['x', 'y', 'z', 'w'], ['b', 'c', 'a']]);
  });
});
