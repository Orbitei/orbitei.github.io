import { describe, expect, it } from 'vitest';
import { aplicarInsumos, pareceIngrediente, quantidadeNaFicha, sugerirInsumo } from '../src/core/loteInsumos';
import { aplicarLote, loteVazio, itemVazio } from '../src/core/lote';
import type { Lote } from '../src/types';

const lote = (): Lote => ({
  ...loteVazio(),
  frete: 1000,
  itens: [
    { ...itemVazio(), id: 'a', nome: 'CARNE MOIDA BOVINA', unidade: 'kg', qtd: 5, valor: 20000, destino: 'insumo', insumoId: 'carne' },
    { ...itemVazio(), id: 'b', nome: 'PAO BRIOCHE', unidade: 'pct', qtd: 2, valor: 3000, destino: 'insumo', insumoId: null, conteudoQtd: 12, conteudoUnidade: 'un' },
    { ...itemVazio(), id: 'c', nome: 'COCA COLA LATA', unidade: 'un', qtd: 12, valor: 3000, destino: 'produto' },
  ],
});

describe('nota de compra com ingredientes', () => {
  it('atualiza o ingrediente com frete e cria o novo', () => {
    const r = aplicarInsumos(lote(), [{ id: 'carne', nome: 'Carne', qtd: 1, unidade: 'kg', preco: 3800, perda: 20 }]);
    expect(r.atualizados).toBe(1);
    expect(r.novos).toBe(1);
    const carne = r.insumos.find((i) => i.id === 'carne')!;
    expect(carne).toMatchObject({ qtd: 5, unidade: 'kg', perda: 20 });
    expect(carne.preco).toBeGreaterThan(20000); // parte do frete
    const pao = r.insumos.find((i) => i.nome === 'PAO BRIOCHE')!;
    expect(pao).toMatchObject({ qtd: 24, unidade: 'un' });
  });
  it('produtos ignoram os ingredientes', () => {
    const r = aplicarLote(lote(), [], []);
    expect(r.novos).toBe(1);
    expect(r.produtos.map((p) => p.nome)).toEqual(['COCA COLA LATA']);
  });
  it('ajudas', () => {
    expect(quantidadeNaFicha({ qtd: 3, unidade: 'cx', conteudoQtd: 500, conteudoUnidade: 'g' })).toEqual({ qtd: 1500, unidade: 'g' });
    expect(quantidadeNaFicha({ qtd: 2, unidade: 'L' })).toEqual({ qtd: 2, unidade: 'L' });
    expect(sugerirInsumo('POLPA DE ACAI 10KG', [{ id: 'x', nome: 'Polpa de açaí', qtd: 1, unidade: 'kg', preco: 1 }])?.id).toBe('x');
    expect(sugerirInsumo('LEITE CONDENSADO', [{ id: 'x', nome: 'Polpa de açaí', qtd: 1, unidade: 'kg', preco: 1 }])).toBeNull();
    expect(pareceIngrediente('22021000')).toBe(false);
    expect(pareceIngrediente('02013000')).toBe(true);
  });
});
