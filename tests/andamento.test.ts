import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { etapaDa, paraMarcarVisto } from '../src/core/andamento';
import type { Pedido } from '../src/types';

const m = { exports: {} as any };
new Function('module', readFileSync('public/cardapio/lib.js', 'utf8'))(m);
const L = m.exports;
const cfg = { projeto: 'p', chave: 'k' };
afterEach(() => vi.unstubAllGlobals());
const feitos = (a: object | null, r = false) => L.etapasDoPedido(a, r).passos.filter((p: { ok: boolean }) => p.ok).length;

describe('andamento do pedido', () => {
  it('mostra a etapa certa na entrega e na retirada', () => {
    expect(L.etapasDoPedido(null, false).agora).toBe('Enviado');
    expect(L.etapasDoPedido({ v: 'x' }, false).agora).toBe('A loja viu');
    expect(L.etapasDoPedido({ v: 'x', s: 'saiu', em: 'y' }, false)).toMatchObject({ agora: 'Saiu para entrega', em: 'y', fim: false });
    expect([feitos(null), feitos({ s: 'pronto' }), feitos({ s: 'entregue' }), feitos({ s: 'entregue' }, true)]).toEqual([1, 3, 5, 4]);
    expect(L.etapasDoPedido({ s: 'pronto' }, true).agora).toBe('Pronto para retirar');
    expect(L.etapasDoPedido({ v: 'x', s: 'cancelado' }, false)).toMatchObject({ cancelado: true, fim: true });
    // desfez a entrega: volta para "a loja viu"
    expect(L.etapasDoPedido({ v: 'x', s: '' }, false)).toMatchObject({ agora: 'A loja viu', fim: false });
  });
  it('sem permissão ou sem internet não inventa etapa', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: false, status: 403 }).mockResolvedValueOnce({ ok: false, status: 404 }).mockRejectedValueOnce(new Error('off')));
    expect((await L.lerAndamento(cfg, 'l', 'abcdefgh1234')).ok).toBe(false);
    expect(await L.lerAndamento(cfg, 'l', 'abcdefgh1234')).toEqual({ ok: true, a: null });
    expect((await L.lerAndamento(cfg, 'l', 'abcdefgh1234')).ok).toBe(false);
    expect((await L.lerAndamento(cfg, 'l', '../x')).ok).toBe(false);
  });
  it('carimbos pela conta da loja, sem o cliente entrar', () => {
    const f = { n: 10, p: 'um lanche', m: 0 };
    expect(L.cartaoDaLoja(4, f)).toEqual({ marcados: 4, n: 10, faltam: 6, pronto: false });
    expect(L.cartaoDaLoja(12, f)).toEqual({ marcados: 10, n: 10, faltam: 0, pronto: true });
    expect([L.cartaoDaLoja(undefined, f), L.cartaoDaLoja(3, null)]).toEqual([null, null]);
  });
  it('reconhece o navegador de dentro do Instagram', () => {
    expect(L.dentroDeApp('Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36 Instagram 350.0')).toBe(true);
    expect(L.dentroDeApp('Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36')).toBe(false);
  });
  it('marca visto só o pedido novo e recente, uma vez', () => {
    const T = Date.now();
    const p = (id: string, h: number, situacao = 'novo') => ({ id, situacao, criado: new Date(T - h * 36e5).toISOString() }) as Pedido;
    expect(paraMarcarVisto([p('a', 1), p('b', 1, 'entregue'), p('c', 9), p('d', 0)], new Set(['d']), T)).toEqual(['a']);
    expect([etapaDa('entregue'), etapaDa('cancelado'), etapaDa('novo')]).toEqual(['entregue', 'cancelado', '']);
  });
  it('as regras guardam só etapa, hora e carimbos', () => {
    const r = readFileSync('firestore.rules', 'utf8');
    const b = r.slice(r.indexOf('match /andamento/{id}'), r.indexOf('match /visitas/{dia}'));
    expect(b).toContain('allow get: if true;');
    expect(b).not.toContain('allow read');
    expect(b).not.toContain('allow list');
    expect(b).toContain("hasOnly(['v', 's', 'em', 'c'])");
    expect(b).toContain('if membro(loja)');
  });
});
