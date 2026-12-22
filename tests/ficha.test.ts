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

describe('ficha: a compra rende N lanches e embalagens', () => {
  it('maionese de 1 kg por R$ 22 que rende 40 lanches custa R$ 0,55 por lanche', () => {
    const ft = { insumos: [{ id: 'm', nome: 'Maionese', qtd: 1, unidade: 'kg' as const, preco: 2200 }, { id: 'cx', nome: 'Caixa', qtd: 100, unidade: 'un' as const, preco: 4500, embalagem: true }], fichas: [{ produtoId: 'x', itens: [{ tipo: 'insumo' as const, id: 'm', qtd: 100, unidade: 'g' as const, rende: 40 }, { tipo: 'insumo' as const, id: 'cx', qtd: 1, unidade: 'un' as const }] }] };
    const r = calcularFicha('x', ft, [{ id: 'x', nome: 'X', categoria: '', unidade: 'un', custo: null, custosAdicionais: 0, venda: 2000, propQtd: null, propUnidade: null, observacoes: '' }]);
    expect(r.linhas[0].custo).toBe(55);
    expect(r.linhas[1].custo).toBe(45);
    expect(r.custo).toBe(100);
  });
  it('lerFichas guarda rende e embalagem', () => {
    const f = lerFichas({ insumos: [{ id: 'c', nome: 'Caixa', qtd: 100, unidade: 'un', preco: 4500, embalagem: true }], fichas: [{ produtoId: 'x', itens: [{ tipo: 'insumo', id: 'c', qtd: 1, unidade: 'un', rende: 40 }] }] })!;
    expect(f.insumos[0].embalagem).toBe(true);
    expect(f.fichas[0].itens[0].rende).toBe(40);
  });
});

describe('custo do produto vem da ficha', () => {
  it('receita completa muda o custo; combo usa o custo do lanche', async () => {
    const { custosDasFichas } = await import('../src/core/ficha');
    const base = { categoria: 'x', unidade: 'un', custosAdicionais: 0, propQtd: null, propUnidade: null, observacoes: '' };
    const produtos = [
      { ...base, id: 'l', nome: 'Lanche', custo: null, venda: 2000 },
      { ...base, id: 'c', nome: 'Combo', custo: null, venda: 3000 },
      { ...base, id: 'r', nome: 'Refri', custo: 400, venda: 700 },
    ];
    const ft = {
      insumos: [{ id: 'p', nome: 'Pão', qtd: 10, unidade: 'un' as const, preco: 1000 }],
      fichas: [
        { produtoId: 'c', itens: [{ tipo: 'produto' as const, id: 'l', qtd: 1, unidade: 'un' as const }, { tipo: 'produto' as const, id: 'r', qtd: 1, unidade: 'un' as const }] },
        { produtoId: 'l', itens: [{ tipo: 'insumo' as const, id: 'p', qtd: 2, unidade: 'un' as const }] },
      ],
    };
    const r = custosDasFichas(ft, produtos);
    expect(r).toEqual(expect.arrayContaining([{ id: 'l', custo: 200 }, { id: 'c', custo: 600 }]));
    expect(custosDasFichas(ft, produtos.map((p) => ({ ...p, custo: p.id === 'l' ? 200 : p.id === 'c' ? 600 : p.custo })))).toEqual([]);
  });
});
