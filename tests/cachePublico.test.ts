import { readFileSync } from 'node:fs';
import { describe, expect, it, vi, afterEach } from 'vitest';

const m = { exports: {} as any };
new Function('module', readFileSync('public/cardapio/lib.js', 'utf8'))(m);
const L = m.exports;
const cfg = { projeto: 'p', chave: 'k' };
const guarda = () => {
  const d = new Map<string, string>();
  return { getItem: (k: string) => d.get(k) ?? null, setItem: (k: string, v: string) => void d.set(k, v), removeItem: (k: string) => void d.delete(k), d };
};
const doc = (json: object, v: string) => ({ ok: true, status: 200, json: async () => ({ fields: { json: { stringValue: JSON.stringify(json) }, atualizado: { stringValue: v } } }) });
const so = (v: string) => ({ ok: true, status: 200, json: async () => ({ fields: { atualizado: { stringValue: v } } }) });

afterEach(() => vi.unstubAllGlobals());

describe('cópia do catálogo no aparelho', () => {
  it('primeira vez baixa tudo; depois só confere a data', async () => {
    const g = guarda();
    const f = vi.fn().mockResolvedValueOnce(doc({ a: 1 }, 'v1')).mockResolvedValueOnce(so('v1'));
    vi.stubGlobal('fetch', f);
    expect((await L.lerPublico(cfg, 'loja', 'cardapio', g)).dados).toEqual({ a: 1 });
    expect((await L.lerPublico(cfg, 'loja', 'cardapio', g)).dados).toEqual({ a: 1 });
    expect(f.mock.calls[1][0]).toContain('mask.fieldPaths=atualizado');
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('loja mudou: baixa de novo', async () => {
    const g = guarda();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(doc({ a: 1 }, 'v1')).mockResolvedValueOnce(so('v2')).mockResolvedValueOnce(doc({ a: 2 }, 'v2')));
    await L.lerPublico(cfg, 'loja', 'cardapio', g);
    expect((await L.lerPublico(cfg, 'loja', 'cardapio', g)).dados).toEqual({ a: 2 });
  });
  it('sem internet usa a cópia; loja apagada limpa a cópia', async () => {
    const g = guarda();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(doc({ a: 1 }, 'v1')).mockRejectedValueOnce(new Error('off')));
    await L.lerPublico(cfg, 'loja', 'cardapio', g);
    expect((await L.lerPublico(cfg, 'loja', 'cardapio', g)).status).toBe(200);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) }));
    expect((await L.lerPublico(cfg, 'loja', 'cardapio', g)).status).toBe(404);
    expect(g.d.size).toBe(0);
  });
});
