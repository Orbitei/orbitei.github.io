import { describe, it, expect } from 'vitest';
import { completarCustos, ranking } from '../src/core/relatorios';
import type { Product, Venda } from '../src/types';

const prod = (o: Partial<Product> & { id: string }): Product => ({ nome: o.id, categoria: 'Doces', unidade: 'un', custo: 2300, custosAdicionais: 0, venda: 3299, propQtd: 1, propUnidade: 'un', observacoes: '', ...o });
const venda = (itens: Venda['itens'], cancelada = false): Venda => ({ id: 'v' + Math.random(), quando: '2026-12-05T12:00:00', itens, desconto: 0, total: itens.reduce((a, i) => a + i.total, 0), pagamento: 'pix', pagamentoLabel: 'Pix', taxa: 0, cliente: '', ...(cancelada ? { cancelada: '2026-12-05T13:00:00' } : {}) });

describe('custo das vendas feitas antes do custo cadastrado', () => {
  it('usa o custo de hoje do produto e conta os estimados', () => {
    const vs = [venda([{ produtoId: 'doce', nome: 'doce', qtd: 2, unidade: 'un', total: 6598, custo: null }])];
    const r = completarCustos(vs, [prod({ id: 'doce' })]);
    expect(r.vendas[0].itens[0].custo).toBe(4600);
    expect(r.estimados).toBe(1);
    expect(r.semCusto).toBe(0);
    const rk = ranking(r.vendas, [prod({ id: 'doce' })]);
    expect(rk.produtos[0].margem).toBe(30.3);
    expect(rk.produtos[0].semCusto).toBeUndefined();
  });
  it('não mexe no custo gravado na venda nem nas canceladas', () => {
    const vs = [venda([{ produtoId: 'doce', nome: 'doce', qtd: 1, unidade: 'un', total: 3299, custo: 2000 }]), venda([{ produtoId: 'doce', nome: 'doce', qtd: 1, unidade: 'un', total: 3299, custo: null }], true)];
    const r = completarCustos(vs, [prod({ id: 'doce' })]);
    expect(r.vendas[0]).toBe(vs[0]);
    expect(r.vendas[1]).toBe(vs[1]);
    expect(r.estimados).toBe(0);
  });
  it('produto que nem hoje tem custo fica marcado como sem custo', () => {
    const vs = [venda([{ produtoId: 'mel', nome: 'mel', qtd: 1, unidade: 'un', total: 1200, custo: null }])];
    const r = completarCustos(vs, [prod({ id: 'mel', custo: null })]);
    expect(r.semCusto).toBe(1);
    const rk = ranking(r.vendas, [prod({ id: 'mel', custo: null })]);
    expect(rk.produtos[0].semCusto).toBe(true);
    expect(rk.categorias[0].semCusto).toBe(true);
  });
});
