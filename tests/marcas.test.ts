import { describe, it, expect } from 'vitest';
import { coresDe, marcasDe } from '../src/core/marcas';
import type { Product } from '../src/types';

const p = (o: Partial<Product> = {}): Product => ({ id: 'x', nome: 'Mel', categoria: 'Mel', unidade: 'un', custo: 1000, custosAdicionais: 0, venda: 2000, propQtd: null, propUnidade: null, observacoes: '', ...o });

describe('marca-texto dos produtos', () => {
  it('produto em ordem não tem marca', () => {
    expect(marcasDe(p(), 1800)).toEqual({});
  });
  it('acabou: estoque zerado ou marcado', () => {
    expect(marcasDe(p({ estoque: 0 }), null).estoque?.cor).toBe('acabou');
    expect(marcasDe(p({ esgotado: true }), null).nome?.cor).toBe('acabou');
    expect(marcasDe(p({ estoque: null }), null).estoque).toBeUndefined();
  });
  it('corrigir: sem custo, sem preço, sem categoria, vende abaixo do custo', () => {
    expect(marcasDe(p({ custo: null }), null).custo?.cor).toBe('corrigir');
    expect(marcasDe(p({ venda: null }), null).venda?.motivo).toBe('Sem preço de venda');
    expect(marcasDe(p({ categoria: '' }), null).categoria?.cor).toBe('corrigir');
    expect(marcasDe(p({ venda: 900 }), 1800).venda?.motivo).toBe('Vende por menos do que custa');
  });
  it('atenção: abaixo do sugerido, com a margem', () => {
    expect(marcasDe(p({ venda: 1050 }), 1800).venda).toEqual({ cor: 'atencao', motivo: 'Abaixo do preço sugerido (margem de 5%)' });
  });
  it('caixa não vê marcas de custo nem de margem', () => {
    expect(marcasDe(p({ custo: null }), null, false)).toEqual({});
    expect(marcasDe(p({ venda: 1050 }), 1800, false)).toEqual({});
  });
  it('junta as cores do produto', () => {
    expect([...coresDe(marcasDe(p({ estoque: 0, custo: null }), null))].sort()).toEqual(['acabou', 'corrigir']);
  });
});

describe('estoque negativo', () => {
  it('explica que vendeu mais do que estava lançado', () => {
    expect(marcasDe(p({ estoque: -0.06 }), null).estoque?.motivo).toMatch(/negativo/);
  });
});

describe('foto antiga', () => {
  it('marca em amarelo quem só tem a foto pequena', () => {
    expect(marcasDe(p({ foto: 'data:image/jpeg;base64,x' }), null).nome?.cor).toBe('atencao');
    expect(marcasDe(p({ foto: 'data:image/jpeg;base64,x', fotoG: 'foto-abcdef12' }), null).nome).toBeUndefined();
  });
});
