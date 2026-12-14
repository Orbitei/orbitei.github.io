import { describe, expect, it } from 'vitest';
import { calcularFicha, custoBase, lerFichas, precoPorUnidade, situacao, type FichasTecnicas } from '../src/core/ficha';
import { criarBackup, lerBackup } from '../src/core/backup';
import { defaultSettings, defaultStore } from '../src/core/defaults';
import type { Product } from '../src/types';

const p = (id: string, nome: string, venda: number | null, custo: number | null = null) => ({ id, nome, categoria: '', unidade: 'un', custo, custosAdicionais: 0, venda, propQtd: null, propUnidade: null, observacoes: '' }) as Product;
const produtos = [p('smash', 'Smash Duplo', 2499), p('batata', 'Batata', 1199, 300), p('combo', 'Combo', 3799)];
const ft: FichasTecnicas = {
  insumos: [
    { id: 'pao', nome: 'Pão', qtd: 12, unidade: 'un', preco: 1800 },
    { id: 'carne', nome: 'Carne', qtd: 1, unidade: 'kg', preco: 4200, perda: 25 },
    { id: 'queijo', nome: 'Muçarela', qtd: 500, unidade: 'g', preco: 2000 },
  ],
  fichas: [
    { produtoId: 'smash', itens: [{ tipo: 'insumo', id: 'pao', qtd: 1, unidade: 'un' }, { tipo: 'insumo', id: 'carne', qtd: 160, unidade: 'g' }, { tipo: 'insumo', id: 'queijo', qtd: 40, unidade: 'g' }], outros: 50 },
    { produtoId: 'combo', itens: [{ tipo: 'produto', id: 'smash', qtd: 1, unidade: 'un' }, { tipo: 'produto', id: 'batata', qtd: 1, unidade: 'un' }] },
  ],
  taxa: 4,
  meta: 35,
};

describe('ficha técnica', () => {
  it('custo por g/ml/un com a perda', () => {
    expect(custoBase(ft.insumos[0])).toBe(150);
    expect(custoBase(ft.insumos[1])).toBeCloseTo(5.6);
    expect(precoPorUnidade(ft.insumos[1])).toEqual({ valor: expect.closeTo(5600), unidade: 'kg' });
  });
  it('soma a receita, tira a taxa e dá lucro, margem e CMV', () => {
    const r = calcularFicha('smash', ft, produtos);
    // pão 150 + carne 160g*5,6=896 + queijo 40g*4=160 + outros 50
    expect(r.custo).toBe(1256);
    expect(r.taxa).toBe(100);
    expect(r.lucro).toBe(2499 - 1256 - 100);
    expect(r.cmv).toBeCloseTo(50.26, 1);
    expect(situacao(r, 35)).toBe('ruim');
    expect(situacao({ ...r, lucro: -1 }, 35)).toBe('prejuizo');
    expect(r.sugerido).toBe(3589);
  });
  it('combo usa a ficha do lanche e o custo cadastrado da batata', () => {
    expect(calcularFicha('combo', ft, produtos).custo).toBe(1256 + 300);
  });
  it('unidade errada e laço não quebram a conta', () => {
    const ruim: FichasTecnicas = { ...ft, fichas: [{ produtoId: 'smash', itens: [{ tipo: 'insumo', id: 'carne', qtd: 1, unidade: 'un' }, { tipo: 'produto', id: 'smash', qtd: 1, unidade: 'un' }] }] };
    const r = calcularFicha('smash', ruim, produtos);
    expect(r.incompleta).toBe(true);
    expect(r.linhas.map((l) => !!l.problema)).toEqual([true, true]);
  });
  it('vai e volta no backup', () => {
    const cfg = { ...defaultSettings(), fichas: ft };
    const lido = lerBackup(criarBackup({ nome: 'x', produtos, categorias: [] }, defaultStore(), cfg));
    expect(lido.ok && lido.config.fichas).toEqual(lerFichas(ft));
    expect(lerFichas({ insumos: [{ id: 1 }], fichas: 'x' })).toEqual({ insumos: [], fichas: [], taxa: 0, meta: 35 });
  });
});
