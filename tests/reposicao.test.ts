import { describe, expect, it } from 'vitest';
import { defaultStore } from '../src/core/defaults';
import { montarCardapio } from '../src/core/vitrine';
import type { ListState, Product } from '../src/types';

const prod = (o: Partial<Product> & { id: string; nome: string }): Product => ({
  categoria: 'Castanhas', unidade: 'kg', custo: 1000, custosAdicionais: 0, venda: 9000, propQtd: 100, propUnidade: 'g', observacoes: '', ...o,
});

describe('produto em reposição', () => {
  it('continua no catálogo marcado como em reposição', () => {
    const lista: ListState = { nome: 'L', categorias: ['Castanhas'], produtos: [prod({ id: 'c', nome: 'Castanha de caju', esgotado: true }), prod({ id: 'p', nome: 'Castanha do Pará' })] };
    const { arquivo } = montarCardapio(lista, defaultStore(), null);
    const itens = arquivo.categorias.flatMap((c) => c.itens);
    expect(itens.find((i) => i.i === 'c')?.eg).toBe(1);
    expect(itens.find((i) => i.i === 'p')?.eg).toBeUndefined();
  });
});

describe('visual vitrine (cartões para empório e loja)', () => {
  it('publica estilo vitrine com tema claro de fábrica', () => {
    const lista: ListState = { nome: 'L', categorias: ['Castanhas'], produtos: [prod({ id: 'c', nome: 'Castanha' })] };
    const loja = defaultStore();
    loja.vitrine = { ...loja.vitrine, visual: { estilo: 'vitrine' } } as typeof loja.vitrine;
    const { arquivo } = montarCardapio(lista, loja, null);
    expect(arquivo.loja.estilo).toBe('vitrine');
    expect(arquivo.loja.tema).toBe('claro');
  });
});
