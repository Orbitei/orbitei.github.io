import { describe, expect, it } from 'vitest';
import { adicionaisDoProduto, apagarAdicional, definirAdicionaisDoProduto, escolhaAdicionais, lucroAdicional, moverAdicional, novoAdicional, salvarAdicional } from '../src/core/adicionais';
import { defaultSettings } from '../src/core/defaults';

describe('adicionais', () => {
  it('cria a lista na loja sem extras, liga no produto e escolhe só alguns', () => {
    const bacon = { ...novoAdicional('Bacon', 400), id: 'b' };
    const ched = { ...novoAdicional('Cheddar', 300), id: 'c' };
    let s = salvarAdicional(salvarAdicional(defaultSettings(), bacon), ched);
    expect(s.restaurante?.origem).toBe('orbitei');
    s = definirAdicionaisDoProduto(s, 'smash', true);
    expect(adicionaisDoProduto(s, 'smash').map((a) => a.id)).toEqual(['b', 'c']);
    s = definirAdicionaisDoProduto(s, 'smash', true, ['c']);
    expect(adicionaisDoProduto(s, 'smash').map((a) => a.id)).toEqual(['c']);
    s = apagarAdicional(s, 'c');
    expect(adicionaisDoProduto(s, 'smash')).toEqual([]);
    expect(JSON.stringify(s)).not.toContain('undefined');
  });
  it('custo pelo ingrediente e escolha no PDV', () => {
    const ft = { insumos: [{ id: 'i', nome: 'Bacon', qtd: 1, unidade: 'kg' as const, preco: 4000 }], fichas: [] };
    const a = { ...novoAdicional('Bacon', 400), id: 'b', insumoId: 'i', qtd: 30, unidade: 'g' as const };
    expect(lucroAdicional(a, ft)).toMatchObject({ custo: 120, sobra: 280, cor: 'ok' });
    expect(escolhaAdicionais({ b: 2 }, [a], ft)).toEqual({ texto: '2x Bacon', preco: 800, custo: 240, semCusto: false });
  });
  it('muda a posição e a nova ordem vale para o produto, sem perder nenhum', () => {
    let s = defaultSettings();
    for (const id of ['a', 'b', 'c']) s = salvarAdicional(s, { ...novoAdicional(id.toUpperCase(), 100), id });
    s = definirAdicionaisDoProduto(definirAdicionaisDoProduto(s, 'x', true), 'y', true, ['a', 'c']);
    s = moverAdicional(s, 'c', 0);
    expect(adicionaisDoProduto(s, 'x').map((a) => a.id)).toEqual(['c', 'a', 'b']);
    expect(adicionaisDoProduto(s, 'y').map((a) => a.id)).toEqual(['c', 'a']);
    expect(moverAdicional(s, 'c', 99).restaurante!.adicionais.map((a) => a.id)).toEqual(['a', 'b', 'c']);
    expect(moverAdicional(s, 'zz', 0).restaurante!.adicionais).toHaveLength(3);
  });
});
