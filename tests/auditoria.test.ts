import { describe, expect, it } from 'vitest';
import { conferirPedido } from '../src/core/conferePedido';
import { pedidoDe } from '../src/core/clientes';
import { resumoDoAno } from '../src/core/declaracao';
import { contaDoDia } from '../src/core/investimento';
import { defaultSettings } from '../src/core/defaults';
import { vendaDoPedido } from '../src/core/pedidoVenda';
import { lerVenda } from '../src/core/backup';
import { baixaDosCombos, dentroDosCombos, itemVenda, resumoVendas } from '../src/core/vendas';
import type { CupomCardapio, Pedido, Product, Settings } from '../src/types';

const P = (id: string, nome: string, venda: number, custo: number, o: Partial<Product> = {}) => ({ id, nome, categoria: 'X', unidade: 'un', venda, custo, custosAdicionais: 0, estoque: null, propQtd: null, propUnidade: null, observacoes: '', ...o }) as Product;
const s = {
  ...defaultSettings(),
  fichas: { taxa: 0, meta: 35, insumos: [{ id: 'bc', nome: 'Bacon', qtd: 1, unidade: 'kg', preco: 4000 }], fichas: [{ produtoId: 'cb', itens: [{ tipo: 'produto', id: 'x', qtd: 1, unidade: 'un' }, { tipo: 'produto', id: 'g', qtd: 2, unidade: 'un' }] }, { produtoId: 'fam', itens: [{ tipo: 'produto', id: 'cb', qtd: 2, unidade: 'un' }] }] },
  restaurante: { adicionais: [{ id: 'b', nome: 'Bacon', preco: 400, max: 3, ativo: true, disponivel: true, insumoId: 'bc', qtd: 30, unidade: 'g' }], opcoes: [], combos: [], monteSeu: [] },
} as unknown as Settings;
const prods = [P('x', 'X-Tudo', 2000, 800), P('g', 'Guaraná Lata', 600, 300, { estoque: 10 }), P('cb', 'Combo X', 2500, 1100), P('fam', 'Combo Família', 4800, 2200), P('q', 'Queijo', 6000, 3000, { unidade: 'kg' })];
const ped = (itens: Pedido['itens'], obs = 'Pagamento: Pix') => pedidoDe('p', { criado: '2026-12-30T21:00:00.000Z', nome: 'A', telefone: '1', endereco: 'R', obs, itens, total: 0, origem: '', situacao: 'novo' })!;
const cup = (o: Partial<CupomCardapio> = {}): CupomCardapio => ({ id: 'c', codigo: 'DEZ', tipo: 'pct', valor: 10, minimo: 0, ativo: true, ...o });

describe('auditoria do caminho do dinheiro', () => {
  it('o custo dos adicionais entra na venda do pedido', () => {
    const v = vendaDoPedido(ped([{ i: 'x', n: 'X-Tudo + 2x Bacon', g: 2, t: 5600, u: 'un' }]), prods, s, { id: 'v', forma: 'pix', entrega: 0, clienteId: null, por: '' });
    // 2 lanches a 8,00 + 4 porções de 30 g de bacon a 40,00/kg
    expect(resumoVendas([v]).custo).toBe(1600 + 4 * 120);
    expect(resumoVendas([v]).lucroBruto).toBe(5600 - 2080);
  });
  it('a taxa de entrega é do entregador: fica fora do lucro, mas dentro da receita', () => {
    const v = vendaDoPedido(ped([{ i: 'x', n: 'X-Tudo', g: 1, t: 2000, u: 'un' }]), prods, s, { id: 'v', forma: 'pix', entrega: 500, clienteId: null, por: '' });
    expect(resumoVendas([v])).toMatchObject({ total: 2500, entregas: 500, custo: 800, lucroBruto: 1200 });
    expect(contaDoDia([v], 300)).toMatchObject({ faturou: 2500, entregas: 500, ficou: 1700 });
    expect(resumoDoAno([{ vendas: [v] }], new Date(v.quando).getFullYear()).total).toBe(2500);
  });
  it('vender o combo tira do estoque o que vem dentro', () => {
    const no = dentroDosCombos(s.fichas, prods);
    expect(no).toEqual({ cb: [{ id: 'x', qtd: 1 }, { id: 'g', qtd: 2 }], fam: [{ id: 'cb', qtd: 2 }] });
    expect(JSON.stringify(no)).not.toContain('custo');
    expect(baixaDosCombos([itemVenda(prods[2], 3)!, itemVenda(prods[3], 1)!], prods, no)).toEqual([{ produtoId: 'g', qtd: 10, unidade: 'un' }]);
    // combo com estoque próprio: só ele baixa; loja sem receita: nada muda
    expect(baixaDosCombos([itemVenda(prods[2], 3)!], prods.map((p) => (p.id === 'cb' ? { ...p, estoque: 5 } : p)), no)).toEqual([]);
    expect(baixaDosCombos([itemVenda(prods[2], 3)!], prods, undefined)).toEqual([]);
  });
  it('a baixa do combo fica guardada na venda', () => {
    const v = { ...vendaDoPedido(ped([{ i: 'cb', n: 'Combo X', g: 1, t: 2500, u: 'un' }]), prods, s, { id: 'v', forma: 'pix', entrega: 0, clienteId: null, por: '' }), baixa: [{ produtoId: 'g', qtd: 2, unidade: 'un' }] };
    expect(lerVenda(JSON.parse(JSON.stringify(v)))!.baixa).toEqual(v.baixa);
  });
  it('avisa pedido abaixo do cardápio, sem alarme falso', () => {
    const c = (i: Pedido['itens'], o = undefined as string | undefined, cs: CupomCardapio[] = [cup()], kits: { nome: string }[] = []) => conferirPedido(ped(i, o), prods, s, cs, kits);
    expect(c([{ i: 'x', n: 'X-Tudo', g: 1, t: 1600, u: 'un' }]).itens).toBe(2000);
    expect(c([{ i: 'x', n: 'X-Tudo + 2x Bacon', g: 1, t: 2000, u: 'un' }]).itens).toBe(2800);
    expect(c([{ i: 'x', n: 'X-Tudo + 2x Bacon', g: 1, t: 2800, u: 'un' }, { i: 'g', n: 'Guaraná Lata (grátis)', g: 1, t: 0, u: 'un' }, { i: 'q', n: 'Queijo', g: 333, t: 1998 }, { n: 'Saiu da lista', g: 1, t: 5, u: 'un' }]).itens).toBeNull();
    expect(c([{ i: 'x', n: 'X-Tudo (Noite)', g: 1, t: 1500, u: 'un' }], undefined, [], [{ nome: 'Noite' }]).itens).toBeNull();
  });
  it('avisa cupom inventado, vencido ou com desconto a mais', () => {
    const i = [{ i: 'x', n: 'X-Tudo', g: 1, t: 2000, u: 'un' }];
    const c = (obs: string, cs = [cup()]) => conferirPedido(ped(i, `Pagamento: Pix · Cupom ${obs}`), prods, s, cs).cupom;
    expect(c('DEZ (− R$ 2,00)')).toBe(false);
    expect(c('DEZ (− R$ 9,00)')).toBe(true);
    expect(c('INVENTADO (− R$ 2,00)')).toBe(true);
    expect(c('DEZ (− R$ 2,00)', [cup({ ate: '2026-12-29' })])).toBe(true);
    expect(c('PANF1 (− R$ 2,00)', [cup({ codigo: 'P', lote: { codigos: ['PANF1'], usados: ['PANF1'] } })])).toBe(false);
  });
});
