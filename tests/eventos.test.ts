import { describe, expect, it, vi } from 'vitest';
import { assinar, enviarEvento, eventoPedido, integracoesDe, quer, webhookOk } from '../src/core/eventos';
import type { Pedido } from '../src/types';

const p: Pedido = { id: 'p1', criado: '2026-12-15T12:00:00Z', nome: 'Ana', telefone: '86999', endereco: 'Rua A', obs: '', itens: [{ n: 'X-Bacon', g: 2, t: 5000, u: 'un' }], total: 5000, origem: 'qr', situacao: 'novo' };

describe('automação (eventos)', () => {
  it('valida a configuração', () => {
    expect(webhookOk('https://hook.make.com/abc')).toBe(true);
    expect(webhookOk('http://x.com/a')).toBe(false);
    const c = integracoesDe({ ativo: true, webhook: 'https://n8n.exemplo.com/w/1', segredo: 's', eventos: ['pedido.novo', 'outro'] })!;
    expect(c.eventos).toEqual(['pedido.novo']);
    expect(quer(c, 'pedido.novo')).toBe(true);
    expect(quer(c, 'pedido.situacao')).toBe(false);
    expect(quer(integracoesDe({ ativo: true, webhook: 'ftp://x' }), 'teste')).toBe(false);
  });
  it('evento de pedido com id para ignorar repetidos', () => {
    const e = eventoPedido('pedido.novo', 'jottav', p, '2026-12-15T12:00:01Z');
    expect(e.id).toBe('pedido.novo:p1:');
    expect(e.dados).toMatchObject({ total: 5000, cliente: { nome: 'Ana' }, itens: [{ produto: 'X-Bacon', quantidade: 2, unidade: 'un' }] });
    expect(eventoPedido('pedido.situacao', 'jottav', { ...p, situacao: 'pronto' }).id).toBe('pedido.situacao:p1:pronto');
  });
  it('assina com HMAC e manda como formulário', async () => {
    expect(await assinar('segredo', 'oi')).toMatch(/^[0-9a-f]{64}$/);
    const f = vi.fn().mockResolvedValue(new Response(''));
    await enviarEvento({ ativo: true, webhook: 'https://h.com/x', segredo: 'k', eventos: ['pedido.novo'] }, eventoPedido('pedido.novo', 'l', p), f as unknown as typeof fetch);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://h.com/x');
    expect(init.mode).toBe('no-cors');
    const corpo = init.body as URLSearchParams;
    expect(JSON.parse(corpo.get('evento')!).tipo).toBe('pedido.novo');
    expect(corpo.get('assinatura')).toMatch(/^[0-9a-f]{64}$/);
  });
});
