import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { protegerPagina } from '../scripts/protecao';
import { comRegistro, lerRegistros, mesDoRegistro } from '../src/core/registroAdmin';

describe('proteção das páginas', () => {
  it('só roda o que é nosso: script da página entra pelo hash, nunca "unsafe-inline"', () => {
    const p = protegerPagina('<head><meta charset="utf-8" /></head><script>a()</script><script src="x.js"></script><script type="application/ld+json">{}</script>');
    const csp = p.match(/content="([^"]+)"/)![1];
    const script = csp.split('; ').find((x) => x.startsWith('script-src'))!;
    expect(script.match(/sha256-/g)).toHaveLength(1);
    expect(script).not.toMatch(/unsafe/);
    expect(protegerPagina(p)).toBe(p);
  });
  it('toda página pública tem onde pôr a proteção e não usa onclick no HTML', () => {
    for (const f of ['index.html', 'public/404.html', ...['cardapio', 'loja', 'inicio', 'calculadora', 'termos', 'privacidade'].map((x) => `public/${x}/index.html`)]) {
      const u = new URL(`../${f}`, import.meta.url);
      expect(existsSync(u), f).toBe(true);
      const h = readFileSync(u, 'utf8');
      expect(protegerPagina(h), f).toContain('Content-Security-Policy');
      expect(h, f).not.toMatch(/<[^>]+\son(click|load|error|submit|change|input)=/i);
    }
  });
});

describe('registro da Administração', () => {
  it('anota o que deu certo, sem expor a chave Pix; falha não vira registro', async () => {
    const notas: { o: string; l?: string }[] = [];
    const s = comRegistro({ mudarPlano: async (_l: string, p: string) => { if (p === 'x') throw new Error('não'); }, salvarCatalogoComercial: async (_c: object) => undefined, lerFichas: async () => 1 }, (r) => notas.push(r));
    await s.mudarPlano('a', 'pausado');
    await expect(s.mudarPlano('a', 'x')).rejects.toThrow();
    await s.salvarCatalogoComercial({ planos: [{ preco: 7990, ativo: true }], recebe: { pix: { chave: '11111111-2222-3333-4444-5555abcd' } } });
    expect(await s.lerFichas()).toBe(1);
    expect(notas).toHaveLength(2);
    expect(notas[0]).toEqual({ o: 'Loja ficou pausada', l: 'a' });
    expect(notas[1].o).toContain('final abcd');
    expect(notas[1].o).not.toContain('2222');
  });
  it('o mais novo primeiro; dado estranho não quebra', () => {
    expect(mesDoRegistro(new Date('2027-01-15T00:00:00Z'))).toBe('registro-2027-01');
    expect(lerRegistros(null, { r: [{ q: '1', o: 'a', p: '' }, 3, { q: '2', o: 'b', p: '' }] }, 'x').map((x) => x.o)).toEqual(['b', 'a']);
  });
});
