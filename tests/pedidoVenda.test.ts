import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../src/core/defaults';
import { pedidoDe } from '../src/core/clientes';
import { escolhaDoPedido, idDaVenda, vendaDoPedido } from '../src/core/pedidoVenda';
import type { Product } from '../src/types';

const lib = (() => {
  const m: { exports: Record<string, (...a: unknown[]) => unknown> } = { exports: {} };
  new Function('module', readFileSync('public/cardapio/lib.js', 'utf8'))(m);
  return m.exports;
})();
const s = defaultSettings();
const obs = (d: Record<string, unknown>) => {
  const r = lib.pedidoNuvem({ itens: [{ i: 'a', n: 'X', g: 1, total: 2000, ud: 'unidade' }], nome: 'M', telefone: '', endereco: 'Rua A', obs: 'sem cebola', origem: '', ...d }) as { fields: Record<string, { stringValue: string }> };
  return { obs: r.fields.obs.stringValue, endereco: r.fields.endereco.stringValue };
};
const prod = { id: 'a', nome: 'X-Tudo', categoria: 'L', unidade: 'un', custo: 700, custosAdicionais: 50, venda: 2500, observacoes: '', estoque: 5 } as unknown as Product;

describe('pedido entregue vira venda', () => {
  it('lê o que o próprio catálogo escreveu', () => {
    expect(escolhaDoPedido(obs({ modo: 'entrega', taxa: 500, pagamento: 'dinheiro', troco: '100' }), s)).toEqual({ forma: 'dinheiro', entrega: 500, retirada: false, troco: '100', recado: 'sem cebola' });
    expect(escolhaDoPedido(obs({ modo: 'entrega', taxa: 0, pagamento: 'pix' }), s)).toMatchObject({ forma: 'pix', entrega: null });
    expect(escolhaDoPedido(obs({ modo: 'entrega', gratis: true, pagamento: 'cartao' }), s)).toMatchObject({ forma: 'debito', entrega: 0 });
    expect(escolhaDoPedido(obs({ modo: 'retirada', pagamento: 'pix' }), s)).toMatchObject({ entrega: 0, retirada: true });
    expect(escolhaDoPedido({ obs: 'Pode mandar mais molho?', endereco: 'Rua' }, s)).toEqual({ forma: '', entrega: null, retirada: false, troco: '', recado: 'Pode mandar mais molho?' });
  });
  it('fecha com o valor do pedido, a entrega e a forma certa, mesmo com preço mudado ou item apagado', () => {
    const p = pedidoDe('p1', { criado: '', nome: 'Maria', itens: [{ i: 'a', n: 'X-Tudo + Bacon', g: 2, t: 5400, u: 'unidade' }, { i: 'z', n: 'Sumiu', g: 1, t: 600, u: 'unidade' }] })!;
    const v = vendaDoPedido(p, [prod], s, { id: 'ped-p1', forma: 'dinheiro', entrega: 500, clienteId: null, por: 'Ana' });
    expect(v.total).toBe(6500);
    expect(v.entrega).toBe(500);
    expect(v.pagamentos).toEqual([{ forma: 'dinheiro', label: 'Dinheiro', valor: 6500, taxa: 0 }]);
    expect(v.itens[0]).toMatchObject({ produtoId: 'a', qtd: 2, unidade: 'un', total: 5400, custo: 1500 });
    expect(v.itens[1]).toMatchObject({ produtoId: '', nome: 'Sumiu', total: 600, custo: null });
  });
  it('não registra duas vezes; entrega desfeita ganha outra venda', () => {
    expect(idDaVenda('p1', [])).toEqual({ id: 'ped-p1', jaFeita: false });
    expect(idDaVenda('p1', [{ id: 'ped-p1' }])).toEqual({ id: 'ped-p1', jaFeita: true });
    expect(idDaVenda('p1', [{ id: 'ped-p1', cancelada: 'x' }])).toEqual({ id: 'ped-p1-2', jaFeita: false });
  });
  it('pedido parado em separando ou pronto volta para Novos', () => {
    const it0 = [{ n: 'A', g: 1, t: 1, u: 'un' }];
    expect(pedidoDe('x', { itens: it0, situacao: 'separando' })!.situacao).toBe('novo');
    expect(pedidoDe('x', { itens: it0, situacao: 'pronto' })!.situacao).toBe('novo');
  });
});
