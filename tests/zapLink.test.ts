import { describe, expect, it } from 'vitest';
import { linkZapTexto } from '../src/core/zapLink';
import { lerPedidoWhatsapp } from '../src/core/vendas';
import type { Product } from '../src/types';

describe('link do WhatsApp com mensagem', () => {
  it('não passa pelo wa.me, que quebra os emojis', () => {
    const u = linkZapTexto('5586999990000', '💰 Total ✅');
    expect(u).not.toContain('wa.me');
    expect(new URL(u).searchParams.get('text')).toBe('💰 Total ✅');
    expect(new URL(u).searchParams.get('phone')).toBe('5586999990000');
    expect(new URL(linkZapTexto('', 'oi')).searchParams.has('phone')).toBe(false);
  });
  it('lê pedido antigo que chegou com o símbolo quebrado', () => {
    const p = [{ id: 'a', nome: 'Combo Casal', venda: 63.99, unidade: 'un' }] as unknown as Product[];
    const r = lerPedidoWhatsapp('\uFFFD *Pedido · 1 item*\n\n\uFFFD Combo Casal · 1 unidade · *R$ 63,99*\n\n\uFFFD *Total: R$ 63,99*\n\n\uFFFD *Maria*', p);
    expect(r.itens).toHaveLength(1);
    expect(r.naoAchados).toEqual([]);
    expect(r.cliente).toBe('Maria');
  });
});

describe('mensagens do sistema para o WhatsApp', () => {
  it('o pedido do catálogo sai só com símbolos simples e o sistema lê de volta', async () => {
    const { readFileSync } = await import('node:fs');
    const m = { exports: {} as any }; // eslint-disable-line
    new Function('module', readFileSync('public/cardapio/lib.js', 'utf8'))(m);
    const t: string = m.exports.montarMensagem({ loja: 'JottaV', abertura: 'Olá, {loja}! Quero fazer um pedido:', fechamento: 'Obrigado!', itens: [{ n: 'Combo Casal', g: 2, total: 12798, ud: 'unidade' }, { n: 'Smash + Bacon', g: 1, total: 2500, ud: 'unidade' }], nome: 'Maria', telefone: '86999990000', endereco: 'Rua A, 10', obs: 'sem cebola', origem: 'instagram', modo: 'entrega', taxa: 500, pagamento: 'pix' });
    expect(t).not.toMatch(/[^\n\x20-\u017F]/);
    const p = [{ id: 'a', nome: 'Combo Casal', venda: 63.99, unidade: 'un' }, { id: 'b', nome: 'Smash', venda: 20, unidade: 'un' }] as unknown as Product[];
    const r = lerPedidoWhatsapp(t, p);
    expect(r.itens.map((i) => [i.produtoId, i.qtd, i.extra])).toEqual([['a', 2, undefined], ['b', 1, 'Bacon']]);
    expect(r.naoAchados).toEqual([]);
    expect(r.cliente).toBe('Maria');
  });
  it('o fechamento do dia sai só com símbolos simples', async () => {
    const { resumoDiaTexto } = await import('../src/core/pdvExtras');
    const t = resumoDiaTexto({ total: 9598, vendas: 2, ticketMedio: 4799, lucroBruto: 7903, descontos: 0, taxas: 0, porPagamento: [{ label: 'Pix', total: 9598, vendas: 2 }], maisVendidos: [{ nome: 'Combo do Chef Casal', total: 6399 }] } as never, '2026-12-25', { nomeFantasia: 'JottaV Burguer' } as never, { total: 5000 });
    expect(t).not.toMatch(/[^\n\x20-\u017F]/);
  });
});
