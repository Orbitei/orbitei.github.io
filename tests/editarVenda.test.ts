import { describe, expect, it } from 'vitest';
import { reducer } from '../src/state/store';
import type { Venda } from '../src/types';

const prod = { id: 'p1', nome: 'Smash', categoria: 'Lanches', unidade: 'un', custo: 800, venda: 1899, estoque: 10 } as never;
const venda = (qtd: number, total: number): Venda => ({ id: 'v1', quando: '2026-12-14T15:00:00.000Z', itens: [{ produtoId: 'p1', nome: 'Smash', qtd, unidade: 'un', total, custo: 800 * qtd }], desconto: 0, total, pagamento: 'pix', pagamentoLabel: 'Pix', taxa: 0, cliente: '' });
const base = () => ({ lista: { nome: 'x', produtos: [prod], categorias: ['Lanches'] }, loja: {}, config: { vendas: [] }, sujo: false, intacto: false, ultimaImportacao: null }) as never;

describe('editar venda já lançada', () => {
  it('troca a venda no lugar e acerta o estoque pela diferença', () => {
    let s = reducer(base(), { t: 'registrarVenda', venda: venda(2, 3798) });
    expect((s as any).lista.produtos[0].estoque).toBe(8);
    s = reducer(s, { t: 'editarVenda', venda: { ...venda(5, 9495), editada: '2026-12-14T16:00:00.000Z' } });
    expect((s as any).lista.produtos[0].estoque).toBe(5);
    expect((s as any).config.vendas).toHaveLength(1);
    expect((s as any).config.vendas[0]).toMatchObject({ id: 'v1', total: 9495, quando: '2026-12-14T15:00:00.000Z', editada: '2026-12-14T16:00:00.000Z' });
  });
  it('venda cancelada não é editada', () => {
    let s = reducer(base(), { t: 'registrarVenda', venda: venda(2, 3798) });
    s = reducer(s, { t: 'cancelarVenda', id: 'v1' });
    const depois = reducer(s, { t: 'editarVenda', venda: venda(5, 9495) });
    expect(depois).toBe(s);
  });
});
