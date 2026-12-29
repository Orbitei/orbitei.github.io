import { describe, expect, it } from 'vitest';
import type { Product, Settings } from '../src/types';
import { adicionaisDoProduto, colunasDosAdicionais, entraNaColuna, porNaColuna, restauranteVazio } from '../src/core/adicionais';
import { defaultSettings } from '../src/core/defaults';

const p = (id: string, categoria: string) => ({ id, nome: id, categoria, venda: 1000 }) as Product;
const ps = [p('smash', 'Hambúrgueres'), p('brutao', 'Hambúrgueres'), p('bt', 'Acompanhamentos'), p('coca', 'Bebidas'), p('cb', 'Combos')];
const ad = (id: string) => ({ id, nome: id, preco: 400, max: 2, ativo: true, disponivel: true });
const base = (): Settings => ({
  ...defaultSettings(),
  restaurante: { ...restauranteVazio(), adicionais: ['blend', 'bacon', 'calabresa'].map(ad), monteSeu: [{ nome: 'Batata', ativo: true, baseId: 'bt', adicionais: ['bacon', 'calabresa'] }], opcoes: ['smash', 'brutao', 'bt'].map((produtoId) => ({ produtoId, grupos: [], remover: [], usaAdicionais: true })) },
});
const ids = (s: Settings, x: string) => adicionaisDoProduto(s, x).map((a) => a.id);

describe('onde cada adicional entra', () => {
  it('blend não entra na batata, mesmo com o produto marcado para aceitar todos (caso real da JottaV)', () => {
    expect(ids(base(), 'bt')).toEqual(['bacon', 'calabresa']);
    expect(ids(base(), 'smash')).toEqual(['blend', 'bacon', 'calabresa']);
  });
  it('colunas: hambúrgueres e batata; bebida, combo e a base do Monte ficam de fora', () => {
    expect(colunasDosAdicionais(base(), ps, ['Hambúrgueres', 'Combos', 'Acompanhamentos', 'Bebidas'], new Set(['cb'])).map((c) => c.nome)).toEqual(['Hambúrgueres', 'Batata']);
  });
  it('tirar e pôr por coluna não mexe na outra', () => {
    let s = base();
    const [h, m] = colunasDosAdicionais(s, ps, ['Hambúrgueres'], new Set(['cb']));
    s = porNaColuna(s, 'calabresa', h, false);
    expect([ids(s, 'smash'), ids(s, 'brutao'), ids(s, 'bt')]).toEqual([['blend', 'bacon'], ['blend', 'bacon'], ['bacon', 'calabresa']]);
    expect([entraNaColuna(s, 'calabresa', h), entraNaColuna(s, 'calabresa', m)]).toEqual(['nao', 'sim']);
    s = porNaColuna(s, 'bacon', m, false);
    expect(ids(s, 'bt')).toEqual(['calabresa']);
    s = porNaColuna(s, 'calabresa', h, true);
    expect(ids(s, 'smash')).toEqual(['blend', 'bacon', 'calabresa']);
    // tudo marcado volta a ser "todos": adicional novo entra sozinho
    expect(s.restaurante!.opcoes.find((o) => o.produtoId === 'smash')!.adicionais).toBeUndefined();
  });
  it('só em alguns produtos aparece como parte', () => {
    const s = base();
    s.restaurante!.opcoes[0].adicionais = ['bacon'];
    const [h] = colunasDosAdicionais(s, ps, ['Hambúrgueres'], new Set());
    expect(entraNaColuna(s, 'blend', h)).toBe('parte');
  });
});
