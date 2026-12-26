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
